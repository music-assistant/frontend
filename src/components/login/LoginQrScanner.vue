<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <!-- only its own button closes the scanner, not a tap beside it or Escape -->
    <DialogContent
      class="max-h-[calc(100dvh-2rem)] max-w-[min(400px,calc(100%-3rem))] overflow-y-auto rounded-[24px] bg-card sm:max-w-[400px]"
      @escape-key-down.prevent
      @pointer-down-outside.prevent
      @interact-outside.prevent
    >
      <DialogHeader class="text-left">
        <DialogTitle class="text-xl/8 font-medium">
          {{ $t("login.scan_qr_code", "Scan QR Code") }}
        </DialogTitle>
        <DialogDescription>{{ hint }}</DialogDescription>
      </DialogHeader>
      <div
        class="qr-scanner aspect-square overflow-hidden rounded-[12px] bg-black"
      >
        <QrcodeStream
          :paused="!open"
          @detect="emit('detect', $event)"
          @error="emit('error', $event)"
        />
      </div>
      <Alert v-if="error" variant="destructive">
        <CircleAlert />
        <AlertDescription>{{ error }}</AlertDescription>
      </Alert>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CircleAlert } from "@lucide/vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { QrcodeStream } from "vue-qrcode-reader";

const props = defineProps<{
  open: boolean;
  /** Whether a guest scans to rejoin a session. */
  forGuest: boolean;
  error: string | null;
}>();

const emit = defineEmits<{
  close: [];
  detect: [codes: { rawValue: string }[]];
  error: [error: Error];
}>();

const { t } = useI18n();

// A rejoining guest needs the host's join QR, not the server settings one.
const hint = computed(() =>
  props.forGuest
    ? t(
        "login.scan_qr_hint_guest",
        "Point your camera at the QR code the host is showing.",
      )
    : t(
        "login.scan_qr_hint",
        "Point your camera at the QR code shown in your Music Assistant server settings.",
      ),
);

function onOpenChange(value: boolean) {
  if (!value) emit("close");
}
</script>

<style scoped>
.qr-scanner :deep(video) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
