// Which providers the settings page of a type lists and whether it can add any,
// for the page itself and for the tile leading to it.
import { buildCatalogEntries, isCatalogType } from "@/helpers/provider_catalog";
import { isBuiltinProvider } from "@/helpers/provider_config";
import {
  providerListType,
  providerSettingsPageId,
} from "@/helpers/settings_pages";
import {
  type ProviderConfig,
  type ProviderManifest,
  ProviderType,
} from "@/plugins/api/interfaces";

/**
 * The provider instances the settings page of a type lists.
 *
 * @param type - The list type, as `providerListType` gives it.
 * @param configs - The provider instances set up, of every type.
 * @param manifests - The provider manifests by domain.
 * @param managesAllSources - Whether the user manages every provider.
 */
export function listedProviders(
  type: string,
  configs: readonly ProviderConfig[],
  manifests: Readonly<Record<string, ProviderManifest>>,
  managesAllSources: boolean,
): ProviderConfig[] {
  return configs.filter((config) => {
    const manifest = manifests[config.domain];
    return (
      providerListType(config.type, manifest?.provides) === type &&
      // a provider with a settings page of its own is managed from that page
      !providerSettingsPageId(config.domain) &&
      // a provider that ships with the server is not a source anyone chose,
      // so a member is not shown it among the sources it may use
      (managesAllSources || !isBuiltinProvider(manifest)) &&
      !isWaitingSignInMethod(config, manifest, configs)
    );
  });
}

/**
 * Whether the server has a provider of a type that can still be added. The
 * Marketplace always has something for the types it offers.
 *
 * @param type - The list type, as `providerListType` gives it.
 * @param configs - The provider instances set up, of every type.
 * @param manifests - The provider manifests by domain.
 */
export function hasAddableProvider(
  type: ProviderType,
  configs: readonly ProviderConfig[],
  manifests: Readonly<Record<string, ProviderManifest>>,
): boolean {
  return (
    isCatalogType(type) ||
    buildCatalogEntries(Object.values(manifests), configs, {
      types: [type],
    }).some((entry) => entry.canAdd)
  );
}

/**
 * Whether the settings page of a type has a provider to list or to add for a
 * user who manages every provider.
 *
 * @param type - The list type, as `providerListType` gives it.
 * @param configs - The provider instances set up, of every type.
 * @param manifests - The provider manifests by domain.
 */
export function hasProvidersToManage(
  type: ProviderType,
  configs: readonly ProviderConfig[],
  manifests: Readonly<Record<string, ProviderManifest>>,
): boolean {
  return (
    hasAddableProvider(type, configs, manifests) ||
    listedProviders(type, configs, manifests, true).length > 0
  );
}

// the server sets up its own sign-in methods on every install, and one that
// needs another provider reports loading until that provider is set up
function isWaitingSignInMethod(
  config: ProviderConfig,
  manifest: ProviderManifest | undefined,
  configs: readonly ProviderConfig[],
): boolean {
  const dependsOn = manifest?.depends_on;
  return (
    config.type === ProviderType.AUTH &&
    isBuiltinProvider(manifest) &&
    !!dependsOn &&
    !configs.some((item) => item.domain === dependsOn && item.enabled)
  );
}
