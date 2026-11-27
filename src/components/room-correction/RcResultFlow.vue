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
        <RcSaveStep :player-name="playerName" :busy="busy" @save="saveChoice">
          <template #start>
            <Button type="button" variant="outline" @click="naming = false">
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
      :session="session"
      :player-name="playerName"
      :designing="designing"
      :run-preview="preview"
      @design="design"
      @save="naming = true"
      @discard="emit('discard')"
    >
      <slot />
    </RcResultStep>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from "vue";
import { Button } from "@/components/ui/button";
import { CardContent, CardHeader } from "@/components/ui/card";
import type {
  RoomCorrectionResult,
  RoomCorrectionSession,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { useResultDesign } from "@/composables/room-correction/useResultDesign";
import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import RcResultStep from "./RcResultStep.vue";
import RcSaveStep from "./RcSaveStep.vue";
import RcScreenHeader from "./RcScreenHeader.vue";

const props = defineProps<{
  session: RoomCorrectionSession & { result: RoomCorrectionResult };
  playerName: string;
  run: SessionRun;
  save: (variant: RoomCorrectionVariant, name: string | null) => Promise<void>;
  busy: boolean;
}>();
const emit = defineEmits<{ discard: [] }>();

const { designing, preview, design } = useResultDesign(
  () => props.session,
  props.run,
);
const naming = ref(false);
const resultStep = useTemplateRef("resultStep");

// another device can switch the version while the name is typed
function saveChoice(name: string | null) {
  const variant = resultStep.value?.variant;
  if (variant) void props.save(variant, name);
}

// the button that switched is gone or hidden now, so the keyboard continues at the step it opened
const root = useTemplateRef("root");
watch(naming, async () => {
  await nextTick();
  root.value?.focus({ preventScroll: true });
});
</script>
