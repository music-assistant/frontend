<template>
  <template v-if="state.phase === 'answering'">
    <template v-if="canAnswerRound">
      <p class="text-center text-lg font-bold">
        {{
          placementLocked
            ? $t("providers.music_quiz.timeline_placement_locked")
            : $t("providers.music_quiz.timeline_choose_position")
        }}
      </p>

      <TimelineDragPlace
        ref="dragPlaceRef"
        v-model:position="dragPosition"
        :entries="currentRound.timeline"
        :locked="placementLocked"
        :disabled="busy"
        @moving="songMoving = $event"
      >
        <template #after-song>
          <div
            v-if="state.you.answer"
            ref="postPlacementRef"
            data-testid="timeline-post-placement"
            class="scroll-mt-36"
            tabindex="-1"
            aria-live="polite"
          >
            <Card
              v-if="!state.you.answer.finished && activeBonus"
              class="border-primary/30 bg-primary/5"
            >
              <CardContent class="flex flex-col gap-4">
                <div>
                  <h2 class="font-semibold">{{ activeBonusLabel }}</h2>
                  <p class="text-muted-foreground text-sm">
                    {{ $t("providers.music_quiz.timeline_bonus_optional") }}
                  </p>
                </div>

                <form
                  v-if="activeBonus.mode === 'free_text'"
                  class="flex flex-col gap-3"
                  @submit.prevent="submitTextBonus"
                >
                  <Label :for="`timeline-${activeBonus.bonus_type}-answer`">
                    {{ activeBonusLabel }}
                  </Label>
                  <Input
                    :id="`timeline-${activeBonus.bonus_type}-answer`"
                    v-model="bonusText"
                    :disabled="busy"
                    :maxlength="MAX_BONUS_TEXT_LENGTH"
                    autocomplete="off"
                  />
                  <Button type="submit" :disabled="busy || !bonusText.trim()">
                    <Send class="size-4" />
                    {{ $t("providers.music_quiz.timeline_submit_bonus") }}
                  </Button>
                </form>

                <div v-else class="grid gap-2 sm:grid-cols-2">
                  <Button
                    v-for="option in activeBonus.options"
                    :key="option.option_id"
                    type="button"
                    variant="outline"
                    class="h-auto min-h-14 justify-start whitespace-normal text-left"
                    :disabled="busy"
                    @click="submitChoiceBonus(option.option_id)"
                  >
                    {{ option.label }}
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  :disabled="busy"
                  @click="skipRemainingBonuses"
                >
                  <SkipForward class="size-4" />
                  {{
                    $t("providers.music_quiz.timeline_skip_remaining_bonuses")
                  }}
                </Button>
              </CardContent>
            </Card>

            <p
              v-else-if="state.you.answer.finished"
              class="text-muted-foreground text-center"
              role="status"
            >
              {{ $t("providers.music_quiz.answered") }}
            </p>
          </div>
        </template>
      </TimelineDragPlace>

      <!-- Right under the timeline; on a long timeline it sticks to the
           bottom of the screen. Sticky only works as a direct child of the
           stage's flex section. -->
      <div
        v-if="dragPosition !== null && !placementLocked"
        class="bg-background sticky bottom-[var(--device-inset-bottom,0px)] z-10 flex justify-center pt-2 pb-1"
      >
        <Button
          ref="lockInRef"
          class="w-full max-w-sm"
          size="lg"
          :disabled="busy"
          data-testid="timeline-lock-in"
          @click="lockIn"
        >
          <Lock class="size-4" />
          {{ $t("providers.music_quiz.timeline_lock_in") }}
        </Button>
      </div>
    </template>

    <p v-else class="text-muted-foreground text-center" role="status">
      {{ $t("providers.music_quiz.waiting_for_next") }}
    </p>

    <TimelineProgress :statuses="roundPlayerStatuses" />
  </template>

  <template v-else-if="state.phase === 'reveal'">
    <TimelineDisplay
      :entries="currentRound.timeline"
      :highlighted-entry-id="currentRound.revealed_entry?.entry_id"
    />

    <p
      v-if="!state.you.answer && !canAnswerRound"
      class="text-muted-foreground text-center"
      role="status"
    >
      {{ $t("providers.music_quiz.waiting_for_next") }}
    </p>
    <p
      v-else-if="!state.you.answer"
      class="text-destructive text-center font-semibold"
      role="status"
    >
      {{ $t("providers.music_quiz.no_answer_submitted") }}
    </p>
  </template>
</template>

<script setup lang="ts">
import TimelineDisplay from "@/components/music-quiz/answer-types/timeline/TimelineDisplay.vue";
import TimelineDragPlace from "@/components/music-quiz/answer-types/timeline/TimelineDragPlace.vue";
import TimelineProgress from "@/components/music-quiz/answer-types/timeline/TimelineProgress.vue";
import { useTimelinePostPlacementFocus } from "@/components/music-quiz/answer-types/timeline/useTimelinePostPlacementFocus";
import type {
  MusicQuizPlayerAnswerAdapterEmits,
  MusicQuizPlayerAnswerAdapterProps,
} from "@/components/music-quiz/adapter_contracts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  MusicQuizTimelinePersonalizedState,
  MusicQuizTimelineRound,
  MusicQuizTimelineBonusType,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundPlayers } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { Lock, Send, SkipForward } from "@lucide/vue";
import {
  computed,
  nextTick,
  ref,
  watch,
  type ComponentPublicInstance,
} from "vue";

const MAX_BONUS_TEXT_LENGTH = 200;

interface TimelinePlacementSelection {
  previousEntryId: string | null;
  nextEntryId: string | null;
}

const props =
  defineProps<
    MusicQuizPlayerAnswerAdapterProps<
      MusicQuizTimelinePersonalizedState,
      MusicQuizTimelineRound
    >
  >();
const emit = defineEmits<MusicQuizPlayerAnswerAdapterEmits<"timeline">>();

const bonusText = ref("");
const pendingPlacement = ref<TimelinePlacementSelection>();
const answeredBonusTypes = computed(
  () =>
    new Set(
      props.state.you.answer?.bonuses.map((answer) => answer.bonus_type) ?? [],
    ),
);
const activeBonus = computed(() => {
  const answer = props.state.you.answer;
  if (!answer || answer.finished) return undefined;
  return props.currentRound.bonus_definitions.find(
    (definition) => !answeredBonusTypes.value.has(definition.bonus_type),
  );
});
const activeBonusLabel = computed(() =>
  activeBonus.value ? bonusTypeLabel(activeBonus.value.bonus_type) : "",
);
const placementLocked = computed(
  () => !!props.state.you.answer || !!pendingPlacement.value,
);
const selectedPlacement = computed<TimelinePlacementSelection | undefined>(
  () => {
    const answer = props.state.you.answer;
    return answer
      ? {
          previousEntryId: answer.previous_entry_id,
          nextEntryId: answer.next_entry_id,
        }
      : pendingPlacement.value;
  },
);
const canAnswerRound = computed(
  () => props.state.you.active_from_round <= props.currentRound.round_index,
);
const roundPlayerStatuses = computed(() =>
  getMusicQuizRoundPlayers(props.state.players, props.currentRound.round_index),
);
const { postPlacementRef } = useTimelinePostPlacementFocus(
  () => activeBonus.value?.bonus_type,
  () => props.busy,
);

// Dragging: where the song sits before it's locked in (null = not moved yet).
const draggedPosition = ref<number | null>(null);
// A dropped song takes its new place only once it lands; Lock in lands it first.
const songMoving = ref(false);
let lockWhenLanded = false;
const lockInRef = ref<ComponentPublicInstance | null>(null);
const dragPlaceRef = ref<InstanceType<typeof TimelineDragPlace> | null>(null);
const dragPosition = computed<number | null>({
  get: () => {
    const placed = selectedPlacement.value;
    return placed
      ? positionOf(placed.previousEntryId, placed.nextEntryId)
      : draggedPosition.value;
  },
  set: (position) => {
    draggedPosition.value = position;
  },
});

function positionOf(
  previousEntryId: string | null,
  nextEntryId: string | null,
) {
  const timeline = props.currentRound.timeline;
  const next = timeline.findIndex((entry) => entry.entry_id === nextEntryId);
  if (nextEntryId && next >= 0) return next;
  const previous = timeline.findIndex(
    (entry) => entry.entry_id === previousEntryId,
  );
  return previousEntryId && previous >= 0 ? previous + 1 : 0;
}

function lockIn() {
  if (songMoving.value) {
    lockWhenLanded = true;
    // Land it now: the answer must go out before the time can run out.
    dragPlaceRef.value?.finishDrop();
    return;
  }
  const position = dragPosition.value;
  if (position === null) return;
  const timeline = props.currentRound.timeline;
  place(
    timeline[position - 1]?.entry_id ?? null,
    timeline[position]?.entry_id ?? null,
  );
}

watch(
  () => activeBonus.value?.bonus_type,
  () => {
    bonusText.value = "";
  },
);
watch(
  () => props.state.you.answer,
  (answer) => {
    if (answer) pendingPlacement.value = undefined;
  },
);
watch(
  () => props.busy,
  (busy, wasBusy) => {
    if (wasBusy && !busy && !props.state.you.answer) {
      if (pendingPlacement.value) void refocusLockIn();
      pendingPlacement.value = undefined;
    }
  },
);
watch(songMoving, (moving) => {
  if (moving || !lockWhenLanded) return;
  lockWhenLanded = false;
  // A drag stopped by the answering phase ending places nothing.
  if (props.state.phase === "answering") lockIn();
});
watch(
  () => props.currentRound.round_index,
  () => {
    pendingPlacement.value = undefined;
    draggedPosition.value = null;
    songMoving.value = false;
    lockWhenLanded = false;
  },
);

function place(previousEntryId: string | null, nextEntryId: string | null) {
  if (placementLocked.value) return;
  pendingPlacement.value = { previousEntryId, nextEntryId };
  emit("submit", {
    answer_type: "timeline",
    action: "place",
    previous_entry_id: previousEntryId,
    next_entry_id: nextEntryId,
  });
}

function submitTextBonus() {
  const definition = activeBonus.value;
  const value = bonusText.value.trim();
  if (!definition || definition.mode !== "free_text" || !value) return;
  emit("submit", {
    answer_type: "timeline",
    action: "bonus_text",
    bonus_type: definition.bonus_type,
    value,
  });
}

function submitChoiceBonus(optionId: string) {
  const definition = activeBonus.value;
  if (!definition || definition.mode !== "multiple_choice") return;
  emit("submit", {
    answer_type: "timeline",
    action: "bonus_choice",
    bonus_type: definition.bonus_type,
    option_id: optionId,
  });
}

function skipRemainingBonuses() {
  emit("submit", {
    answer_type: "timeline",
    action: "finish",
  });
}

function bonusTypeLabel(type: MusicQuizTimelineBonusType) {
  return type === "artist"
    ? $t("providers.music_quiz.timeline_artist_bonus")
    : $t("providers.music_quiz.timeline_title_bonus");
}

/** Gives Lock in back the focus a failed lock took away with it. */
async function refocusLockIn() {
  await nextTick();
  const focused = document.activeElement;
  if (focused && focused !== document.body) return;
  (lockInRef.value?.$el as HTMLElement | undefined)?.focus();
}
</script>
