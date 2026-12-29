<template>
  <a
    v-if="url"
    :href="url"
    target="_blank"
    rel="noopener noreferrer"
    class="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs no-underline hover:underline"
    data-testid="setup-flow-documentation"
  >
    <ExternalLink class="size-3.5" aria-hidden="true" />
    {{ $t("settings.documentation") }}
  </a>
</template>

<script setup lang="ts">
import { getProviderDocumentationUrl } from "@/helpers/provider_config";
import { api } from "@/plugins/api";
import { $t } from "@/plugins/i18n";
import { ExternalLink } from "@lucide/vue";
import { computed } from "vue";

/** A link to the documentation of the provider a setup flow is about, if it has any. */
const props = defineProps<{ domain: string }>();

const url = computed(() =>
  getProviderDocumentationUrl(api.getProviderManifest(props.domain)),
);
</script>
