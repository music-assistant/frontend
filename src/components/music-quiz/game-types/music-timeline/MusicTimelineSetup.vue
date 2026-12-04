<template>
  <div class="flex flex-col gap-5">
    <div class="grid gap-4 sm:grid-cols-2">
      <Field>
        <FieldLabel for="music-timeline-rounds">
          {{ $t("providers.music_quiz.rounds") }}
        </FieldLabel>
        <NumberField
          id="music-timeline-rounds"
          v-model="roundCount"
          :min="MIN_ROUNDS"
          :max="MAX_ROUNDS"
        >
          <NumberFieldContent>
            <NumberFieldDecrement />
            <NumberFieldInput />
            <NumberFieldIncrement />
          </NumberFieldContent>
        </NumberField>
      </Field>

      <Field>
        <FieldLabel for="music-timeline-seconds">
          {{ $t("providers.music_quiz.answer_seconds") }}
        </FieldLabel>
        <NumberField
          id="music-timeline-seconds"
          v-model="answerDuration"
          :min="MIN_SECONDS"
          :max="MAX_SECONDS"
        >
          <NumberFieldContent>
            <NumberFieldDecrement />
            <NumberFieldInput />
            <NumberFieldIncrement />
          </NumberFieldContent>
        </NumberField>
      </Field>

      <Field>
        <FieldLabel for="music-timeline-artist-bonus">
          {{ $t("providers.music_quiz.timeline_artist_bonus") }}
        </FieldLabel>
        <Select v-model="artistBonusMode">
          <SelectTrigger id="music-timeline-artist-bonus" class="w-full">
            <SelectValue>{{ bonusModeLabel(artistBonusMode) }}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="option in bonusModeOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </Field>

      <Field>
        <FieldLabel for="music-timeline-title-bonus">
          {{ $t("providers.music_quiz.timeline_title_bonus") }}
        </FieldLabel>
        <Select v-model="titleBonusMode">
          <SelectTrigger id="music-timeline-title-bonus" class="w-full">
            <SelectValue>{{ bonusModeLabel(titleBonusMode) }}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="option in bonusModeOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </Field>
    </div>

    <!-- The step-by-step setup asks for the music on its own step. -->
    <template v-if="stage !== 'rules'">
      <slot name="before-sources" />

      <MusicQuizSourceSelector
        v-model="sourceUris"
        input-id="music-timeline-source-search"
      />

      <Button
        size="lg"
        :disabled="busy || !canCreate || !sharedConfigValid"
        @click="create"
      >
        <Plus class="size-4" />
        {{ $t("create") }}
      </Button>
    </template>
  </div>
</template>

<script setup lang="ts">
import MusicQuizSourceSelector from "@/components/music-quiz/MusicQuizSourceSelector.vue";
import type {
  MusicQuizSetupAdapterEmits,
  MusicQuizSetupAdapterProps,
  MusicQuizSetupAdapterSlots,
} from "@/components/music-quiz/adapter_contracts";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import type {
  MusicQuizCreateRequest,
  MusicQuizTimelineBonusMode,
  MusicQuizTimelineConfig,
} from "@/composables/music-quiz/useMusicQuiz";
import { $t } from "@/plugins/i18n";
import { Plus } from "@lucide/vue";
import { computed, ref } from "vue";

const MIN_ROUNDS = 1;
const MAX_ROUNDS = 100;
const MIN_SECONDS = 1;
const MAX_SECONDS = 300;

const props = withDefaults(defineProps<MusicQuizSetupAdapterProps>(), {
  sharedConfigValid: true,
});
defineSlots<MusicQuizSetupAdapterSlots>();
const emit = defineEmits<MusicQuizSetupAdapterEmits>();

const roundCount = ref(5);
const answerDuration = ref(30);
const artistBonusMode = ref<MusicQuizTimelineBonusMode>("off");
const titleBonusMode = ref<MusicQuizTimelineBonusMode>("off");
const sourceUris = ref<string[]>([]);
// A cleared number field leaves its value undefined.
const rulesValid = computed(() =>
  [roundCount.value, answerDuration.value].every(Number.isFinite),
);
const canCreate = computed(
  () => rulesValid.value && sourceUris.value.length > 0,
);
const bonusModeOptions = computed(() => [
  {
    value: "off" as const,
    label: $t("providers.music_quiz.timeline_bonus_off"),
  },
  {
    value: "free_text" as const,
    label: $t("providers.music_quiz.timeline_bonus_free_text"),
  },
  {
    value: "multiple_choice" as const,
    label: $t("providers.music_quiz.timeline_bonus_multiple_choice"),
  },
]);

function bonusModeLabel(mode: MusicQuizTimelineBonusMode) {
  return (
    bonusModeOptions.value.find((option) => option.value === mode)?.label ?? ""
  );
}

/** These settings as a request; the step-by-step setup brings its own music. */
function buildRequest(
  uris: string[] = sourceUris.value,
): MusicQuizCreateRequest {
  const config: MusicQuizTimelineConfig = {
    round_count: roundCount.value,
    answer_duration: answerDuration.value,
    source_uris: uris,
    include_similar_music: props.includeSimilarMusic,
    artist_bonus_mode: artistBonusMode.value,
    title_bonus_mode: titleBonusMode.value,
  };
  return {
    quiz_type: "music_timeline",
    answer_type: "timeline",
    config,
  };
}

function create() {
  if (!canCreate.value || !props.sharedConfigValid) return;
  emit("create", buildRequest());
}

defineExpose({ buildRequest, rulesValid });
</script>
