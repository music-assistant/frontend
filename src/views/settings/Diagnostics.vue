<template>
  <div
    class="flex flex-col gap-6 p-6 pb-40 max-md:gap-5 max-md:px-3 max-md:pt-4"
  >
    <SettingsPageHeader page="diagnostics" />
    <UnsupportedInstallBanner />
    <UnsupportedCpuBanner />
    <Card class="gap-0 overflow-hidden py-0">
      <CardHeader class="shrink-0 border-b px-6 py-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Switch id="auto-refresh" v-model="autoRefresh" />
            <Label class="cursor-pointer" for="auto-refresh">
              {{ $t("settings.auto_refresh_log") }}
            </Label>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              :disabled="refreshing"
              @click="refreshLog"
            >
              <RefreshCw class="size-4" />
              {{ $t("settings.reload") }}
            </Button>
            <Button
              variant="outline"
              size="sm"
              :disabled="downloadingLog"
              data-testid="download-log"
              @click="downloadLog"
            >
              <Spinner v-if="downloadingLog" class="size-4" />
              <Download v-else class="size-4" />
              {{ $t("settings.download_log") }}
            </Button>
            <Button
              size="sm"
              :disabled="downloadingDiagnostics"
              @click="downloadDiagnostics"
            >
              <Spinner v-if="downloadingDiagnostics" class="size-4" />
              <Stethoscope v-else class="size-4" />
              {{ $t("settings.download_diagnostics") }}
            </Button>
          </div>
        </div>
        <p
          class="text-muted-foreground text-xs sm:text-end"
          data-testid="diagnostics-privacy"
        >
          {{ $t("settings.diagnostics_downloads_privacy") }}
        </p>
      </CardHeader>

      <CardContent class="p-0">
        <div
          v-if="loading"
          class="flex flex-col items-center justify-center gap-4 p-8"
        >
          <Spinner class="size-8" />
          <p class="text-sm text-muted-foreground">{{ $t("loading") }}</p>
        </div>

        <div
          v-else-if="error"
          class="flex flex-col items-center justify-center gap-4 p-8"
        >
          <AlertCircle class="size-12 text-destructive" />
          <p class="text-sm text-destructive">{{ error }}</p>
        </div>

        <template v-else>
          <div v-if="isTruncated" class="px-4 pt-4">
            <div
              class="rounded-md bg-muted/50 px-4 py-3 text-sm text-muted-foreground"
            >
              {{ $t("settings.log_truncated", [maxLines]) }}
            </div>
          </div>
          <div ref="logContainer" class="log-container">
            <pre class="log-content">{{ displayContent }}</pre>
          </div>
        </template>
      </CardContent>
    </Card>

    <SettingsPageForm page="diagnostics" embedded />
  </div>
</template>

<script setup lang="ts">
import { AlertCircle, Download, RefreshCw, Stethoscope } from "@lucide/vue";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";

import UnsupportedCpuBanner from "@/components/UnsupportedCpuBanner.vue";
import UnsupportedInstallBanner from "@/components/UnsupportedInstallBanner.vue";
import SettingsPageForm from "@/components/settings/SettingsPageForm.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { $t } from "@/plugins/i18n";
import { Switch } from "@/components/ui/switch";
import { api } from "@/plugins/api";
import { useDiagnosticsDownload } from "@/composables/useDiagnosticsDownload";
import { saveFile } from "@/helpers/save_file";

const logContent = ref("");
const loading = ref(true);
const refreshing = ref(false);
const error = ref("");
const autoRefresh = ref(true);
const { downloading: downloadingDiagnostics, downloadDiagnostics } =
  useDiagnosticsDownload();
const downloadingLog = ref(false);
const logContainer = ref<HTMLDivElement | null>(null);
const maxLines = 150;
let refreshInterval: ReturnType<typeof setInterval> | null = null;

// Set by the unmount hook, so the startup below can tell that the view it is
// setting things up for is already gone.
let unmounted = false;

const displayContent = computed(() => {
  const lines = logContent.value.split("\n");
  if (lines.length > maxLines) {
    return lines.slice(-maxLines).join("\n");
  }
  return logContent.value;
});

const isTruncated = computed(() => {
  const lines = logContent.value.split("\n");
  return lines.length > maxLines;
});

const scrollToBottom = () => {
  if (logContainer.value) {
    nextTick(() => {
      if (logContainer.value) {
        logContainer.value.scrollTop = logContainer.value.scrollHeight;
      }
    });
  }
};

const fetchLogs = async (isRefresh = false) => {
  try {
    if (!isRefresh) {
      loading.value = true;
    } else {
      refreshing.value = true;
    }
    error.value = "";
    const text = await api.sendCommand<string>("logging/get");
    const previousContent = logContent.value;
    logContent.value = text;

    if (!isRefresh || text !== previousContent) {
      setTimeout(() => scrollToBottom(), 100);
    }
  } catch (e: unknown) {
    error.value =
      e instanceof Error ? e.message : $t("settings.server_logs_load_failed");
    console.error("Error loading logs:", e);
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
};

const refreshLog = () => {
  fetchLogs(true);
};

// True while the user has a non-collapsed text selection inside the log
// container (e.g. mid-drag or an unfinished copy).
const hasActiveLogSelection = () => {
  const container = logContainer.value;
  if (!container) return false;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return false;
  }
  return container.contains(selection.getRangeAt(0).commonAncestorContainer);
};

// Auto-refresh replaces the <pre> text node and scrolls to the bottom, which
// destroys any in-progress selection. Skip the tick while a selection is
// active; the next tick after the user is done picks up the new content.
const autoRefreshTick = () => {
  if (hasActiveLogSelection()) return;
  fetchLogs(true);
};

// the file is made to be shared, so it comes without the personal details that
// the log on the page does hold
const downloadLog = async () => {
  downloadingLog.value = true;
  try {
    const text = await api.sendCommand<string>("diagnostics/get_log");
    saveFile(new Blob([text], { type: "text/plain" }), "music-assistant.log");
  } catch {
    // a failed command is already reported by the api layer
  } finally {
    downloadingLog.value = false;
  }
};

watch(autoRefresh, (enabled) => {
  if (enabled) {
    refreshInterval = setInterval(autoRefreshTick, 5000);
  } else {
    if (refreshInterval) {
      clearInterval(refreshInterval);
      refreshInterval = null;
    }
  }
});

onMounted(async () => {
  await fetchLogs(false);
  // The first fetch can outlast the view, and the unmount hook only reaches
  // what was already set up by the time it ran.
  if (unmounted) return;

  // The auto-refresh watcher arms this interval too, and only the handle held
  // here is the one the unmount hook clears.
  if (autoRefresh.value && !refreshInterval) {
    refreshInterval = setInterval(autoRefreshTick, 5000);
  }
});

onUnmounted(() => {
  unmounted = true;
  if (refreshInterval) {
    clearInterval(refreshInterval);
  }
});
</script>

<style scoped>
.log-container {
  max-height: 600px;
  overflow: auto;
  margin-top: 16px;
}

.log-content {
  margin: 0;
  padding: 16px;
  font-family: "Courier New", Courier, monospace;
  font-size: 0.875rem;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
  /* Opt back in to text selection: global.css disables user-select
     app-wide, but log output must be copyable. */
  -webkit-user-select: text;
  user-select: text;
  cursor: text;
}
</style>
