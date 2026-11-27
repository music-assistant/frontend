<template>
  <section class="grid gap-3">
    <span :id="characterId" class="text-xs text-muted-foreground">
      {{ $t("room_correction.sound.character") }}
    </span>
    <div
      role="group"
      :aria-labelledby="characterId"
      class="grid gap-2"
      :class="
        presets.length > 3 ? 'grid-cols-4 max-sm:grid-cols-2' : 'grid-cols-3'
      "
    >
      <Button
        v-for="preset in presets"
        :key="preset"
        type="button"
        variant="outline"
        :aria-pressed="sound.preset === preset"
        class="grid h-auto min-w-0 gap-0 px-1.5 py-2 whitespace-normal"
        :class="{
          'border-foreground ring-1 ring-foreground': sound.preset === preset,
        }"
        @click="sound.preset !== preset && emit('change', { preset })"
      >
        {{ $t(`room_correction.sound.presets.${preset}`) }}
        <span class="text-xs font-normal text-muted-foreground">
          {{ $t(`room_correction.sound.presets.${preset}_hint`) }}
        </span>
      </Button>
    </div>
    <span class="pt-2 text-xs text-muted-foreground">
      {{ $t("room_correction.sound.bass_and_treble") }}
    </span>
    <div
      v-for="band in BANDS"
      :key="band.key"
      class="grid grid-cols-[3.5rem_1fr_3rem] items-center gap-3"
    >
      <span class="text-sm">
        {{ $t(`room_correction.sound.${band.label}`) }}
      </span>
      <Slider
        :model-value="[dragging[band.key] ?? sound[band.key]]"
        :min="-MAX_DB"
        :max="MAX_DB"
        :step="STEP_DB"
        :thumb-label="$t(`room_correction.sound.${band.label}`)"
        :thumb-value-text="
          $t('room_correction.sound.db', { value: shownDb(band.key) })
        "
        @update:model-value="
          (value) => value && (dragging[band.key] = value[0])
        "
        @value-commit="(value) => commit(band.key, value[0])"
      />
      <span class="text-right text-sm text-muted-foreground tabular-nums">
        {{ $t("room_correction.sound.db", { value: shownDb(band.key) }) }}
      </span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, useId, watch } from "vue";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type {
  RoomCorrectionSoundPreset,
  RoomCorrectionSound,
} from "@/composables/room-correction/types";
import { signedDb } from "@/helpers/room_correction";

const props = defineProps<{
  sound: RoomCorrectionSound;
  offerReference: boolean;
}>();
const emit = defineEmits<{ change: [sound: Partial<RoomCorrectionSound>] }>();

type ToneKey = "bass_db" | "treble_db";

const PRESETS: RoomCorrectionSoundPreset[] = [
  "neutral",
  "warm",
  "bright",
  "reference",
];
const BANDS: { key: ToneKey; label: string }[] = [
  { key: "bass_db", label: "bass" },
  { key: "treble_db", label: "treble" },
];
const MAX_DB = 15;
const STEP_DB = 1.5;

const characterId = useId();

// Reference stays shown while it plays, so the selection is never hidden
const presets = computed(() =>
  PRESETS.filter(
    (preset) =>
      preset !== "reference" ||
      props.offerReference ||
      props.sound.preset === "reference",
  ),
);

// the sliders show where they are while dragging, before the change is sent
const dragging = reactive<Partial<Record<ToneKey, number>>>({});

// a key press emits its value after the commit, so a new sound clears it
watch(
  () => BANDS.map((band) => props.sound[band.key]),
  () => BANDS.forEach((band) => delete dragging[band.key]),
);

function shownDb(key: ToneKey): string {
  return signedDb(dragging[key] ?? props.sound[key]);
}

function commit(key: ToneKey, value: number) {
  delete dragging[key];
  if (value !== props.sound[key]) emit("change", { [key]: value });
}
</script>
