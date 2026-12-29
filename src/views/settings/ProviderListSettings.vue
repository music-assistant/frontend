<template>
  <div class="flex flex-col gap-6 p-6 max-md:gap-5 max-md:px-3 max-md:py-4">
    <SettingsPageHeader :page="page" />
    <CommunityMovedTypeNotice :type="type" />
    <!-- what a page has to set besides its providers -->
    <slot />
    <ProviderList :key="type" :type="type">
      <template v-if="$slots.leading" #leading>
        <slot name="leading" />
      </template>
    </ProviderList>
  </div>
</template>

<script setup lang="ts">
import CommunityMovedTypeNotice from "@/components/settings/catalog/CommunityMovedTypeNotice.vue";
import ProviderList from "@/components/settings/providers/ProviderList.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { providerListName } from "@/helpers/settings_sections";
import type { ProviderType } from "@/plugins/api/interfaces";
import { computed } from "vue";

/**
 * The page listing the providers of one type.
 */
const props = defineProps<{
  type: ProviderType;
}>();

defineSlots<{
  default?(): unknown;
  // a row above the ones of the providers
  leading?(): unknown;
}>();

// the key of the page in the settings menu, which lists every provider type
const page = computed(() => providerListName(props.type)!);
</script>
