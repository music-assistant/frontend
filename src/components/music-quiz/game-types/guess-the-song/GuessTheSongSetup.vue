<template>
  <div class="flex flex-col gap-5">
    <div class="grid gap-4 sm:grid-cols-2">
      <Field>
        <FieldLabel for="quiz-rounds">
          {{ $t("providers.music_quiz.rounds") }}
        </FieldLabel>
        <NumberField
          id="quiz-rounds"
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
        <FieldLabel for="quiz-choices">
          {{ $t("providers.music_quiz.answer_choices") }}
        </FieldLabel>
        <NumberField
          id="quiz-choices"
          v-model="suggestionCount"
          :min="MIN_CHOICES"
          :max="MAX_CHOICES"
        >
          <NumberFieldContent>
            <NumberFieldDecrement />
            <NumberFieldInput />
            <NumberFieldIncrement />
          </NumberFieldContent>
        </NumberField>
      </Field>

      <Field>
        <FieldLabel for="quiz-seconds">
          {{ $t("providers.music_quiz.answer_seconds") }}
        </FieldLabel>
        <NumberField
          id="quiz-seconds"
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
        <FieldLabel for="quiz-difficulty">
          {{ $t("providers.music_quiz.difficulty") }}
        </FieldLabel>
        <Select v-model="difficulty">
          <SelectTrigger id="quiz-difficulty" class="w-full">
            <SelectValue>{{ difficultyLabel }}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="option in difficultyOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </Field>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MusicQuizSetupAdapterProps } from "@/components/music-quiz/adapter_contracts";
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
  MusicQuizDifficulty,
  MusicQuizGuessTheSongConfig,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizDifficultyOptions } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { computed, ref } from "vue";

const MIN_ROUNDS = 2;
const MAX_ROUNDS = 50;
const MIN_CHOICES = 2;
const MAX_CHOICES = 8;
const MIN_SECONDS = 5;
const MAX_SECONDS = 120;

const props = defineProps<MusicQuizSetupAdapterProps>();

const roundCount = ref(5);
const suggestionCount = ref(4);
const answerDuration = ref(30);
const difficulty = ref<MusicQuizDifficulty>("normal");
// A cleared number field leaves its value undefined.
const rulesValid = computed(() =>
  [roundCount.value, suggestionCount.value, answerDuration.value].every(
    Number.isFinite,
  ),
);
const difficultyOptions = computed(() => getMusicQuizDifficultyOptions());
const difficultyLabel = computed(
  () =>
    difficultyOptions.value.find((option) => option.value === difficulty.value)
      ?.label ?? "",
);

/** These settings as a create request for the given music. */
function buildRequest(uris: string[]): MusicQuizCreateRequest {
  const config: MusicQuizGuessTheSongConfig = {
    round_count: roundCount.value,
    suggestion_count: suggestionCount.value,
    answer_duration: answerDuration.value,
    difficulty: difficulty.value,
    source_uris: uris,
    include_similar_music: props.includeSimilarMusic,
  };
  return {
    quiz_type: "guess_the_song",
    answer_type: "multiple_choice",
    config,
  };
}

defineExpose({ buildRequest, rulesValid });
</script>
