<template>
  <Card class="items-center gap-4 py-6 text-center">
    <CardContent class="flex flex-col items-center gap-3 px-6">
      <p v-if="caption" class="text-muted-foreground text-sm font-medium">
        {{ caption }}
      </p>
      <div class="rounded-xl bg-white p-3">
        <canvas
          ref="qrCanvas"
          role="img"
          :aria-label="$t('providers.music_quiz.invite_players')"
        ></canvas>
      </div>
      <p
        v-if="qrError"
        class="text-muted-foreground max-w-56 text-sm"
        role="alert"
      >
        {{ $t("providers.music_quiz.qr_unavailable") }}
      </p>
      <InvitationShareActions
        v-if="!hideShareActions"
        :join-link="joinLink"
        :title="$t('providers.music_quiz.share_title')"
        :description="$t('providers.music_quiz.share_description')"
        :copy-label="$t('providers.music_quiz.copy_link')"
        :copied-label="$t('providers.music_quiz.copied')"
        :copy-failed-message="$t('providers.music_quiz.copy_join_link_failed')"
        :more-options-label="$t('providers.music_quiz.more_share_options')"
        :share-label="$t('providers.music_quiz.share_invitation')"
        :share-failed-message="$t('providers.music_quiz.share_failed')"
      />
    </CardContent>
  </Card>
</template>

<script setup lang="ts">
import InvitationShareActions from "@/components/InvitationShareActions.vue";
import { Card, CardContent } from "@/components/ui/card";
import { useMusicQuizJoinQr } from "@/composables/music-quiz/useMusicQuizJoinQr";
import { $t } from "@/plugins/i18n";

const props = withDefaults(
  defineProps<{
    joinLink: string;
    size?: number;
    caption?: string;
    // a cast TV or kiosk has no way to copy or share the link
    hideShareActions?: boolean;
  }>(),
  { size: 220, caption: undefined, hideShareActions: false },
);

const { qrCanvas, qrError } = useMusicQuizJoinQr(
  () => props.joinLink,
  () => props.size,
);
</script>
