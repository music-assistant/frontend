<script setup lang="ts">
import SignInMethodIcon from "@/components/login/SignInMethodIcon.vue";
import { Button } from "@/components/ui/button";
import { HOME_ASSISTANT_PROVIDER_ID } from "@/composables/useExternalSignIn";
import { PASSKEY_LOGIN_METHOD } from "@/helpers/sign_in_methods";
import type { SignInMethod } from "@/plugins/api/interfaces";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

// Sized like the large buttons of the login form. Vuetify's .border
// sets a border colour too, so ours needs the stronger selector.
// w-0 with min-w-full fills the card without letting a long name widen it.
const BUTTON_CLASSES =
  "h-13 w-0 min-w-full rounded-lg border bg-transparent px-5 text-lg tracking-[0.0892857143em] text-inherit data-slot:border-border has-[>svg]:px-5 max-[500px]:text-[0.9375rem] hover:bg-primary/5 hover:text-inherit data-slot:hover:border-primary dark:hover:bg-primary/8 [&>.animate-spin]:size-6";

interface Props {
  method: SignInMethod;
  /** Shows a spinner in place of the icon while this method signs in. */
  loading?: boolean;
  disabled?: boolean;
}

const props = defineProps<Props>();

const { t } = useI18n();

const label = computed(() => {
  switch (props.method.provider_id) {
    case HOME_ASSISTANT_PROVIDER_ID:
      return t("login.sign_in_with_ha", "Sign in with Home Assistant");
    case PASSKEY_LOGIN_METHOD:
      return t("login.sign_in_with_passkey", "Sign in with a passkey");
    default:
      return t(
        "login.sign_in_with",
        { name: props.method.name },
        "Sign in with {name}",
      );
  }
});
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    :class="BUTTON_CLASSES"
    :loading="loading"
    :disabled="disabled"
  >
    <SignInMethodIcon
      v-if="!loading"
      :provider-id="method.provider_id"
      class="size-6"
    />
    <span class="truncate">{{ label }}</span>
  </Button>
</template>
