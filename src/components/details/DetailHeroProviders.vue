<template>
  <!-- a phone header keeps to the item and how to play it -->
  <div
    v-if="providers.length && !isPhone"
    class="detail-hero-providers flex flex-wrap items-center justify-end gap-x-4 gap-y-2.5"
  >
    <!-- bare icons; each icon's tooltip names its service -->
    <!-- a service with a page for the item opens it in a new tab -->
    <component
      :is="provider.url ? 'a' : 'span'"
      v-for="provider in providers"
      :key="provider.domain"
      class="detail-hero-providers__service inline-flex items-center"
      :class="{ [LINK_CLASS]: provider.url }"
      :href="provider.url"
      :target="provider.url ? '_blank' : undefined"
      :rel="provider.url ? 'noopener noreferrer' : undefined"
      :aria-label="provider.url ? provider.name : undefined"
    >
      <ProviderIcon :domain="provider.domain" :size="ICON_SIZE" />
    </component>
  </div>
</template>

<script setup lang="ts">
import ProviderIcon from "@/components/ProviderIcon.vue";
import { mappedServices } from "@/plugins/api/helpers";
import type { MediaItem } from "@/plugins/api/interfaces";
import { isPhoneSizedScreen } from "@/plugins/breakpoint";
import { computed } from "vue";

export interface Props {
  item: MediaItem;
}
const props = defineProps<Props>();

const ICON_SIZE = 20;
const LINK_CLASS =
  "hover:opacity-80 focus-visible:rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--v-theme-primary))]";

// one entry per music service, however many accounts of it hold the item
const providers = computed(() => mappedServices(props.item));

const isPhone = computed(() => isPhoneSizedScreen());
</script>
