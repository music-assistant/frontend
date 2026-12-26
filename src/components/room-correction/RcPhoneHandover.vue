<template>
  <Button v-if="onThisPhone" as="a" class="no-underline" :href="deepLink">
    <Smartphone />
    {{ $t("room_correction.handover.open_link") }}
  </Button>
  <canvas
    v-else
    ref="canvas"
    class="rounded-md"
    role="img"
    :aria-label="
      sessionId
        ? $t('room_correction.mic.qr_label')
        : $t('room_correction.handover.qr_label')
    "
  ></canvas>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { Smartphone } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { renderQrCode } from "@/helpers/qr";

// The link opens a running session, or without one the player to measure.
const props = defineProps<{
  sessionId?: string;
  playerId?: string;
  onThisPhone?: boolean;
}>();

const QR_SIZE = 160;

const canvas = ref<HTMLCanvasElement | null>(null);

const deepLink = computed(() => {
  const query = new URLSearchParams(
    props.sessionId
      ? { session_id: props.sessionId }
      : { player_id: props.playerId ?? "" },
  );
  return `musicassistant://app/room-correction?${query}`;
});

async function drawQr() {
  if (canvas.value) await renderQrCode(canvas.value, deepLink.value, QR_SIZE);
}

watch(deepLink, drawQr);
onMounted(drawQr);
</script>
