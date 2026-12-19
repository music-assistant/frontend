<template>
  <div class="flex flex-col gap-6 p-6 max-md:gap-5 max-md:px-3 max-md:py-4">
    <SettingsPageHeader page="remote_access" />
    <div v-if="loading" class="flex min-h-[400px] items-center justify-center">
      <Spinner class="size-16 text-primary" />
    </div>
    <div v-else-if="remoteAccessInfo" class="flex flex-col gap-6">
      <Card>
        <CardContent>
          <p class="mb-6 text-base leading-[1.6] text-foreground/70">
            {{ $t("settings.remote_access_explanation_intro") }}
          </p>
          <div
            class="mt-4 grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-3 max-[960px]:grid-cols-1"
          >
            <div
              v-for="feature in features"
              :key="feature"
              class="flex items-center gap-2 text-sm text-foreground/70"
            >
              <CircleCheck class="size-5 shrink-0 text-primary" />
              <span>{{ $t(feature) }}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader :class="{ 'border-b': remoteAccessInfo.enabled }">
          <CardTitle>{{ $t("settings.remote_access_status") }}</CardTitle>
          <div class="text-base text-foreground/70">
            {{
              remoteAccessInfo.enabled
                ? $t("settings.remote_access_enabled")
                : $t("settings.remote_access_disabled")
            }}
          </div>
          <CardAction class="flex items-center gap-2 self-center">
            <Spinner v-if="switching" class="text-primary" />
            <Switch
              :model-value="remoteAccessInfo.enabled"
              :disabled="switching"
              :aria-label="$t('settings.remote_access_status')"
              class="relative before:absolute before:-inset-3 before:content-['']"
              @update:model-value="toggleRemoteAccess"
            />
          </CardAction>
        </CardHeader>
        <CardContent
          v-if="remoteAccessInfo.enabled"
          class="flex flex-wrap gap-3"
        >
          <Badge
            v-if="remoteAccessInfo.connected"
            class="max-w-full border-transparent bg-green-700 px-3 py-1 text-left text-sm whitespace-normal text-white [overflow-wrap:anywhere]"
          >
            {{ $t("settings.remote_access_connected") }}
          </Badge>
          <Badge
            v-else
            variant="warning"
            class="max-w-full px-3 py-1 text-left text-sm whitespace-normal [overflow-wrap:anywhere]"
          >
            {{ $t("settings.remote_access_connecting") }}
          </Badge>
          <Badge
            variant="outline"
            class="max-w-full px-3 py-1 text-left text-sm whitespace-normal [overflow-wrap:anywhere]"
            :class="
              remoteAccessInfo.using_ha_cloud
                ? 'border-green-600 text-green-700 dark:text-green-400'
                : ''
            "
          >
            {{
              remoteAccessInfo.using_ha_cloud
                ? $t("settings.remote_access_mode_optimized")
                : $t("settings.remote_access_mode_basic")
            }}
          </Badge>
        </CardContent>
      </Card>

      <Card v-if="remoteAccessInfo.enabled && !remoteAccessInfo.using_ha_cloud">
        <CardContent class="flex flex-col items-center text-center">
          <CloudAlert class="mb-4 size-[60px] text-primary" />
          <CardTitle class="mb-3">
            {{ $t("settings.remote_access_mode_basic") }}
          </CardTitle>
          <p
            class="mb-6 max-w-[600px] text-base leading-[1.6] text-foreground/80"
          >
            {{ $t("settings.remote_access_mode_basic_description") }}
          </p>
          <Button
            as-child
            size="lg"
            class="mt-2 h-auto max-w-full py-2 whitespace-normal"
          >
            <a
              href="https://www.nabucasa.com/link/"
              target="_blank"
              rel="noopener"
              class="no-underline"
            >
              {{ $t("settings.remote_access_upgrade_to_optimized") }}
              <ExternalLink class="size-4" aria-hidden="true" />
            </a>
          </Button>
        </CardContent>
      </Card>

      <div
        v-if="remoteAccessInfo.enabled && remoteAccessInfo.remote_id"
        class="grid grid-cols-2 gap-4 max-[1160px]:grid-cols-1"
      >
        <Card>
          <CardHeader class="flex items-center gap-2">
            <IdCard class="size-7 text-primary" />
            <CardTitle>{{ $t("settings.remote_access_your_id") }}</CardTitle>
          </CardHeader>
          <CardContent>
            <p class="mb-4 text-sm leading-normal text-foreground/70">
              {{ $t("settings.remote_access_id_explanation") }}
            </p>
            <div
              class="flex items-center gap-3 max-[500px]:flex-col max-[500px]:items-stretch max-[500px]:gap-2"
            >
              <SegmentedCodeInput
                readonly
                class="min-w-0 flex-1"
                :model-value="remoteIdParts"
                :layout="remoteIdLayout"
              />
              <Button
                variant="ghost"
                size="icon-sm"
                class="shrink-0 text-primary max-[500px]:self-end"
                :title="$t('settings.remote_access_copy_id')"
                :aria-label="$t('settings.remote_access_copy_id')"
                @click="copyRemoteId"
              >
                <Copy class="size-4" />
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="flex items-center gap-2">
            <QrCode class="size-7 text-primary" />
            <CardTitle>{{ $t("settings.remote_access_qr_code") }}</CardTitle>
          </CardHeader>
          <CardContent>
            <p class="mb-4 text-sm leading-normal text-foreground/70">
              {{ $t("settings.remote_access_qr_code_description") }}
            </p>
            <div class="flex items-center">
              <img
                v-if="qrCodeDataUrl"
                :src="qrCodeDataUrl"
                alt="Remote ID QR Code"
                class="size-40 rounded-lg bg-white p-2 shadow-md"
              />
              <Spinner v-else class="size-8 text-primary" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card v-if="remoteAccessInfo.enabled && remoteAccessInfo.remote_id">
        <CardHeader>
          <CardTitle>{{ $t("settings.remote_access_how_to_use") }}</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="flex flex-col gap-5">
            <div
              v-for="(step, index) in steps"
              :key="step"
              class="flex items-start gap-4 max-[960px]:gap-3"
            >
              <div
                class="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground max-[960px]:size-8 max-[960px]:text-sm"
              >
                {{ index + 1 }}
              </div>
              <div
                class="flex-1 pt-1.5 text-[0.95rem] leading-[1.6] text-foreground/80"
              >
                {{ $t(step) }}
                <Button
                  v-if="index === 0"
                  as-child
                  variant="link"
                  size="sm"
                  class="ml-1 h-auto p-0"
                >
                  <a
                    href="https://app.music-assistant.io"
                    target="_blank"
                    rel="noopener"
                  >
                    app.music-assistant.io
                    <ExternalLink class="size-3" aria-hidden="true" />
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <RemoteAccessTechnicalDetails
        v-if="remoteAccessInfo.enabled"
        :using-ha-cloud="remoteAccessInfo.using_ha_cloud"
      />
    </div>

    <Alert v-else variant="destructive" class="m-6 w-auto">
      <AlertDescription>{{
        $t("settings.remote_access_error_loading")
      }}</AlertDescription>
    </Alert>
  </div>
</template>

<script setup lang="ts">
import SegmentedCodeInput from "@/components/SegmentedCodeInput.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import RemoteAccessTechnicalDetails from "@/components/settings/remote-access/RemoteAccessTechnicalDetails.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { REMOTE_ID_GROUPS, splitCode } from "@/helpers/segmented_code";
import { copyToClipboard } from "@/helpers/utils";
import { api } from "@/plugins/api";
import type { RemoteAccessInfo } from "@/plugins/api/interfaces";
import {
  CircleCheck,
  CloudAlert,
  Copy,
  ExternalLink,
  IdCard,
  QrCode,
} from "@lucide/vue";
import QRCode from "qrcode";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

const { t } = useI18n();
const features = [
  "settings.remote_access_feature_webrtc",
  "settings.remote_access_feature_encrypted",
  "settings.remote_access_feature_no_port_forwarding",
  "settings.remote_access_explanation_ha_cloud",
];
const steps = [
  "settings.remote_access_step_1",
  "settings.remote_access_step_2",
  "settings.remote_access_step_3",
];
const loading = ref(true);
const switching = ref(false);
const remoteAccessInfo = ref<RemoteAccessInfo | null>(null);
let pollInterval: ReturnType<typeof setInterval> | null = null;

// Set by the unmount hook, so the startup below can tell that the view it is
// setting things up for is already gone.
let unmounted = false;

const remoteIdLayout = REMOTE_ID_GROUPS.map((length) => ({ length }));
const remoteIdParts = computed(() =>
  splitCode(remoteAccessInfo.value?.remote_id || "", REMOTE_ID_GROUPS),
);

onMounted(async () => {
  await loadRemoteAccessInfo();
  // The first load can outlast the view, and the unmount hook only reaches
  // what was already set up by the time it ran.
  if (unmounted) return;

  pollInterval = setInterval(async () => {
    await loadRemoteAccessInfo(true);
  }, 5000);
});

onUnmounted(() => {
  unmounted = true;
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
});

const loadRemoteAccessInfo = async (silent = false) => {
  if (!silent) {
    loading.value = true;
  }
  try {
    remoteAccessInfo.value = await api.getRemoteAccessInfo();
  } catch (error) {
    console.error("Error loading remote access info:", error);
    if (!silent) {
      toast.error(t("settings.remote_access_error_loading"));
    }
  } finally {
    if (!silent) {
      loading.value = false;
    }
  }
};

const toggleRemoteAccess = async (enabled: boolean) => {
  if (!remoteAccessInfo.value || switching.value) return;

  switching.value = true;
  try {
    remoteAccessInfo.value = await api.configureRemoteAccess(enabled);
    toast.success(
      enabled
        ? t("settings.remote_access_enabled_success")
        : t("settings.remote_access_disabled_success"),
    );
  } catch (error) {
    console.error("Error toggling remote access:", error);
    toast.error(t("settings.remote_access_error_toggle"));
  } finally {
    switching.value = false;
  }
};

const copyRemoteId = async () => {
  if (!remoteAccessInfo.value?.remote_id) return;

  // Format with dashes for user-friendly sharing
  const formattedId = remoteIdParts.value.join("-");
  const success = await copyToClipboard(formattedId);
  if (success) {
    toast.success(t("settings.remote_access_id_copied"));
  } else {
    toast.error(t("settings.remote_access_error_copy"));
  }
};

// QR Code generation
const qrCodeDataUrl = ref<string | null>(null);

const generateQrCode = async (remoteId: string) => {
  if (!remoteId) {
    qrCodeDataUrl.value = null;
    return;
  }

  try {
    // Generate QR code with the remote ID
    // The QR code contains a URL that will auto-fill the remote ID on the login page
    const qrData = `https://app.music-assistant.io/?remote_id=${remoteId}`;
    qrCodeDataUrl.value = await QRCode.toDataURL(qrData, {
      width: 200,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });
  } catch (error) {
    console.error("Error generating QR code:", error);
    qrCodeDataUrl.value = null;
  }
};

// Watch for remote ID changes and regenerate QR code
watch(
  () => remoteAccessInfo.value?.remote_id,
  (newRemoteId) => {
    if (newRemoteId) {
      generateQrCode(newRemoteId);
    } else {
      qrCodeDataUrl.value = null;
    }
  },
  { immediate: true },
);
</script>
