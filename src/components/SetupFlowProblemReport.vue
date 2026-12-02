<template>
  <div class="flex flex-wrap items-center justify-center gap-2">
    <Button
      v-if="canDownloadDiagnostics"
      variant="outline"
      :loading="downloading"
      data-testid="problem-report-diagnostics"
      @click="downloadDiagnostics"
    >
      <Stethoscope v-if="!downloading" class="size-4" />
      {{ $t("settings.download_diagnostics") }}
    </Button>
    <Button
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
import { Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { ExternalLink, Stethoscope } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  // the domain of the provider the problem is about, empty for none
  domain: string;
  // the problem in one line of English, empty when the user did not pick one
  summary: string;
  // the details of what the problem is about, in English
  details: string;
  // the problem in the user's own words, empty when they wrote none
  description: string;
  // what an AI engine made of the problem, empty without one
  aiAnalysis: string;
}>();

const { downloading, downloadDiagnostics } = useDiagnosticsDownload();

// the diagnostics hold the logs of the whole server
const canDownloadDiagnostics = authManager.hasScope(Scope.SYSTEM_MANAGE);

// a report goes where the provider takes them, or to the support repository
const reportUrl = computed(() =>
  getProviderHelpUrl(
    props.domain ? api.getProviderManifest(props.domain) : undefined,
    undefined,
    {
      summary: props.summary,
      version: api.serverInfo.value?.server_version ?? "",
      details: props.details,
      description: props.description,
      aiAnalysis: props.aiAnalysis,
    },
  ),
);
</script>
