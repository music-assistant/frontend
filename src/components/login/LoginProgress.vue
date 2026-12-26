<template>
  <LoginStatus :title="title">
    <template #icon>
      <Spinner
        class="size-16 stroke-[1.5]"
        :class="step === 'reconnecting' ? 'text-warning' : 'text-primary'"
      />
    </template>
    <p v-if="message" class="text-sm text-muted-foreground">{{ message }}</p>
  </LoginStatus>
  <Button
    v-if="cancelLabel"
    type="button"
    variant="ghost"
    class="w-full tracking-[0.0892857143em] uppercase"
    @click="emit('cancel')"
  >
    {{ cancelLabel }}
  </Button>
</template>

<script setup lang="ts">
import LoginStatus from "@/components/login/LoginStatus.vue";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Step } from "@/composables/login/useConnectState";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
  step: Extract<
    Step,
    "auto-connect" | "connecting" | "auto-launch" | "reconnecting"
  >;
  /** What the page is doing right now; a reconnect has a text of its own. */
  statusMessage: string;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();

const title = computed(() => {
  if (props.step === "connecting") {
    return t("login.connecting", "Connecting...");
  }
  if (props.step === "reconnecting") {
    return t("login.reconnecting", "Reconnecting");
  }
  // where the browser is going is all there is to say
  if (props.step === "auto-launch") return props.statusMessage;
  return undefined;
});

const message = computed(() => {
  if (props.step === "reconnecting") {
    return t(
      "login.reconnecting_message",
      "Attempting to reconnect to the server...",
    );
  }
  return props.step === "auto-launch" ? undefined : props.statusMessage;
});

const cancelLabel = computed(() => {
  if (props.step === "connecting") return t("login.cancel", "Cancel");
  if (props.step === "auto-launch") {
    return t("login.use_another_way", "Use another way to sign in");
  }
  return undefined;
});
</script>
