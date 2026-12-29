<template>
  <LoginStatus :title="title">
    <template #icon>
      <TimerOff class="size-16 text-warning" aria-hidden="true" />
    </template>
    <p class="text-sm text-muted-foreground">{{ message }}</p>
  </LoginStatus>
  <Button
    v-if="kind !== 'dashboard'"
    type="button"
    class="w-full rounded-lg tracking-[0.0892857143em] uppercase"
    @click="emit('scanQr')"
  >
    <ScanQrCode />
    {{ $t("login.scan_qr_code", "Scan QR Code") }}
  </Button>
  <Button
    type="button"
    variant="ghost"
    class="mt-2 w-full tracking-[0.0892857143em] uppercase"
    @click="emit('dismiss')"
  >
    {{ $t("login.continue_to_app", "Continue to Music Assistant") }}
  </Button>
</template>

<script setup lang="ts">
import LoginStatus from "@/components/login/LoginStatus.vue";
import { Button } from "@/components/ui/button";
import type { GuestSessionKind } from "@/helpers/guest_session";
import { ScanQrCode, TimerOff } from "@lucide/vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
  /** What the guest had joined. */
  kind: GuestSessionKind | null;
}>();

const emit = defineEmits<{ scanQr: []; dismiss: [] }>();

const { t } = useI18n();

const title = computed(() => {
  if (props.kind === "music_quiz") {
    return t("login.guest_ended_quiz_title", "Your quiz session has ended");
  }
  if (props.kind === "dashboard") {
    return t(
      "login.guest_ended_dashboard_title",
      "This dashboard session has ended",
    );
  }
  return t("login.guest_ended_party_title", "Your party session has ended");
});

const message = computed(() => {
  if (props.kind === "music_quiz") {
    return t(
      "login.guest_ended_quiz_message",
      "Ask the host to share the quiz link or QR code again to rejoin.",
    );
  }
  if (props.kind === "dashboard") {
    return t(
      "login.guest_ended_dashboard_message",
      "Cast the dashboard again from Music Assistant to continue.",
    );
  }
  return t(
    "login.guest_ended_party_message",
    "Ask the host to share the party link or QR code again to rejoin.",
  );
});
</script>
