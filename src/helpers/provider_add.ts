import { buildCatalogEntries } from "@/helpers/provider_catalog";
import { managesAllSources } from "@/helpers/provider_permissions";
import { api } from "@/plugins/api";
import type { ProviderManifest } from "@/plugins/api/interfaces";
import { eventbus, type SetupFlowEndedCallback } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";

/**
 * Start adding a provider: its setup flow, or, while the provider it depends on
 * is not set up, the setup flow of that one, which then continues into its own.
 *
 * @param manifest - The manifest of the provider to add.
 * @param onStart - Called right before a setup flow opens, for a caller that
 *   closes itself.
 * @param onFlowEnded - Called when the setup flow of the provider itself ends,
 *   not that of the provider it depends on.
 */
export async function startAddProvider(
  manifest: ProviderManifest,
  onStart?: () => void,
  onFlowEnded?: SetupFlowEndedCallback,
) {
  const dependsOn = manifest.depends_on;
  let setUpFirst = false;
  if (dependsOn) {
    try {
      // the server refuses the provider until an enabled config of the one it
      // depends on exists, whether that one runs or not
      const configs = await api.getProviderConfigs(undefined, dependsOn);
      setUpFirst = !configs.some((config) => config.enabled);
    } catch {
      // the api reports the failure itself
      return;
    }
  }
  onStart?.();
  eventbus.emit(
    "setupFlowDialog",
    dependsOn && setUpFirst
      ? {
          kind: "provider",
          domain: dependsOn,
          continueWith: { domain: manifest.domain, onFlowEnded },
        }
      : { kind: "provider", domain: manifest.domain, onFlowEnded },
  );
}

/**
 * The providers that depend on the given one and can still be added, by name:
 * those not set up yet and those that allow more than one. Only a user who
 * manages every provider adds them, so for anyone else there are none.
 *
 * @param domain - The domain of the provider they depend on.
 */
export async function getAddableDependents(
  domain: string,
): Promise<ProviderManifest[]> {
  const dependents = Object.values(api.providerManifests).filter(
    (manifest) => manifest.depends_on === domain,
  );
  if (!dependents.length || !managesAllSources()) return [];
  const configs = await api.getProviderConfigs();
  return buildCatalogEntries(dependents, configs)
    .filter((entry) => entry.canAdd)
    .map((entry) => entry.manifest);
}

/**
 * What a provider says about the provider it depends on, such as "Needs Plex";
 * empty for one that depends on none.
 *
 * @param manifest - The manifest of the provider.
 */
export function getDependencyHint(manifest: ProviderManifest): string {
  return manifest.depends_on
    ? $t("settings.provider_needs", [api.getProviderName(manifest.depends_on)])
    : "";
}
