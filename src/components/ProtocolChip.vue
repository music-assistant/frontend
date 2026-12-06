<template>
  <Badge
    v-bind="linkAttrs"
    variant="secondary"
    class="protocol-chip h-5 bg-muted px-1.5 text-[11px] leading-none no-underline [a&]:hover:bg-muted"
    :class="{ 'opacity-40': !protocol.available }"
  >
    <ProviderIcon
      :domain="protocol.protocol_domain"
      :size="14"
      class="protocol-chip__icon [&:empty]:w-0"
    />
    {{ label }}
    <!-- a phone has no room for it -->
    <ExternalLink
      v-if="documentationUrl"
      class="max-sm:hidden"
      aria-hidden="true"
    />
  </Badge>
</template>

<script setup lang="ts">
import { computed } from "vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import { Badge } from "@/components/ui/badge";
import { getExternalLinkUrl } from "@/helpers/utils";
import { api } from "@/plugins/api";
import type { OutputProtocol } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { ExternalLink } from "@lucide/vue";

export interface Props {
  protocol: OutputProtocol;
  // turn the chip into a link to the protocol provider's documentation, if it has any
  linkToDocs?: boolean;
}
const props = defineProps<Props>();

const manifest = computed(() =>
  api.getProviderManifest(props.protocol.protocol_domain),
);

const documentationUrl = computed(() =>
  props.linkToDocs
    ? getExternalLinkUrl(manifest.value?.documentation)
    : undefined,
);

const label = computed(
  () => manifest.value?.name || props.protocol.protocol_domain,
);

// only chips that have somewhere to go become an anchor; the rest stay a plain
// span, so the call sites that just label a protocol are not focusable links
const linkAttrs = computed(() => {
  const url = documentationUrl.value;
  if (!url) return { as: "span" };

  // the chip only reads as the provider name, so spell out where the link goes
  const description = $t("tooltip.open_documentation", {
    provider: label.value,
  });
  return {
    as: "a",
    href: url,
    target: "_blank",
    rel: "noopener noreferrer",
    "aria-label": description,
  };
});
</script>

<style scoped>
/* the badge fills with --muted rather than the variant's identical --secondary:
   vuetify's runtime theme stylesheet also defines .bg-secondary and, being
   injected after the bundle, wins the !important tie and turns the chip teal */

/* a plain rule, so the !important dimming of an unavailable chip still wins */
.protocol-chip[href]:hover {
  opacity: 0.85;
}

.protocol-chip__icon {
  flex-shrink: 0;
}
</style>
