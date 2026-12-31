<template>
  <section class="p-6 max-md:px-3 max-md:py-4">
    <div v-if="config && providerManifest">
      <PlayerStatusBanner
        v-if="!config.enabled"
        class="max-md:mb-4 md:mb-6"
        :message="$t('settings.provider_disabled')"
        :action-label="
          canToggleSource(config) ? $t('settings.enable') : undefined
        "
        :loading="toggleLoading"
        dismissible
        @action="toggleEnabled"
      />

      <!-- Error banner: shows why the provider failed to load -->
      <ProviderErrorBanner
        v-if="
          config.enabled &&
          (config.last_error || config.status === ProviderStatus.AUTH_REQUIRED)
        "
        :config="config"
        class="max-md:mb-4 md:mb-6"
        @remove="onRemove"
        @reconfigure="onReconfigure"
        @reload="onReload"
        @troubleshoot="onTroubleshoot"
      />

      <!-- Header card -->
      <ProviderSettingsHeader
        :config="config"
        :manifest="providerManifest"
        :name="providerName"
        class="max-md:mb-4 md:mb-6"
        @rename="showRenameDialog = true"
        @reconfigure="onReconfigure"
        @toggle-enabled="toggleEnabled"
        @reload="onReload"
        @remove="onRemove"
        @reset-to-defaults="resetToDefaults"
      />

      <ProviderSettingsLinks
        :config="config"
        :access-summary="accessSummary(config)"
        class="max-md:mb-4 md:mb-6"
        @access="openAccessDialog(config)"
      />

      <!-- ambient sounds: manage user-added custom sounds -->
      <AmbientSoundsCustomSounds
        v-if="config.domain === 'ambient_sounds' && config.enabled"
      />
    </div>

    <!-- the form compares against the values it first got, so another provider gets a form of its own -->
    <edit-config
      v-if="config"
      :key="config.instance_id"
      ref="editConfig"
      :config-entries="allConfigEntries"
      :disabled="!config.enabled"
      :provider-domain="config.domain"
      @submit="onSubmit"
      @action="onAction"
      @immediate-apply="onImmediateApply"
    />

    <!-- Rename dialog -->
    <ProviderRenameDialog
      v-if="config"
      v-model:open="showRenameDialog"
      :config="config"
      :loading="renameLoading"
      @save="saveRename"
    />
    <div
      v-if="loading || toggleLoading"
      data-testid="loading-overlay"
      class="fixed inset-0 z-[2100] flex items-center justify-center bg-black/[0.565]"
    >
      <Spinner class="text-primary size-16" />
    </div>

    <ProviderAccessDialog
      v-model:open="showAccessDialog"
      :config="accessDialogConfig"
      :users="managesAllSources() ? users : null"
      :share-candidates="accessShareCandidates"
      :can-change-owner="managesAllSources()"
      @saved="onAccessSaved"
    />

    <provider-save-error-dialog
      v-model:open="saveErrorOpen"
      :message="saveErrorMessage"
      mode="edit"
      @retry="retrySave"
    />
  </section>
</template>

<script setup lang="ts">
import ProviderSaveErrorDialog from "@/components/ProviderSaveErrorDialog.vue";
import PlayerStatusBanner from "@/components/settings/players/PlayerStatusBanner.vue";
import ProviderAccessDialog from "@/components/settings/providers/ProviderAccessDialog.vue";
import ProviderErrorBanner from "@/components/settings/providers/ProviderErrorBanner.vue";
import ProviderRenameDialog from "@/components/settings/providers/ProviderRenameDialog.vue";
import ProviderSettingsHeader from "@/components/settings/providers/ProviderSettingsHeader.vue";
import ProviderSettingsLinks from "@/components/settings/providers/ProviderSettingsLinks.vue";
import { Spinner } from "@/components/ui/spinner";
import { useProviderAccess } from "@/composables/settings/providers/useProviderAccess";
import { useConfigAction } from "@/composables/useConfigAction";
import { useEditedProviderName } from "@/composables/useEditedProviderName";
import { providerDisplayName } from "@/helpers/provider_config";
import {
  canConfigureSourceAccess,
  canManageSource,
  canOwnSources,
  canToggleSource,
  managesAllSources,
} from "@/helpers/provider_permissions";
import { goBack } from "@/helpers/navigation";
import { confirmProviderRemoval } from "@/helpers/provider_removal";
import { providerPageEntries } from "@/helpers/settings_pages";
import {
  providerListingRoute,
  providerListRoute,
} from "@/helpers/settings_sections";
import { api } from "@/plugins/api";
import {
  ConfigEntry,
  ConfigValueType,
  EventType,
  ProviderConfig,
  ProviderStatus,
  ProviderType,
} from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";
import AmbientSoundsCustomSounds from "./AmbientSoundsCustomSounds.vue";
import EditConfig from "./EditConfig.vue";

// global refs
const router = useRouter();
const { t } = useI18n();
const config = ref<ProviderConfig>();
const editConfig = ref<InstanceType<typeof EditConfig>>();
const loading = ref(false);
const toggleLoading = ref(false);
const showRenameDialog = ref(false);
const renameLoading = ref(false);
const saveErrorOpen = ref(false);
const saveErrorMessage = ref("");
const lastSubmitValues = ref<Record<string, ConfigValueType>>();
const editedProviderName = useEditedProviderName();
const {
  users,
  accessShareCandidates,
  accessDialogConfig,
  showAccessDialog,
  accessSummary,
  openAccessDialog,
} = useProviderAccess({
  managesAllSources,
  canOwnSources,
  // the users only name the owner and fill the dialog of the access row
  needsUsers: () => !!config.value && canConfigureSourceAccess(config.value),
});
let configLoadRequestId = 0;
let configRefreshRequestId = 0;
let toggleRequestId = 0;
let removedInstanceId: string | undefined;
let unsubProvidersUpdated: (() => void) | undefined;

// props
const props = defineProps<{
  instanceId?: string;
}>();

// computed properties
const allConfigEntries = computed(() => {
  if (!config.value) return [];
  return Object.values(config.value.values);
});

// the settings the provider's own settings page shows in place of this one
const pageConfigEntries = computed(() =>
  config.value
    ? providerPageEntries(config.value.domain, allConfigEntries.value)
    : [],
);

const providerManifest = computed(() => {
  if (!config.value) return undefined;
  return api.providerManifests[config.value.domain];
});

const providerName = computed(() =>
  config.value
    ? providerDisplayName(
        config.value,
        api.providers[config.value.instance_id],
        providerManifest.value,
      )
    : "",
);

// watchers
// hidden from the form, while it still saves and guards their values; hidden
// rather than left out, so the entries depending on them still resolve
watch(
  pageConfigEntries,
  (entries) => {
    for (const entry of entries) entry.hidden = true;
  },
  { immediate: true },
);

watch(
  () => props.instanceId,
  (val) => {
    if (val) void loadConfig(val);
  },
  { immediate: true },
);

// the breadcrumb above this page shows whatever name this heading shows, so
// the two cannot disagree for a provider that is not loaded but has a custom
// name of its own
watch(
  providerName,
  (name) => {
    editedProviderName.value = name;
  },
  { immediate: true },
);

onMounted(() => {
  unsubProvidersUpdated = api.subscribe(EventType.PROVIDERS_UPDATED, () => {
    if (props.instanceId) void refreshProviderConfig(props.instanceId);
  });
});

onBeforeUnmount(() => {
  unsubProvidersUpdated?.();
  // a later visit to another provider should fall back to the manifest name
  // rather than linger on this one
  editedProviderName.value = "";
});

// methods
const providersRoute = function () {
  return config.value
    ? providerListingRoute(config.value, providerManifest.value?.provides)
    : providerListRoute(ProviderType.MUSIC);
};

const backToProviders = function () {
  goBack(router, providersRoute());
};

const resetToDefaults = function () {
  editConfig.value?.resetToDefaults();
};

const onReload = function () {
  if (!config.value) return;
  api
    .reloadProvider(config.value.instance_id)
    .then(() => toast.success(t("settings.provider_reloading")))
    // the api reports a failing reload itself
    .catch(() => {});
  backToProviders();
};

const toggleEnabled = async function () {
  if (
    !config.value ||
    (config.value.enabled && !providerManifest.value?.allow_disable)
  ) {
    return;
  }

  const instanceId = config.value.instance_id;
  const requestId = ++toggleRequestId;
  toggleLoading.value = true;
  try {
    const updatedConfig = await api.saveProviderConfig(
      config.value.domain,
      { enabled: !config.value.enabled },
      instanceId,
    );
    if (!isCurrentProvider(instanceId)) return;

    config.value.enabled = updatedConfig.enabled;
    config.value.status = updatedConfig.status;
    config.value.last_error = updatedConfig.last_error;
    toast.success(t("settings.provider_saved"));
  } catch {
    // the api reports the failure itself; the page shows what the server kept
    if (!isCurrentProvider(instanceId)) return;
    await refreshProviderConfig(instanceId);
  } finally {
    if (requestId === toggleRequestId) {
      toggleLoading.value = false;
    }
  }
};

const onReconfigure = function () {
  if (!config.value) return;
  const instanceId = config.value.instance_id;
  eventbus.emit("setupFlowDialog", {
    kind: "reconfigure",
    instanceId,
    name: providerName.value,
    onFlowEnded: () => {
      void refreshProviderConfig(instanceId);
    },
  });
};

const onTroubleshoot = function () {
  if (!config.value) return;
  eventbus.emit("setupFlowDialog", {
    kind: "troubleshoot",
    instanceId: config.value.instance_id,
    name: providerName.value,
  });
};

const onRemove = function () {
  if (!config.value) return;
  const instanceId = config.value.instance_id;
  const name = providerName.value;
  confirmProviderRemoval(config.value, name, async () => {
    removedInstanceId = instanceId;
    try {
      await api.removeProviderConfig(instanceId);
      toast.success(t("settings.provider_removed", [name]));
      // another source opened meanwhile keeps its page and its edits
      if (!isCurrentProvider(instanceId)) return;
      // the source is gone, and with it the page showing its settings; unsaved
      // edits have nothing left to save to, so they must not hold the way out
      editConfig.value?.discardChanges();
      // replaced, so going back never returns to the page of the removed source
      router.replace(providersRoute());
    } catch (err) {
      removedInstanceId = undefined;
      toast.error(String(err));
    }
  });
};

const onAccessSaved = function (savedConfig: ProviderConfig) {
  if (config.value?.instance_id === savedConfig.instance_id) {
    config.value.access = savedConfig.access;
  }
};

const retrySave = function () {
  saveErrorOpen.value = false;
  if (lastSubmitValues.value) onSubmit(lastSubmitValues.value);
};

const onSubmit = async function (values: Record<string, ConfigValueType>) {
  // save provider config
  loading.value = true;
  lastSubmitValues.value = values;
  values["enabled"] = config.value!.enabled;
  // the save error dialog shows the server's reason, so skip the global toast
  api
    .saveProviderConfig(
      config.value!.domain,
      values,
      config.value!.instance_id,
      { suppressGlobalError: true },
    )
    .then(() => {
      toast.success(t("settings.provider_saved"));
      backToProviders();
    })
    .catch((err) => {
      saveErrorMessage.value = String(err);
      saveErrorOpen.value = true;
      editConfig.value?.saveFailed();
    })
    .finally(() => {
      loading.value = false;
    });
};

const onImmediateApply = async function (
  values: Record<string, ConfigValueType>,
) {
  // Immediately apply a config value change to the backend
  // and refresh the local config with the server response
  const updatedConfig = await api.saveProviderConfig(
    config.value!.domain,
    values,
    config.value!.instance_id,
  );
  // a refresh asked before this save landed may answer with the value it replaced
  configRefreshRequestId++;
  config.value!.values = mergeStoredEntries(updatedConfig.values);
};

const { onAction } = useConfigAction({
  config,
  loading,
  invokeAction: (action) =>
    api.invokeProviderConfigAction(config.value!.instance_id, action),
  saveValues: (values) =>
    api.saveProviderConfig(
      config.value!.domain,
      values,
      config.value!.instance_id,
    ),
  answeredBy: () => config.value!.domain,
  pageInstance: () => config.value!.instance_id,
});

const saveRename = async function (name: string) {
  // both the save button and the enter key submit, so a rename already on its
  // way is left to finish rather than racing a second one
  if (!config.value || renameLoading.value) return;
  // the name is applied right away so the page shows it at once, which means a
  // rejected save has to put the previous one back
  const renamedConfig = config.value;
  const previousName = renamedConfig.name;
  renamedConfig.name = name;
  renameLoading.value = true;
  try {
    const savedConfig = await api.saveProviderConfig(
      renamedConfig.domain,
      { name: renamedConfig.name || null },
      renamedConfig.instance_id,
    );
    // the stored name is the server's to decide, so its answer replaces what
    // was typed
    renamedConfig.name = savedConfig.name;
    toast.success(t("settings.provider_saved"));
  } catch {
    // the api reports the failure itself
    renamedConfig.name = previousName;
  } finally {
    renameLoading.value = false;
    showRenameDialog.value = false;
  }
};

async function loadConfig(instanceId: string) {
  const requestId = ++configLoadRequestId;
  try {
    const updatedConfig = await api.getProviderConfig(instanceId);
    if (requestId === configLoadRequestId && props.instanceId === instanceId) {
      // a member only manages the music sources it owns, the rest is admin-only
      if (!canManageSource(updatedConfig)) {
        router.replace(providerListRoute(ProviderType.MUSIC));
        return;
      }
      config.value = updatedConfig;
    }
  } catch (err) {
    if (requestId === configLoadRequestId) {
      toast.error(String(err));
    }
  }
}

async function refreshProviderConfig(instanceId: string) {
  if (config.value?.instance_id !== instanceId) return;
  // the server announces a removal while this page is still open, but has no
  // settings of that provider left to give
  if (instanceId === removedInstanceId) return;
  const requestId = ++configRefreshRequestId;
  try {
    const updatedConfig = await api.getProviderConfig(instanceId);
    if (
      requestId === configRefreshRequestId &&
      props.instanceId === instanceId &&
      config.value?.instance_id === instanceId
    ) {
      config.value.enabled = updatedConfig.enabled;
      config.value.status = updatedConfig.status;
      config.value.last_error = updatedConfig.last_error;
      config.value.values = mergeStoredEntries(updatedConfig.values);
    }
  } catch (err) {
    if (requestId === configRefreshRequestId) {
      toast.error(String(err));
    }
  }
}

// the edits that wait for a save stay; without a form there are none
function mergeStoredEntries(stored: Record<string, ConfigEntry>) {
  return editConfig.value?.mergeStoredEntries(stored) ?? stored;
}

function isCurrentProvider(instanceId: string) {
  return (
    props.instanceId === instanceId && config.value?.instance_id === instanceId
  );
}
</script>
