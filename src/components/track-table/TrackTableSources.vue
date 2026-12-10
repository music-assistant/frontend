<template>
  <div class="flex items-center gap-1.5">
    <!-- each icon names its service in its title -->
    <ProviderIcon
      v-for="service in shown"
      :key="service.domain"
      :domain="service.domain"
      :size="ICON_SIZE"
      class="shrink-0"
    />
    <span
      v-if="hidden.length"
      class="text-xs tabular-nums text-muted-foreground"
      :title="hiddenNames"
    >
      <span aria-hidden="true">+{{ hidden.length }}</span>
      <span class="sr-only">{{ hiddenNames }}</span>
    </span>
  </div>
</template>

<script setup lang="ts">
import ProviderIcon from "@/components/ProviderIcon.vue";
import { mappedServices } from "@/plugins/api/helpers";
import type { ProviderMapping } from "@/plugins/api/interfaces";
import { computed } from "vue";

export interface Props {
  mappings: ProviderMapping[];
}

const props = defineProps<Props>();

const ICON_SIZE = 18;
// as many icons as the column fits; with more services the last one makes way
// for a count of the rest
const MAX_ICONS = 3;

// one icon per music service the track can play from
const services = computed(() =>
  mappedServices({
    provider_mappings: props.mappings.filter((mapping) => mapping.available),
  }),
);

const shown = computed(() =>
  services.value.length > MAX_ICONS
    ? services.value.slice(0, MAX_ICONS - 1)
    : services.value,
);

const hidden = computed(() => services.value.slice(shown.value.length));

const hiddenNames = computed(() =>
  hidden.value.map((service) => service.name).join(", "),
);
</script>
