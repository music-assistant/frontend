// What can be added and how the Catalog and the add dialog list it. Both decide
// from here, so they never offer a different set.
import {
  isCommunityProblem,
  isCommunityRunning,
} from "@/helpers/community_catalog";
import { isSelfServiceProvider } from "@/helpers/provider_access";
import {
  getProviderMaintainers,
  isAIServicePlugin,
  isAudioSourcePlugin,
  isBuiltinProvider,
} from "@/helpers/provider_config";
import {
  getProviderLabels,
  isProviderLabel,
  type ProviderLabel,
} from "@/helpers/provider_labels";
import { providerListType } from "@/helpers/settings_pages";
import {
  providerListRoute,
  providerOwnPage,
} from "@/helpers/settings_sections";
import {
  type CommunityProvider,
  CommunityProviderState,
  type ProviderConfig,
  type ProviderManifest,
  ProviderStage,
  ProviderType,
} from "@/plugins/api/interfaces";
import type {
  LocationQuery,
  LocationQueryRaw,
  RouteLocationRaw,
} from "vue-router";

/** A provider type the Catalog may offer; sign-in methods have a settings page only. */
export type CatalogProviderType = Exclude<ProviderType, ProviderType.AUTH>;

export interface CatalogType {
  type: CatalogProviderType;
  // the plural name, as the settings page of the type is called
  label: string;
  // the name of one of them, as a card shows it
  itemLabel: string;
  // the link to the settings page of the type
  manageLabel: string;
}

/** The types the Catalog offers, in the order of its tabs. */
export const CATALOG_TYPES: readonly CatalogType[] = [
  {
    type: ProviderType.MUSIC,
    label: "settings.music_sources",
    itemLabel: "settings.catalog.type.music",
    manageLabel: "settings.catalog.manage_type.music",
  },
  {
    type: ProviderType.PLAYER,
    label: "settings.playerproviders",
    itemLabel: "settings.catalog.type.player",
    manageLabel: "settings.catalog.manage_type.player",
  },
  {
    type: ProviderType.METADATA,
    label: "settings.metadataproviders",
    itemLabel: "settings.catalog.type.metadata",
    manageLabel: "settings.catalog.manage_type.metadata",
  },
  {
    type: ProviderType.PLUGIN,
    label: "settings.plugins",
    itemLabel: "settings.catalog.type.plugin",
    manageLabel: "settings.catalog.manage_type.plugin",
  },
  {
    type: ProviderType.AUDIO_ANALYSIS,
    label: "settings.audio_analysis_providers",
    itemLabel: "settings.catalog.type.audio_analysis",
    manageLabel: "settings.catalog.manage_type.audio_analysis",
  },
];

/** The stages a provider that can be added may have, to filter on. */
export const ADDABLE_PROVIDER_STAGES: readonly ProviderStage[] = [
  ProviderStage.STABLE,
  ProviderStage.BETA,
  ProviderStage.ALPHA,
  ProviderStage.EXPERIMENTAL,
  ProviderStage.UNMAINTAINED,
  // no deprecated stage: those providers are never offered
];

export const FEATURE_REQUESTS_URL =
  "https://github.com/orgs/music-assistant/discussions/categories/feature-requests-and-ideas";

export interface AddRestrictions {
  // only these types, when set; a type the Catalog does not offer has to be
  // named here to be offered
  types?: readonly ProviderType[];
  // only providers that allow more than one instance
  multiInstanceOnly?: boolean;
  // only providers that a member may set up itself
  selfServiceOnly?: boolean;
  // only the plugins that let an app play to Music Assistant
  audioSourceOnly?: boolean;
  // only the plugins that bring AI or speech
  aiServiceOnly?: boolean;
}

/** What a user who does not manage every provider may add: a music source of its own. */
export const MEMBER_ADD_RESTRICTIONS: AddRestrictions = {
  types: [ProviderType.MUSIC],
  multiInstanceOnly: true,
  selfServiceOnly: true,
};

/** One thing the Catalog lists. */
export interface CatalogEntry {
  manifest: ProviderManifest;
  // the instances of it that the user manages, empty when there is none
  instances: ProviderConfig[];
  // whether an instance (or another one) may be added
  canAdd: boolean;
  // what the community catalog lists for it, for one that comes from there
  community?: CommunityProvider;
}

/** A type of the Catalog with how many entries it lists. */
export interface CatalogTypeCount {
  type: CatalogType;
  count: number;
}

export interface CatalogFilter {
  query?: string;
  types?: readonly string[];
  stages?: readonly string[];
  // what a provider offers, by its manifest
  label?: ProviderLabel | null;
}

/**
 * Whether the type is one the Catalog offers.
 *
 * @param type - A provider type, or any string read from a route.
 */
export const isCatalogType = (type: unknown): type is CatalogProviderType =>
  CATALOG_TYPES.some((item) => item.type === type);

/** The Catalog type of a provider type, or undefined for one the Catalog does not offer. */
export const getCatalogType = (type: string): CatalogType | undefined =>
  CATALOG_TYPES.find((item) => item.type === type);

/**
 * The Catalog type a provider is listed under, or undefined for one the
 * Catalog does not offer.
 */
export const getManifestCatalogType = (
  manifest: ProviderManifest,
): CatalogType | undefined =>
  getCatalogType(providerListType(manifest.type, manifest.provides));

/**
 * The entries the tab of a Catalog type lists.
 *
 * @param entries - The Catalog entries.
 * @param type - The Catalog type.
 */
export const catalogEntriesOfType = (
  entries: readonly CatalogEntry[],
  type: ProviderType,
): CatalogEntry[] =>
  entries.filter(
    (entry) => getManifestCatalogType(entry.manifest)?.type === type,
  );

/**
 * Whether a provider can be set up at all within the given restrictions. A
 * provider that ships with the server and a retired one never can, and one of a
 * type the Catalog does not offer only when the restrictions name that type.
 *
 * @param manifest - The manifest of the provider.
 * @param restrictions - What the user may add.
 */
export const isOfferable = (
  manifest: ProviderManifest,
  restrictions: AddRestrictions = {},
): boolean =>
  !isBuiltinProvider(manifest) &&
  // a deprecated provider is retired: it can no longer be set up, even though
  // it is no longer builtin
  manifest.stage !== ProviderStage.DEPRECATED &&
  (restrictions.types?.includes(manifest.type) ??
    isCatalogType(manifest.type)) &&
  (!restrictions.multiInstanceOnly || manifest.multi_instance) &&
  (!restrictions.selfServiceOnly || isSelfServiceProvider(manifest)) &&
  (!restrictions.audioSourceOnly || isAudioSourcePlugin(manifest)) &&
  (!restrictions.aiServiceOnly || isAIServicePlugin(manifest));

/**
 * The Catalog entries for the offerable providers, alphabetically by name: one
 * per provider the server knows or the community catalog runs, and one per
 * provider the community catalog offers that is not installed yet.
 *
 * @param manifests - Every provider manifest the server knows.
 * @param configs - The provider instances set up that the user can see.
 * @param restrictions - What the user may add.
 * @param canManage - Whether the user manages an instance; by default every one.
 * @param community - What the community catalog lists; nothing by default.
 */
export const buildCatalogEntries = (
  manifests: readonly ProviderManifest[],
  configs: readonly ProviderConfig[],
  restrictions: AddRestrictions = {},
  canManage: (config: ProviderConfig) => boolean = () => true,
  community: readonly CommunityProvider[] = [],
): CatalogEntry[] => {
  const communityByDomain = new Map(
    community.map((provider) => [provider.domain, provider]),
  );
  const knownDomains = new Set(manifests.map((manifest) => manifest.domain));
  // the list and the manifests change at different moments around an install,
  // so one just installed stays on the manifest the community catalog gave
  const justInstalled = community
    .filter(
      (provider) =>
        isCommunityRunning(provider) && !knownDomains.has(provider.domain),
    )
    .map((provider) => provider.manifest);
  const known = [...manifests, ...justInstalled]
    .filter((manifest) => isOfferable(manifest, restrictions))
    // one the community catalog stopped can still be among the manifests for a moment
    .filter((manifest) => {
      const provider = communityByDomain.get(manifest.domain);
      return !provider || !isCommunityProblem(provider);
    })
    .map((manifest): CatalogEntry => {
      const instances = configs.filter(
        (config) => config.domain === manifest.domain,
      );
      return {
        manifest,
        instances: instances.filter(canManage),
        canAdd: manifest.multi_instance || instances.length === 0,
        community: communityByDomain.get(manifest.domain),
      };
    });
  const installable = community
    .filter(
      (provider) =>
        provider.state === CommunityProviderState.AVAILABLE &&
        !knownDomains.has(provider.domain) &&
        isOfferable(provider.manifest, restrictions),
    )
    .map((provider): CatalogEntry => ({
      manifest: provider.manifest,
      instances: [],
      canAdd: true,
      community: provider,
    }));
  return [...known, ...installable].sort((a, b) =>
    compareNames(a.manifest.name, b.manifest.name),
  );
};

/**
 * Who maintains an entry, as GitHub handles with an @: the maintainers the
 * community catalog names for one from there, else the people among its
 * codeowners; none when only the team does.
 */
export const getEntryMaintainers = (entry: CatalogEntry): string[] =>
  // the community catalog gives bare handles, codeowners carry the @ already
  entry.community?.maintainers.length
    ? entry.community.maintainers.map((handle) => `@${handle}`)
    : getProviderMaintainers(entry.manifest);

/** Whether adding the entry first installs it from the community catalog. */
export const needsInstall = (
  entry: CatalogEntry,
): entry is CatalogEntry & { community: CommunityProvider } =>
  entry.community?.state === CommunityProviderState.AVAILABLE;

/**
 * The entries that match the search text, the provider types, the stages and
 * the label; an empty or missing criterion matches everything.
 *
 * @param entries - The entries to narrow down.
 * @param filter - The search text (on name and description), provider types, stages and label.
 */
export const filterCatalogEntries = (
  entries: readonly CatalogEntry[],
  filter: CatalogFilter,
): CatalogEntry[] => {
  const query = filter.query?.trim().toLowerCase();
  return entries.filter(
    ({ manifest }) =>
      (!query ||
        manifest.name.toLowerCase().includes(query) ||
        manifest.description.toLowerCase().includes(query)) &&
      (!filter.types?.length || filter.types.includes(manifest.type)) &&
      (!filter.stages?.length || filter.stages.includes(manifest.stage)) &&
      (!filter.label || getProviderLabels(manifest).includes(filter.label)),
  );
};

/**
 * The types the Catalog lists entries of, in the order of its tabs, each with
 * how many.
 *
 * @param entries - The Catalog entries.
 */
export const countCatalogTypes = (
  entries: readonly CatalogEntry[],
): CatalogTypeCount[] =>
  CATALOG_TYPES.map((type) => ({
    type,
    count: catalogEntriesOfType(entries, type.type).length,
  })).filter(({ count }) => count > 0);

/**
 * The entries with the popular ones first, in their popular order, the others by name.
 *
 * @param entries - The entries to sort.
 * @param popular - The domains of the popular providers, most popular first.
 */
export const sortPopularFirst = (
  entries: readonly CatalogEntry[],
  popular: readonly string[],
): CatalogEntry[] =>
  [...entries].sort((a, b) => {
    const aRank = popularRank(popular, a.manifest.domain);
    const bRank = popularRank(popular, b.manifest.domain);
    if (aRank !== bRank) return aRank - bRank;
    return compareNames(a.manifest.name, b.manifest.name);
  });

/** Compares two names as the Catalog sorts them, ignoring case and accents. */
export const compareNames = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { sensitivity: "base" });

/**
 * How many entries a list shows at first, and how many more each time after: a
 * multiple of every column count of the list, so each page fills its last row.
 */
export const CATALOG_PAGE_SIZE = 24;

export const CATALOG_DISCOVER_TAB = "discover";
export const CATALOG_INSTALLED_TAB = "installed";
/** The route query that opens the details of an entry, by its domain. */
export const CATALOG_DETAIL_QUERY = "detail";
/** The route query that picks a label on the tab a Catalog link opens. */
export const CATALOG_LABEL_QUERY = "label";

/** A view of the Catalog: the Discover tab, the tab of one type, or what is set up. */
export type CatalogTab =
  | typeof CATALOG_DISCOVER_TAB
  | typeof CATALOG_INSTALLED_TAB
  | CatalogProviderType;

/**
 * The Catalog view a route query opens: the Installed view for `view=installed`,
 * else the tab of the first type in `types` that is one of the given ones, else
 * the Discover tab.
 *
 * @param query - The query of the Catalog route.
 * @param types - The types that have a tab.
 */
export const getCatalogTab = (
  query: LocationQuery,
  types: readonly CatalogProviderType[],
): CatalogTab => {
  if (query.view === CATALOG_INSTALLED_TAB) return CATALOG_INSTALLED_TAB;
  const type = String(query.types ?? "").split(",")[0];
  return types.find((item) => item === type) ?? CATALOG_DISCOVER_TAB;
};

/** The route query that opens a Catalog view. */
export const getCatalogTabQuery = (tab: CatalogTab): LocationQueryRaw => {
  if (tab === CATALOG_DISCOVER_TAB) return {};
  if (tab === CATALOG_INSTALLED_TAB) return { view: CATALOG_INSTALLED_TAB };
  return { types: tab };
};

/**
 * The label a Catalog route query picks, or null for All.
 *
 * @param query - The query of the Catalog route.
 */
export const getCatalogLabel = (query: LocationQuery): ProviderLabel | null => {
  const label = query[CATALOG_LABEL_QUERY];
  return isProviderLabel(label) ? label : null;
};

/**
 * The Catalog, opened on the tab of the given type when the Catalog offers it,
 * with the given label picked on that tab.
 *
 * @param type - A provider type, as a settings page reads it from its route.
 * @param label - The label to pick; All when left out.
 */
export const getCatalogRoute = (
  type?: string,
  label?: ProviderLabel,
): RouteLocationRaw => ({
  name: "catalog",
  query: isCatalogType(type)
    ? {
        ...getCatalogTabQuery(type),
        ...(label && { [CATALOG_LABEL_QUERY]: label }),
      }
    : {},
});

/**
 * The Catalog with the details of an entry open.
 *
 * @param domain - The domain of the entry.
 */
export const getCatalogDetailRoute = (domain: string): RouteLocationRaw => ({
  name: "catalog",
  query: { [CATALOG_DETAIL_QUERY]: domain },
});

/** The Catalog on its Installed view. */
export const getCatalogInstalledRoute = (): RouteLocationRaw => ({
  name: "catalog",
  query: getCatalogTabQuery(CATALOG_INSTALLED_TAB),
});

/** The settings page listing the providers of a Catalog type. */
export const getTypeSettingsRoute = (type: ProviderType): RouteLocationRaw =>
  providerListRoute(type);

/**
 * Where a provider instance is managed: the settings page of its provider when
 * that has one of its own, else the settings of the instance.
 */
export const getInstanceSettingsRoute = (
  config: Pick<ProviderConfig, "domain" | "instance_id">,
): RouteLocationRaw =>
  providerOwnPage(config.domain)?.route ?? {
    name: "editprovider",
    params: { instanceId: config.instance_id },
  };

/**
 * Where an entry that is set up is managed: the settings of its one instance,
 * or the settings page of its type that lists them all.
 */
export const getManageRoute = (entry: CatalogEntry): RouteLocationRaw =>
  entry.instances.length === 1
    ? getInstanceSettingsRoute(entry.instances[0])
    : getTypeSettingsRoute(
        providerListType(entry.manifest.type, entry.manifest.provides),
      );

export interface InstalledProvider {
  config: ProviderConfig;
  name: string;
  // whether the user manages it, and so may open its settings
  manageable: boolean;
}

export interface InstalledGroup {
  type: CatalogType;
  items: InstalledProvider[];
}

/**
 * The provider instances set up, per Catalog type in tab order and by name
 * within a type; types without any are left out.
 *
 * @param configs - The provider instances set up that the user can see.
 * @param manifests - The provider manifests by domain.
 * @param includeBuiltin - Whether to list the providers that ship with the server.
 * @param getName - The name an instance is shown by.
 * @param canManage - Whether the user manages an instance; by default every one.
 */
export const groupInstalledProviders = (
  configs: readonly ProviderConfig[],
  manifests: Readonly<Record<string, ProviderManifest>>,
  includeBuiltin: boolean,
  getName: (config: ProviderConfig) => string,
  canManage: (config: ProviderConfig) => boolean = () => true,
): InstalledGroup[] =>
  CATALOG_TYPES.map((type) => ({
    type,
    items: configs
      .filter(
        (config) =>
          providerListType(config.type, manifests[config.domain]?.provides) ===
            type.type &&
          (includeBuiltin || !isBuiltinProvider(manifests[config.domain])),
      )
      .map((config) => ({
        config,
        name: getName(config),
        manageable: canManage(config),
      }))
      .sort((a, b) => compareNames(a.name, b.name)),
  })).filter((group) => group.items.length > 0);

/** The GitHub profile of a maintainer, by its handle. */
export const getMaintainerProfileUrl = (handle: string) =>
  `https://github.com/${handle.replace(/^@/, "")}`;

function popularRank(popular: readonly string[], domain: string): number {
  const index = popular.indexOf(domain);
  return index === -1 ? popular.length : index;
}
