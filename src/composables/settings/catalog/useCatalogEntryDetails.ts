import { getRepositoryUrl } from "@/helpers/community_catalog";
import { getDependencyHint } from "@/helpers/provider_add";
import {
  type CatalogEntry,
  getEntryMaintainers,
  getManageRoute,
  getManifestCatalogType,
} from "@/helpers/provider_catalog";
import { isCommunityProvider } from "@/helpers/provider_config";
import { getProviderLabels } from "@/helpers/provider_labels";
import { $t } from "@/plugins/i18n";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

/**
 * What a card and the detail of a Catalog entry show about it.
 *
 * @param entry - The entry shown.
 */
export function useCatalogEntryDetails(entry: MaybeRefOrGetter<CatalogEntry>) {
  const manifest = computed(() => toValue(entry).manifest);

  const typeLabel = computed(() => {
    const type = getManifestCatalogType(manifest.value);
    return type ? $t(type.itemLabel) : "";
  });

  const community = computed(
    () => !!toValue(entry).community || isCommunityProvider(manifest.value),
  );

  // what it offers, as its manifest says
  const labels = computed(() => getProviderLabels(manifest.value));

  // the provider it needs, such as "Needs Plex"
  const dependencyHint = computed(() => getDependencyHint(manifest.value));

  // the people maintaining it; none when only the team does
  const maintainers = computed(() => getEntryMaintainers(toValue(entry)));

  const isSetUp = computed(() => toValue(entry).instances.length > 0);

  const manageRoute = computed(() => getManageRoute(toValue(entry)));

  // the repository of one from the community catalog
  const repositoryUrl = computed(() => {
    const provider = toValue(entry).community;
    return provider ? getRepositoryUrl(provider.repository) : undefined;
  });

  return {
    typeLabel,
    community,
    labels,
    dependencyHint,
    maintainers,
    isSetUp,
    manageRoute,
    repositoryUrl,
  };
}
