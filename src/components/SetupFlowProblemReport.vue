<template>
  <div class="flex flex-wrap items-center justify-center gap-2">
    <Button
      variant="outline"
      :loading="downloading"
      data-testid="problem-report-diagnostics"
      @click="downloadDiagnostics"
    >
      <Stethoscope v-if="!downloading" class="size-4" />
      {{ $t("settings.download_diagnostics") }}
    </Button>
    <Button
      v-if="reportUrl"
      as="a"
      class="no-underline"
      :href="reportUrl"
      target="_blank"
      rel="noopener noreferrer"
      data-testid="problem-report-github"
    >
      <ExternalLink class="size-4" />
      {{ $t("settings.setup_flow.report_on_github") }}
    </Button>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { useDiagnosticsDownload } from "@/composables/useDiagnosticsDownload";
import { getProviderHelpUrl } from "@/helpers/provider_config";
import { api } from "@/plugins/api";
import { $t } from "@/plugins/i18n";
import { ExternalLink, Stethoscope } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  // the player the problem is on
  playerId: string;
  // the problem in one line of English, empty when the user did not pick one
  summary: string;
  // the details of the player, in English
  details: string;
}>();

const { downloading, downloadDiagnostics } = useDiagnosticsDownload();

// a report goes where the provider of the player takes them
const reportUrl = computed(() => {
  const provider = api.players[props.playerId]?.provider;
  const manifest = provider ? api.getProviderManifest(provider) : undefined;
  if (!manifest) return undefined;
  return getProviderHelpUrl(manifest, undefined, {
    summary: props.summary,
    version: api.serverInfo.value?.server_version ?? "",
    details: props.details,
  });
});
</script>
