<template>
  <div ref="root" tabindex="-1" class="scroll-mt-4 outline-none">
    <CardHeader class="border-b p-6 max-sm:p-4">
      <RcScreenHeader
        :title="$t(TITLES[screen])"
        :subtitle="playerName"
        :back="screen !== 'listen'"
        @back="back"
      />
    </CardHeader>

    <CardContent class="grid gap-6 p-6 max-sm:p-4">
      <slot />

      <template v-if="screen === 'listen'">
        <Alert v-if="result.quick" variant="info">
          <Info />
          <AlertDescription>
            {{
              $t("room_correction.result.quick", {
                count: session.spots_recommended,
              })
            }}
          </AlertDescription>
        </Alert>
        <RcListen
          :player-id="session.player_id"
          :player-name="playerName"
          :correction-on="correctionOn"
          :switching="switching"
          :designing="designing"
          :playing="playing"
          :quieter-db="result.quieter_db[variant] ?? null"
          @set-correction="setCorrection"
          @save="emit('save')"
          @adjust="open('adjust')"
          @discard="confirmDiscard"
          @choose-music="emit('chooseMusic')"
        />
      </template>

      <template v-else-if="screen === 'adjust'">
        <div class="rounded-lg border px-4 py-3">
          <RcCorrectionSwitch
            compact
            :correction-on="correctionOn"
            :switching="switching"
            :designing="designing"
            :playing="playing"
            @set="setCorrection"
          />
        </div>
        <div class="rounded-lg border p-4">
          <RcSoundSetting
            :sound="sound"
            :offer-reference="result.follows_speaker"
            @change="changeSound"
          />
        </div>
        <Button size="lg" :disabled="designing" @click="emit('save')">
          <Check />
          {{ $t("room_correction.result.save") }}
        </Button>
      </template>
    </CardContent>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { Check, Info } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CardContent, CardHeader } from "@/components/ui/card";
import type {
  RoomCorrectionResult,
  RoomCorrectionSession,
  RoomCorrectionSound,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { useResultPreview } from "@/composables/room-correction/useResultPreview";
import {
  useResultScreen,
  type ResultScreen,
} from "@/composables/room-correction/useResultScreen";
import { api } from "@/plugins/api";
import { PlaybackState } from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import RcCorrectionSwitch from "./RcCorrectionSwitch.vue";
import RcListen from "./RcListen.vue";
import RcScreenHeader from "./RcScreenHeader.vue";
import RcSoundSetting from "./RcSoundSetting.vue";

const props = defineProps<{
  session: RoomCorrectionSession & { result: RoomCorrectionResult };
  playerName: string;
  // the server designs the result again for a changed sound
  designing: boolean;
  // resolves to false when the server refused the preview
  runPreview: (preview: RoomCorrectionVariant | null) => Promise<boolean>;
}>();
const emit = defineEmits<{
  design: [sound: Partial<RoomCorrectionSound>];
  save: [];
  discard: [];
  chooseMusic: [];
}>();

type Screen = Exclude<ResultScreen, "name">;
const TITLES: Record<Screen, string> = {
  listen: "room_correction.result.listen.title",
  adjust: "room_correction.adjust_sound",
};

const { screen: routed, open, back } = useResultScreen();
// the name step covers the screen it was opened from
const screen = ref<Screen>("listen");
watch(
  routed,
  (next) => {
    if (next !== "name") screen.value = next;
  },
  { immediate: true },
);
const { variant, correctionOn, pending, setCorrection } = useResultPreview(
  () => props.session,
  props.runPreview,
);
defineExpose({ variant });
const playing = computed(
  () =>
    api.players[props.session.player_id]?.playback_state ===
    PlaybackState.PLAYING,
);
const root = useTemplateRef("root");
// changes sent to the server, shown until it has designed them
const pendingSound = ref<Partial<RoomCorrectionSound>>({});

const result = computed(() => props.session.result);
// a pick is heard once the session shows it and tells that its switch is over
const switching = computed(
  () => pending.value || props.session.preview_switching,
);
const sound = computed(() => ({
  ...result.value.design.sound,
  ...pendingSound.value,
}));

watch(
  () => props.designing,
  (designing) => {
    if (!designing) pendingSound.value = {};
  },
);

watch(screen, async () => {
  const element = root.value;
  if (!element) return;
  if (element.getBoundingClientRect().top < 0) {
    element.scrollIntoView?.({ block: "start" });
  }
  // the link that opened the screen went with the one it was on
  await nextTick();
  if (document.activeElement === document.body) {
    element.focus({ preventScroll: true });
  }
});

function changeSound(changes: Partial<RoomCorrectionSound>) {
  pendingSound.value = { ...pendingSound.value, ...changes };
  emit("design", changes);
}

function confirmDiscard() {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.result.discard_title"),
    message: $t("room_correction.result.discard_text"),
    confirmLabel: $t("room_correction.result.discard"),
    onConfirm: () => emit("discard"),
  });
}
</script>
