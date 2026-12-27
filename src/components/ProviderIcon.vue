<template>
  <div
    class="provider-icon-wrapper"
    :style="`width: var(--provider-icon-size, ${size}px);`"
  >
    <!-- the library is not a real provider, so render its membership badge directly -->
    <div
      v-if="domain === 'library'"
      class="d-flex align-center justify-center"
      :style="`width: var(--provider-icon-size, ${size}px);height: var(--provider-icon-size, ${size}px);`"
      :title="hideTitle ? undefined : $t('in_library')"
    >
      <LibraryBig class="provider-img" :size="size" />
    </div>
    <!-- provider image (svg or png) served as data uri; blank when no variant exists -->
    <div
      v-else-if="iconDataUri"
      class="d-flex align-center justify-center align-content-center justify-content-center"
      :style="`width: var(--provider-icon-size, ${size}px);height: var(--provider-icon-size, ${size}px);${applyInvert ? 'filter: invert(1);' : ''}`"
      :title="hideTitle ? undefined : providerName"
    >
      <img class="provider-img" :src="iconDataUri" :alt="providerName" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { LibraryBig } from "@lucide/vue";
import { useProviderIcon } from "@/composables/useProviderIcon";

export interface Props {
  domain: string;
  size: number;
  monochrome?: boolean;
  // set when the parent shows its own tooltip, so the browser's title does not double it
  hideTitle?: boolean;
}
const props = defineProps<Props>();

const { iconDataUri, applyInvert, providerName } = useProviderIcon(
  () => props.domain,
  { monochrome: () => props.monochrome },
);
</script>

<style>
.provider-img {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
