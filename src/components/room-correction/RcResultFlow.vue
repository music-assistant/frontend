<template>
  <div ref="root" tabindex="-1" class="outline-none">
    <template v-if="naming">
      <CardHeader class="border-b p-6 max-sm:p-4">
        <RcScreenHeader
          :title="$t('room_correction.adjust_sound')"
          :subtitle="playerName"
        />
      </CardHeader>
      <CardContent class="grid gap-6 p-6 max-sm:p-4">
        <RcSaveStep
          v-model:name="name"
          :player-name="playerName"
          :busy="busy || designing"
          @save="saveChoice"
        >
          <template #start>
            <Button type="button" variant="outline" @click="back">
              {{ $t("back") }}
            </Button>
          </template>
        </RcSaveStep>
      </CardContent>
    </template>
    <!-- stays mounted under the name step to keep what the user set -->
    <RcResultStep
      v-show="!naming"
      ref="resultStep"
      :inert="saving"
      :aria-busy="saving"
      :saving="saving"
      :session="session"
      :player-name="playerName"
      :designing="designing"
      :run-preview="preview"
      :picked-variant="pickedVariant"
      @design="design"
      @save="pickChoice"
      @discard="emit('discard')"
      @choose-music="(variant) => emit('chooseMusic', variant)"
    >
      <slot />
    </RcResultStep>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { Button } from "@/components/ui/button";
import { CardContent, CardHeader } from "@/components/ui/card";
import type {
  RoomCorrectionResult,
  RoomCorrectionSession,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { useResultDesign } from "@/composables/room-correction/useResultDesign";
import { useResultScreen } from "@/composables/room-correction/useResultScreen";
import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import RcResultStep from "./RcResultStep.vue";
import RcSaveStep from "./RcSaveStep.vue";
import RcScreenHeader from "./RcScreenHeader.vue";

const props = defineProps<{
  session: RoomCorrectionSession & { result: RoomCorrectionResult };
  playerName: string;
  // the version picked before the comparison was collapsed into the bar
  pickedVariant?: RoomCorrectionVariant | null;
  run: SessionRun;
  save: (variant: RoomCorrectionVariant, name: string | null) => Promise<void>;
  busy: boolean;
}>();
const emit = defineEmits<{
  discard: [];
  chooseMusic: [variant: RoomCorrectionVariant];
}>();

const { designing, preview, design } = useResultDesign(
  () => props.session,
  props.run,
);
const { screen, open, back } = useResultScreen();
const naming = computed(() => screen.value === "name");
const name = ref("");
// a save ends the comparison, so it takes no taps until the save is done
const saving = ref(false);
const resultStep = useTemplateRef("resultStep");

async function pickChoice() {
  // an adjusted profile keeps its name
  if (props.session.profile_id) {
    await saveChoice(null);
    return;
  }
  open("name");
}

// another device can switch the version while the name is typed
async function saveChoice(chosenName: string | null) {
  const variant = resultStep.value?.variant;
  if (!variant) return;
  const pressed = document.activeElement;
  saving.value = true;
  try {
    await props.save(variant, chosenName);
  } finally {
    saving.value = false;
  }
  await nextTick();
  // saving takes the focus from the button, so the keyboard continues there after a failed save
  if (document.activeElement !== document.body) return;
  if (pressed instanceof HTMLElement) pressed.focus({ preventScroll: true });
  if (document.activeElement === document.body) {
    root.value?.focus({ preventScroll: true });
  }
}

// the button that switched is gone or hidden now, so the keyboard continues at the step it opened
const root = useTemplateRef("root");
watch(naming, async () => {
  await nextTick();
  root.value?.focus({ preventScroll: true });
});

defineExpose({
  hasChanges: computed(() => !!resultStep.value?.hasChanges),
  saving,
  confirmDrop: (drop: () => void | Promise<void>) =>
    resultStep.value?.confirmDrop(drop),
});
</script>
