<template>
  <Switch
    :model-value="checked"
    :disabled="busy || !entry"
    :aria-label="label"
    data-testid="home-assistant-sign-in-switch"
    @update:model-value="save"
  />
</template>

<script setup lang="ts">
import { Switch } from "@/components/ui/switch";
import { useConfigValue } from "@/composables/useConfigValue";
import { CREATE_USERS_KEY, HASS_AUTH_DOMAIN } from "@/helpers/home_assistant";
import { api } from "@/plugins/api";
import { computed, watch } from "vue";

/**
 * The switch that gives Home Assistant users without an account one when they
 * first sign in with Home Assistant, saving a change right away.
 */
defineProps<{
  // names the switch for assistive technology
  label: string;
}>();

// a built-in provider with a single instance, which has its domain as id
const { entry, busy, save, reload } = useConfigValue(
  {
    kind: "provider",
    domain: HASS_AUTH_DOMAIN,
    instanceId: HASS_AUTH_DOMAIN,
  },
  CREATE_USERS_KEY,
);

// the sign-in method loads after the connection with Home Assistant, and only
// offers its options once it did
watch(
  () => HASS_AUTH_DOMAIN in api.providers,
  (running) => {
    if (running) void reload();
  },
);

const checked = computed(
  () => (entry.value?.value ?? entry.value?.default_value) === true,
);
</script>
