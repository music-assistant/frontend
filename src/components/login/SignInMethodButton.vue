<script setup lang="ts">
import homeAssistantLogo from "@/assets/home-assistant-logo.svg";
import { Button } from "@/components/ui/button";
import { HOME_ASSISTANT_PROVIDER_ID } from "@/composables/useExternalSignIn";
import type { AuthProvider } from "@/plugins/api/interfaces";
import { KeyRound } from "@lucide/vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

// Sized like the x-large Vuetify buttons of the login form. Vuetify's .border
// sets a border colour too, so ours needs the stronger selector.
// w-0 with min-w-full fills the card without letting a long name widen it.
const BUTTON_CLASSES =
  "h-13 w-0 min-w-full rounded-lg border bg-transparent px-5 text-lg tracking-[0.0892857143em] text-inherit data-slot:border-border has-[>svg]:px-5 max-[500px]:text-[0.9375rem] hover:bg-primary/5 hover:text-inherit data-slot:hover:border-primary dark:hover:bg-primary/8 [&>.animate-spin]:size-6";

interface Props {
  method: AuthProvider;
  /** Shows a spinner in place of the icon while this method signs in. */
  loading?: boolean;
  disabled?: boolean;
}

const props = defineProps<Props>();

const { t } = useI18n();

const isHomeAssistant = computed(
  () => props.method.provider_id === HOME_ASSISTANT_PROVIDER_ID,
);

const label = computed(() => {
  if (isHomeAssistant.value) {
    return t("login.sign_in_with_ha", "Sign in with Home Assistant");
  }
  if (props.method.name) {
    return t(
      "login.sign_in_with",
      { name: props.method.name },
      "Sign in with {name}",
    );
  }
  return t("login.sign_in_another_way", "Sign in another way");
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
    <template v-if="!loading">
      <img
        v-if="isHomeAssistant"
        :src="homeAssistantLogo"
        alt=""
        class="size-6 shrink-0"
      />
      <KeyRound v-else class="size-6" aria-hidden="true" />
    </template>
    <span class="truncate">{{ label }}</span>
  </Button>
</template>
