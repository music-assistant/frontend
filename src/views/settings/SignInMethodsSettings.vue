<template>
  <ProviderListSettings :type="ProviderType.AUTH">
    <SignInPolicyCard />
  </ProviderListSettings>
</template>

<script setup lang="ts">
import SignInPolicyCard from "@/components/settings/sign-in/SignInPolicyCard.vue";
import { ProviderType } from "@/plugins/api/interfaces";
import ProviderListSettings from "./ProviderListSettings.vue";

/**
 * How people sign in to the server: the sign-in policy, and the providers of
 * the sign-in methods besides a username and password.
 */
</script>
