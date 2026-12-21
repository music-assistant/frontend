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

      <RemoteAccessStatus
        :info="remoteAccessInfo"
        :switching="switching"
        @toggle="toggleRemoteAccess"
      />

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

      <RemoteAccessSharing
        v-if="remoteAccessInfo.enabled && remoteAccessInfo.remote_id"
        :remote-id="remoteAccessInfo.remote_id"
      />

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
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import RemoteAccessSharing from "@/components/settings/remote-access/RemoteAccessSharing.vue";
import RemoteAccessStatus from "@/components/settings/remote-access/RemoteAccessStatus.vue";
import RemoteAccessTechnicalDetails from "@/components/settings/remote-access/RemoteAccessTechnicalDetails.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/plugins/api";
import type { RemoteAccessInfo } from "@/plugins/api/interfaces";
import { CircleCheck, CloudAlert, ExternalLink } from "@lucide/vue";
import { onMounted, onUnmounted, ref } from "vue";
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
</script>
