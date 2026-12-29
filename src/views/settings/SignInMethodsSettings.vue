<template>
  <ProviderListSettings :type="ProviderType.AUTH">
    <SignInPolicyCard
      :policy="policy"
      :loading="loading"
      :saving="saving"
      :browser-methods="browserMethods"
      @save="savePolicy"
    />
    <template #leading>
      <AccountSignInRow
        :policy="policy"
        :loading="loading || loadingPasskeyAddresses"
        :saving="saving"
        :passkey-addresses="passkeyAddresses"
        @save="savePolicy"
      />
    </template>
  </ProviderListSettings>
</template>

<script setup lang="ts">
import AccountSignInRow from "@/components/settings/sign-in/AccountSignInRow.vue";
import SignInPolicyCard from "@/components/settings/sign-in/SignInPolicyCard.vue";
import { useSignInPolicy } from "@/composables/settings/useSignInPolicy";
import { api } from "@/plugins/api";
import { ProviderType } from "@/plugins/api/interfaces";
import { onMounted, ref } from "vue";
import ProviderListSettings from "./ProviderListSettings.vue";

/**
 * How people sign in to the server: what the login page does, the built-in
 * account and the providers of the other sign-in methods.
 */
const { policy, loading, saving, browserMethods, savePolicy } =
  useSignInPolicy();

// null until they are loaded, and when that failed
const passkeyAddresses = ref<string[] | null>(null);
const loadingPasskeyAddresses = ref(true);

onMounted(async () => {
  try {
    passkeyAddresses.value = await api.getPasskeyAddresses();
  } catch {
    // the api already reports the failure
  } finally {
    loadingPasskeyAddresses.value = false;
  }
});
</script>
