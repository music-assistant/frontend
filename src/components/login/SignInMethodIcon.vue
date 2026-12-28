<script setup lang="ts">
import homeAssistantLogo from "@/assets/home-assistant-logo.svg";
import { HOME_ASSISTANT_PROVIDER_ID } from "@/composables/useExternalSignIn";
import { PASSKEY_LOGIN_METHOD } from "@/helpers/sign_in_methods";
import { Fingerprint, KeyRound } from "@lucide/vue";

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
  <Fingerprint
    v-else-if="providerId === PASSKEY_LOGIN_METHOD"
    aria-hidden="true"
  />
  <KeyRound v-else aria-hidden="true" />
</template>
