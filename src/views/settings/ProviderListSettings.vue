<template>
  <div class="flex flex-col gap-6 p-6 max-md:gap-5 max-md:px-3 max-md:py-4">
    <SettingsPageHeader :page="page" />
    <CommunityMovedTypeNotice :type="type" />
    <Alert
      v-if="type === ProviderType.AUTH"
      variant="info"
      data-testid="password-sign-in-note"
    >
      <Info aria-hidden="true" />
      <AlertDescription>
        {{ $t("settings.sign_in_methods.password_note") }}
      </AlertDescription>
    </Alert>
    <ProviderList :key="type" :type="type" />
  </div>
</template>

<script setup lang="ts">
import CommunityMovedTypeNotice from "@/components/settings/catalog/CommunityMovedTypeNotice.vue";
import ProviderList from "@/components/settings/providers/ProviderList.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { providerListName } from "@/helpers/settings_sections";
import { ProviderType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Info } from "@lucide/vue";
import { computed } from "vue";

/**
 * The page listing the providers of one type.
 */
const props = defineProps<{
  type: ProviderType;
}>();

// the key of the page in the settings menu, which lists every provider type
const page = computed(() => providerListName(props.type)!);
</script>
