<script setup lang="ts">
import homeAssistantLogo from "@/assets/home-assistant-logo.svg";
import { HOME_ASSISTANT_PROVIDER_ID } from "@/composables/useExternalSignIn";
import { KeyRound } from "@lucide/vue";

/** The icon of a sign-in method; the class it is given sets its size. */
defineProps<{
  /** The provider_id of the method. */
  providerId: string;
}>();
</script>

<template>
  <img
    v-if="providerId === HOME_ASSISTANT_PROVIDER_ID"
    :src="homeAssistantLogo"
    alt=""
    class="shrink-0"
  />
  <KeyRound v-else aria-hidden="true" />
</template>
