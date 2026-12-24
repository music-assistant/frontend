<template>
  <div ref="root" tabindex="-1" class="grid gap-4 outline-none">
    <Spinner v-if="!loaded" class="mx-auto my-16 size-6" />

    <template v-else-if="stage === 'pick'">
      <Alert v-if="dropped" variant="info">
        <Info />
        <AlertDescription>
          {{ $t("room_correction.blind.dropped") }}
        </AlertDescription>
      </Alert>
      <p class="text-sm text-muted-foreground">
        {{ $t("room_correction.blind.intro", { sound: soundName(control) }) }}
      </p>
      <RadioGroup
        :model-value="pickedKey"
        :aria-label="$t('room_correction.blind.compare_with')"
        class="gap-3"
        @update:model-value="(value) => (picked = String(value))"
      >
        <Field
          v-for="(sound, index) in alternatives"
          :key="soundKey(sound)"
          orientation="horizontal"
        >
          <RadioGroupItem :id="`${formId}-${index}`" :value="soundKey(sound)" />
          <FieldLabel :for="`${formId}-${index}`" class="font-normal">
            {{ soundName(sound) }}
          </FieldLabel>
        </Field>
      </RadioGroup>
      <div class="flex justify-end">
        <Button
          :class="BLOCKED"
          :aria-busy="starting || undefined"
          :aria-disabled="starting || !pickedSound || undefined"
          @click="start"
        >
          <Spinner v-if="starting" />
          <Shuffle v-else />
          {{ $t("room_correction.blind.start") }}
        </Button>
      </div>
    </template>

    <template v-else-if="stage === 'running' && blind">
      <div class="grid gap-2">
        <span class="text-sm text-muted-foreground" aria-live="polite">
          {{
            $t("room_correction.blind.round", {
              index: Math.min(blind.trial_index + 1, blind.block_size),
              count: blind.block_size,
            })
          }}
        </span>
        <Progress
          :model-value="(blind.trial_index / blind.block_size) * 100"
          class="h-1.5"
          :aria-label="$t('room_correction.blind.progress')"
        />
      </div>
      <div ref="sounds" class="grid grid-cols-2 gap-3">
        <Button
          v-for="label in LABELS"
          :key="label"
          size="lg"
          :class="['h-16 text-xl', BLOCKED]"
          :variant="blind.playing_label === label ? 'default' : 'outline'"
          :aria-label="$t('room_correction.blind.play', { index: label })"
          :aria-pressed="blind.playing_label === label"
          :aria-disabled="acting || undefined"
          @click="play(label)"
        >
          <template v-if="blind.playing_label === label">
            <Spinner v-if="blind.switching" />
            <Volume2 v-else />
          </template>
          <Play v-else />
          {{ label }}
        </Button>
      </div>
      <!-- the longest text sizes the line, so a changing one moves no button -->
      <p class="grid text-sm text-muted-foreground" aria-live="polite">
        <span class="[grid-area:1/1]" data-testid="blind-status">
          {{ status && statusTexts[status] }}
        </span>
        <span
          v-for="(text, key) in statusTexts"
          :key="key"
          class="invisible [grid-area:1/1]"
          aria-hidden="true"
        >
          {{ text }}
        </span>
      </p>
      <div class="grid gap-2">
        <h3 class="font-medium">{{ $t("room_correction.blind.question") }}</h3>
        <div ref="answers" class="flex flex-wrap gap-2">
          <Button
            v-for="label in LABELS"
            :key="label"
            variant="secondary"
            :class="['min-w-16', BLOCKED]"
            :aria-label="$t('room_correction.blind.pick', { index: label })"
            :aria-disabled="answerBlocked || undefined"
            @click="answer(label)"
          >
            {{ label }}
          </Button>
          <Button
            variant="secondary"
            :class="BLOCKED"
            :aria-disabled="answerBlocked || undefined"
            @click="answer('same')"
          >
            {{ $t("room_correction.blind.no_difference") }}
          </Button>
        </div>
      </div>
      <div class="flex justify-end">
        <Button
          variant="ghost"
          :class="BLOCKED"
          :aria-disabled="acting || undefined"
          @click="step({ kind: 'stop' })"
        >
          <Square class="fill-current" />
          {{ $t("room_correction.blind.stop") }}
        </Button>
      </div>
    </template>

    <template v-else-if="blind?.result">
      <ul class="grid gap-2">
        <!-- border-1 because Vuetify's border class fades the primary color -->
        <li
          v-for="(sound, index) in blind.result.sounds"
          :key="index"
          class="flex items-center gap-3 rounded-lg border-1 p-3"
          :class="
            blind.result.preferred === index
              ? 'border-primary bg-primary/5 dark:bg-primary/10'
              : 'border-border'
          "
        >
          <span class="flex-1 font-medium">{{ soundName(sound) }}</span>
          <span class="text-sm text-muted-foreground tabular-nums">
            {{ $t("room_correction.blind.picks", blind.result.picks[index]) }}
          </span>
          <Check
            v-if="blind.result.preferred === index"
            class="size-5 text-primary"
          />
        </li>
      </ul>
      <div class="grid gap-1" aria-live="polite">
        <p class="font-medium">{{ verdict }}</p>
        <p v-if="identicalRounds > 0" class="text-sm text-muted-foreground">
          {{ $t("room_correction.blind.identical_rounds", identicalRounds) }}
        </p>
      </div>
      <div class="flex flex-wrap justify-end gap-2">
        <Button variant="outline" @click="choosing = true">
          <Shuffle />
          {{ $t("room_correction.blind.another_block") }}
        </Button>
        <Button v-if="winner" @click="emit('use', winner)">
          {{ $t("room_correction.blind.use_this") }}
        </Button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from "vue";
import { Check, Info, Play, Shuffle, Square, Volume2 } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Field, FieldLabel } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type {
  BlindAction,
  BlindAnswer,
  BlindLabel,
  BlindSound,
} from "@/composables/room-correction/types";
import { useBlindCompare } from "@/composables/room-correction/useBlindCompare";
import { $t } from "@/plugins/i18n";

const props = defineProps<{
  sessionId: string;
  // what plays now, which a block compares with one alternative
  control: BlindSound;
  alternatives: BlindSound[];
  soundName: (sound: BlindSound) => string;
  playing: boolean;
}>();
const emit = defineEmits<{ use: [BlindSound] }>();

const { blind, loaded, dropped, act } = useBlindCompare(() => props.sessionId);

const LABELS: BlindLabel[] = ["1", "2"];
// a native disabled would drop the keyboard focus at every step
const BLOCKED =
  "aria-disabled:pointer-events-none aria-disabled:opacity-50 has-[.animate-spin]:aria-disabled:opacity-100";

const formId = useId();
const root = useTemplateRef("root");
const sounds = useTemplateRef("sounds");
const answers = useTemplateRef("answers");
// the pick stays with its sound while the list around it changes
const picked = ref<string | null>(null);
const starting = ref(false);
// the user asked for a new block after a finished one
const choosing = ref(false);

const stage = computed(() => {
  if (!blind.value || choosing.value) return "pick";
  return blind.value.result ? "result" : "running";
});

const pickedSound = computed(
  () =>
    props.alternatives.find((sound) => soundKey(sound) === picked.value) ??
    props.alternatives[0],
);
const pickedKey = computed(() =>
  pickedSound.value ? soundKey(pickedSound.value) : undefined,
);

const acting = ref(false);
const answerBlocked = computed(() => !blind.value?.can_answer || acting.value);

const statusTexts = computed(() => ({
  paused: $t("room_correction.blind.paused"),
  switching: $t("room_correction.result.listen.switching"),
  listen: $t("room_correction.blind.listen_first", {
    seconds: Math.round(blind.value?.min_listen_s ?? 0),
  }),
}));
const status = computed((): keyof typeof statusTexts.value | null => {
  if (!props.playing) return "paused";
  if (blind.value?.switching) return "switching";
  return blind.value?.can_answer ? null : "listen";
});

// the focused button goes with its stage
watch(
  stage,
  (current) => {
    if (current === "running") focusSounds();
    else root.value?.focus();
  },
  { flush: "post" },
);
// a new round starts with listening
watch(
  () => blind.value?.trial_index,
  () => {
    // no scroll, which would move the buttons under the finger
    if (answers.value?.contains(document.activeElement)) {
      focusSounds({ preventScroll: true });
    }
  },
  { flush: "post" },
);

function focusSounds(options?: FocusOptions) {
  sounds.value?.querySelector("button")?.focus(options);
}

async function step(action: BlindAction) {
  if (acting.value) return;
  acting.value = true;
  await act(action);
  acting.value = false;
}

function play(label: BlindLabel) {
  // playing it again would start its listening time over
  if (blind.value?.playing_label !== label) void step({ kind: "play", label });
}

function answer(picked: BlindAnswer) {
  if (!answerBlocked.value) void step({ kind: "answer", answer: picked });
}

async function start() {
  if (starting.value || !pickedSound.value) return;
  starting.value = true;
  const pair: [BlindSound, BlindSound] = [props.control, pickedSound.value];
  if (await act({ kind: "start", sounds: pair })) choosing.value = false;
  starting.value = false;
}

// a preferred correction other than what plays now can be taken over
const winner = computed(() => {
  const result = blind.value?.result;
  if (!result || result.preferred === null) return null;
  const sound = result.sounds[result.preferred];
  const isControl =
    sound.variant === props.control.variant &&
    JSON.stringify(sound.options ?? {}) ===
      JSON.stringify(props.control.options ?? {});
  return isControl ? null : sound;
});

const identicalRounds = computed(
  () => blind.value?.result?.identical.trials ?? 0,
);

const verdict = computed(() => {
  const result = blind.value?.result;
  if (!result) return "";
  const [first, second] = result.picks;
  if (result.verdict === "prefers" && result.preferred !== null) {
    return $t("room_correction.blind.verdict_prefers", {
      sound: props.soundName(result.sounds[result.preferred]),
      picks: result.picks[result.preferred],
      trials: first + second + result.same,
    });
  }
  const counts = { first, second, same: result.same };
  if (result.verdict === "incomplete") {
    return $t("room_correction.blind.verdict_incomplete", counts);
  }
  return $t(
    first + second > 0
      ? "room_correction.blind.verdict_chance"
      : "room_correction.blind.verdict_none",
    counts,
  );
});

function soundKey(sound: BlindSound): string {
  return `${sound.variant}:${JSON.stringify(sound.options)}`;
}
</script>
