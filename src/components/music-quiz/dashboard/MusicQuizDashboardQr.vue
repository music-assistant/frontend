<template>
  <!-- Sized by the parent's class; the canvas scales to fill the white tile -->
  <div class="grid place-items-center bg-white text-black">
    <p
      v-if="qrError"
      class="p-[0.4em] text-center text-[0.6em] leading-tight font-semibold"
      role="alert"
    >
      {{ $t("providers.music_quiz.qr_unavailable") }}
    </p>
    <canvas
      v-show="!qrError"
      ref="qrCanvas"
      class="size-full"
      role="img"
      :aria-label="$t('providers.music_quiz.invite_players')"
    ></canvas>
  </div>
</template>

<script setup lang="ts">
import { useMusicQuizJoinQr } from "@/composables/music-quiz/useMusicQuizJoinQr";
import { $t } from "@/plugins/i18n";

// Drawn once at this size and scaled down by CSS, so the tile can be any size.
const QR_RENDER_SIZE = 480;

const props = defineProps<{ joinLink: string }>();

const { qrCanvas, qrError } = useMusicQuizJoinQr(
  () => props.joinLink,
  QR_RENDER_SIZE,
);
</script>
