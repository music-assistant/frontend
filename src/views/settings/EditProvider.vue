<template>
  <section class="p-6 max-md:px-3 max-md:py-4">
    <div v-if="config && providerManifest">
      <!-- Disabled banner -->
      <v-alert
        v-if="!config.enabled"
        type="warning"
        variant="tonal"
        class="max-md:mb-4 md:mb-6"
        closable
      >
        <div class="disabled-banner">
          <span>{{ $t("settings.provider_disabled") }}</span>
          <v-btn
            v-if="canToggleSource(config)"
            size="small"
            color="warning"
            variant="flat"
            :loading="toggleLoading"
            @click="toggleEnabled"
          >
            {{ $t("settings.enable") }}
          </v-btn>
        </div>
      </v-alert>

      <!-- Error banner: shows why the provider failed to load -->
      <div
        v-if="
          config.enabled &&
          (config.last_error || config.status === ProviderStatus.AUTH_REQUIRED)
        "
        class="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive max-md:mb-4 md:mb-6"
      >
        <TriangleAlert class="size-5 shrink-0" />
        <div class="min-w-0 flex-1">
          <div class="font-semibold">
            {{ $t("settings.provider_requires_attention") }}
          </div>
          <!-- markdown: a retirement message links to the replacement add-on -->
          <MarkdownText
            class="mt-0.5 text-sm opacity-90"
            :text="
              config.last_error?.message ||
              $t('settings.provider_status_auth_required')
            "
          />
          <div class="mt-3 flex flex-wrap gap-2">
            <!-- incompatible: nothing to fix, offer to remove the provider -->
            <Button
              v-if="config.status === ProviderStatus.INCOMPATIBLE"
              size="sm"
              variant="destructive"
              @click="onRemove"
            >
              <Trash2 class="size-4" />
              {{ $t("settings.remove_provider") }}
            </Button>
            <template v-else>
              <!-- auth required / error: relaunch the setup (reconfigure) flow -->
              <Button
                v-if="canReconfigure"
                size="sm"
                variant="destructive"
                @click="onReconfigure"
              >
                <Wrench class="size-4" />
                {{ $t("settings.reconfigure") }}
              </Button>
              <!-- error: also offer a plain reload -->
              <Button
                v-if="config.status === ProviderStatus.ERROR"
                size="sm"
                variant="outline"
                @click="onReload"
              >
                <RotateCw class="size-4" />
                {{ $t("settings.reload") }}
              </Button>
            </template>
            <Button
              size="sm"
              variant="outline"
              data-testid="provider-error-troubleshoot"
              @click="onTroubleshoot"
            >
              <Toolbox class="size-4" />
              {{ $t("settings.troubleshoot") }}
            </Button>
          </div>
        </div>
      </div>

      <!-- Header card -->
      <Card class="gap-0 py-0 max-md:mb-4 md:mb-6">
        <!-- not pr-14: Vuetify has a class of that name, which ignores the breakpoint -->
        <CardHeader
          class="relative flex items-center gap-3 p-4 pr-[3.5rem] sm:items-start sm:gap-4 sm:p-6 sm:pr-16"
        >
          <ProviderIcon
            :domain="config.domain"
            :size="48"
            class="shrink-0 max-sm:[--provider-icon-size:40px]"
          />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-lg leading-tight font-semibold sm:text-xl">
                {{ providerName }}
              </h2>
              <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="$t('settings.set_custom_name')"
                :title="$t('settings.set_custom_name')"
                @click="showRenameDialog = true"
              >
                <Pencil class="size-4" />
                <span class="sr-only">{{
                  $t("settings.set_custom_name")
                }}</span>
              </Button>
              <Badge
                data-testid="provider-status"
                variant="outline"
                :class="providerStatusClass"
              >
                <span
                  class="size-1.5 rounded-full bg-current"
                  aria-hidden="true"
                ></span>
                {{ providerStatusLabel }}
              </Badge>
              <ProviderMaintainerMarker
                v-if="isCommunityProvider(providerManifest)"
                variant="icon"
              />
            </div>
            <CardDescription
              class="mt-0.5 max-w-3xl leading-snug max-sm:line-clamp-2 sm:mt-2 sm:leading-relaxed"
            >
              {{ providerManifest.description }}
            </CardDescription>
            <!-- eslint-disable vue/no-v-html -- providerMarkdownToHtml sanitizes with DOMPurify -->
            <div
              v-if="showCodeowners"
              data-testid="provider-codeowners"
              class="mt-3 text-xs text-muted-foreground max-sm:hidden [&_a]:text-primary [&_a]:hover:underline"
              v-html="
                providerMarkdownToHtml(getAuthorsMarkdown(providerMaintainers))
              "
            ></div>
            <div
              v-if="providerManifest.credits.length"
              class="text-xs text-muted-foreground max-sm:hidden [&_a]:text-primary [&_a]:hover:underline"
              :class="showCodeowners ? 'mt-1' : 'mt-3'"
              v-html="
                providerMarkdownToHtml(
                  getCreditsMarkdown(providerManifest.credits),
                )
              "
            ></div>
            <!-- eslint-enable vue/no-v-html -->
          </div>
          <Button
            data-testid="provider-menu"
            variant="ghost"
            size="icon-sm"
            class="absolute top-4 right-4"
            aria-haspopup="menu"
            :aria-label="$t('more_options')"
            @click="openProviderMenu"
          >
            <MoreVertical class="size-4" />
          </Button>
        </CardHeader>
        <!-- a phone has no room for these actions, the page menu offers them there -->
        <CardContent
          class="flex flex-wrap items-center gap-3 border-t bg-muted/20 px-6 py-4 max-sm:hidden"
        >
          <Button
            v-if="canReconfigure"
            data-testid="provider-reconfigure"
            @click="onReconfigure"
          >
            <Wrench class="size-4" />
            {{ $t("settings.reconfigure") }}
          </Button>
          <Button
            v-if="canCalibrateSendspinSync"
            data-testid="provider-sendspin-sync-calibrate"
            variant="outline"
            @click="openSendspinSyncCalibration"
          >
            <AudioLines class="size-4" />
            {{ $t("providers.sendspin.calibration.open") }}
          </Button>
          <Button
            v-if="documentationUrl"
            as="a"
            data-testid="provider-documentation"
            variant="outline"
            :href="documentationUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            <BookOpen class="size-4" />
            {{ $t("settings.documentation") }}
          </Button>
          <Button
            v-if="knownIssuesUrl"
            as="a"
            data-testid="provider-known-issues"
            variant="outline"
            :href="knownIssuesUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            <CircleAlert class="size-4" />
            {{ $t("settings.known_issues") }}
          </Button>
          <Button
            as="a"
            data-testid="provider-get-help"
            variant="outline"
            :href="helpUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            <LifeBuoy class="size-4" />
            {{ $t("settings.provider_get_help") }}
          </Button>
        </CardContent>
      </Card>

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
    <Dialog v-model:open="showRenameDialog">
      <DialogContent class="sm:max-w-[400px]" :aria-describedby="undefined">
        <DialogHeader>
          <DialogTitle>{{ $t("settings.provider_name") }}</DialogTitle>
        </DialogHeader>
        <form @submit.prevent="saveRename">
          <Input
            v-model="editName"
            :aria-label="$t('settings.provider_name')"
            :placeholder="
              api.getProvider(config?.instance_id ?? '')?.name ||
              api.providerManifests[config?.domain ?? '']?.name
            "
          />
        </form>
        <DialogFooter>
          <Button variant="outline" @click="showRenameDialog = false">
            {{ $t("close") }}
          </Button>
          <Button
            data-testid="provider-rename-save"
            :loading="renameLoading"
            @click="saveRename"
          >
            {{ $t("settings.save") }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <v-overlay
      :model-value="loading || toggleLoading"
      scrim="true"
      persistent
      style="display: flex; align-items: center; justify-content: center"
    >
      <v-progress-circular indeterminate size="64" color="primary" />
    </v-overlay>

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
import { SENDSPIN_DOMAIN } from "@/constants";
import MarkdownText from "@/components/MarkdownText.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import ProviderSaveErrorDialog from "@/components/ProviderSaveErrorDialog.vue";
import ProviderAccessDialog from "@/components/settings/providers/ProviderAccessDialog.vue";
import ProviderMaintainerMarker from "@/components/settings/providers/ProviderMaintainerMarker.vue";
import ProviderSettingsLinks from "@/components/settings/providers/ProviderSettingsLinks.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useProviderAccess } from "@/composables/settings/providers/useProviderAccess";
import { useConfigAction } from "@/composables/useConfigAction";
import { useEditedProviderName } from "@/composables/useEditedProviderName";
import { getEventPosition } from "@/composables/useHoldToOpenMenu";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import {
  getProviderHelpUrl,
  getProviderMaintainers,
  getProviderStatusTranslationKey,
  getProviderSupportIssuesUrl,
  isCommunityProvider,
  providerDisplayName,
} from "@/helpers/provider_config";
import {
  canConfigureSourceAccess,
  canManageSource,
  canOwnSources,
  canReconfigureSource,
  canToggleSource,
  managesAllSources,
} from "@/helpers/provider_permissions";
import { goBack } from "@/helpers/navigation";
import { confirmProviderRemoval } from "@/helpers/provider_removal";
import { getProviderSettingsMenuItems } from "@/helpers/provider_settings_actions";
import { providerPageEntries } from "@/helpers/settings_pages";
import {
  providerListingRoute,
  providerListRoute,
} from "@/helpers/settings_sections";
import {
  getExternalLinkUrl,
  openLinkInNewTab,
  providerMarkdownToHtml,
} from "@/helpers/utils";
import { api } from "@/plugins/api";
import {
  ConfigEntry,
  ConfigValueType,
  EventType,
  ProviderConfig,
  ProviderStatus,
  ProviderType,
  Scope,
} from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import {
  AudioLines,
  BookOpen,
  CircleAlert,
  LifeBuoy,
  MoreVertical,
  Pencil,
  RotateCw,
  RotateCcw,
  Toolbox,
  Trash2,
  TriangleAlert,
  Wrench,
} from "@lucide/vue";
import { useMediaQuery } from "@vueuse/core";
import { computed, markRaw, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";
import { authManager } from "@/plugins/auth";
import AmbientSoundsCustomSounds from "./AmbientSoundsCustomSounds.vue";
import EditConfig from "./EditConfig.vue";

// Tailwind's max-sm, below which the header card hides its footer
const FOOTER_HIDDEN_QUERY = "(width < 40rem)";

// global refs
const router = useRouter();
const { t } = useI18n();
const footerHidden = useMediaQuery(FOOTER_HIDDEN_QUERY);
const config = ref<ProviderConfig>();
const editConfig = ref<InstanceType<typeof EditConfig>>();
const loading = ref(false);
const toggleLoading = ref(false);
const showRenameDialog = ref(false);
const renameLoading = ref(false);
const editName = ref("");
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

const canReconfigure = computed(
  () => !!config.value && canReconfigureSource(config.value),
);

const providerStatusLabel = computed(() =>
  t(
    getProviderStatusTranslationKey(
      config.value?.status,
      providerManifest.value?.stage,
    ),
  ),
);

const providerStatusClass = computed(() =>
  getProviderStatusBadgeClass(config.value?.status),
);

// a community provider's issues are with its maintainer, where Get help links to
const knownIssuesUrl = computed(() =>
  isCommunityProvider(providerManifest.value)
    ? undefined
    : getProviderSupportIssuesUrl(config.value?.domain ?? ""),
);

const helpUrl = computed(() =>
  providerManifest.value ? getProviderHelpUrl(providerManifest.value) : "",
);

const providerMaintainers = computed(() =>
  providerManifest.value ? getProviderMaintainers(providerManifest.value) : [],
);

// a provider owned only by the project names no maintainers
const showCodeowners = computed(() => providerMaintainers.value.length > 0);

const documentationUrl = computed(() => {
  return getExternalLinkUrl(providerManifest.value?.documentation);
});

// mirrors the sendspin-sync route guard, so the link is only offered when
// following it reaches the calibration page
const canCalibrateSendspinSync = computed(
  () =>
    config.value?.domain === SENDSPIN_DOMAIN &&
    authManager.hasScope(Scope.CONFIG_PLAYERS_WRITE),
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

watch(showRenameDialog, (val) => {
  if (val && config.value) {
    editName.value = config.value.name || "";
  }
});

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

const openSendspinSyncCalibration = function () {
  router.push({ name: "sendspin-sync" });
};

const resetToDefaults = function () {
  editConfig.value?.resetToDefaults();
};

const openProviderMenu = function (evt: MouseEvent) {
  if (!config.value) return;
  const menuItems = getProviderSettingsMenuItems(config.value, {
    onToggleEnabled: toggleEnabled,
    onReload,
    onRemove,
  });
  // resetting acts on the form rather than on the provider, so it is not part
  // of the menu the sources list shares
  menuItems.push({
    label: "settings.reset_to_defaults",
    action: resetToDefaults,
    icon: markRaw(RotateCcw),
    disabled: !config.value.enabled,
  });
  if (footerHidden.value) menuItems.unshift(...getFooterMenuItems());
  // a click from the keyboard carries no coordinates, so fall back to the
  // button itself and the menu opens against it rather than in the corner
  const { x, y } = getEventPosition(evt);
  const trigger =
    x || y
      ? undefined
      : (evt.currentTarget as HTMLElement | null)?.getBoundingClientRect();
  eventbus.emit("contextmenu", {
    items: menuItems,
    posX: trigger ? trigger.left : x,
    posY: trigger ? trigger.bottom : y,
  });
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
});

const getAuthorsMarkdown = function (authors: string[]) {
  const allAuthors: string[] = [];
  for (const author of authors) {
    if (author.includes("@")) {
      const authorName = author.replace("@", "");
      allAuthors.push(
        `[${authorName}](https://github.com/${author.replace("@", "")})`,
      );
    } else {
      allAuthors.push(author);
    }
  }
  return `**${t("settings.provider_codeowners")}**: ` + allAuthors.join(" / ");
};

const getCreditsMarkdown = function (credits: string[]) {
  return `**${t("settings.provider_credits")}**: ` + credits.join(" / ");
};

const saveRename = async function () {
  // both the save button and the enter key submit, so a rename already on its
  // way is left to finish rather than racing a second one
  if (!config.value || renameLoading.value) return;
  // the name is applied right away so the page shows it at once, which means a
  // rejected save has to put the previous one back
  const renamedConfig = config.value;
  const previousName = renamedConfig.name;
  renamedConfig.name = editName.value || "";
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

// the actions of the header card's footer, for the page menu while it is hidden
function getFooterMenuItems(): ContextMenuItem[] {
  return [
    {
      label: "settings.reconfigure",
      action: onReconfigure,
      icon: markRaw(Wrench),
      hide: !canReconfigure.value,
    },
    {
      label: "providers.sendspin.calibration.open",
      action: openSendspinSyncCalibration,
      icon: markRaw(AudioLines),
      hide: !canCalibrateSendspinSync.value,
    },
    {
      label: "settings.documentation",
      action: () => openLinkInNewTab(documentationUrl.value ?? ""),
      icon: markRaw(BookOpen),
      hide: !documentationUrl.value,
    },
    {
      label: "settings.known_issues",
      action: () => openLinkInNewTab(knownIssuesUrl.value ?? ""),
      icon: markRaw(CircleAlert),
      hide: !knownIssuesUrl.value,
    },
    {
      label: "settings.provider_get_help",
      action: () => openLinkInNewTab(helpUrl.value),
      icon: markRaw(LifeBuoy),
    },
  ];
}

function getProviderStatusBadgeClass(status?: ProviderStatus | null) {
  switch (status) {
    case ProviderStatus.LOADED:
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    case ProviderStatus.LOADING:
      return "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400";
    case ProviderStatus.AUTH_REQUIRED:
    case ProviderStatus.INCOMPATIBLE:
      return "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-400";
    case ProviderStatus.ERROR:
      return "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400";
    default:
      return "border-muted-foreground/30 bg-muted text-muted-foreground";
  }
}

function isCurrentProvider(instanceId: string) {
  return (
    props.instanceId === instanceId && config.value?.instance_id === instanceId
  );
}
</script>

<style scoped>
.disabled-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
</style>
