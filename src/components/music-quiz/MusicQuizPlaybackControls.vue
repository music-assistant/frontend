<template>
  <section
    class="bg-card flex flex-col gap-4 rounded-xl border p-4 shadow-sm"
    data-testid="music-quiz-playback-controls"
    :aria-busy="loading"
  >
    <div class="flex flex-col gap-1">
      <!-- The step-by-step setup already heads this step "Plays on". -->
      <h3 :class="hideTitle ? 'sr-only' : 'font-semibold'">
        {{ $t("providers.music_quiz.playback") }}
      </h3>
      <p class="text-muted-foreground text-sm">
        {{ $t("providers.music_quiz.playback_help") }}
      </p>
    </div>

    <div
      v-if="loading"
      class="text-muted-foreground flex min-h-16 items-center justify-center gap-2 text-sm"
      role="status"
      aria-live="polite"
      data-testid="music-quiz-playback-loading"
    >
      <!-- decorative: the surrounding region already carries the status role -->
      <Spinner aria-hidden="true" />
      {{ $t("providers.music_quiz.loading_playback_options") }}
    </div>

    <div
      v-else-if="error && !options"
      class="border-destructive/40 bg-destructive/5 flex flex-col items-start gap-3 rounded-lg border p-3"
      role="alert"
      data-testid="music-quiz-playback-error"
    >
      <div class="flex items-start gap-2">
        <TriangleAlert
          class="text-destructive mt-0.5 size-4 shrink-0"
          aria-hidden="true"
        />
        <p class="text-sm">
          {{ $t("providers.music_quiz.playback_options_unavailable") }}
        </p>
      </div>
      <Button variant="outline" size="sm" type="button" @click="emit('retry')">
        <RefreshCw class="size-4" aria-hidden="true" />
        {{ $t("settings.retry") }}
      </Button>
    </div>

    <template v-else-if="options">
      <FieldSet class="gap-4">
        <FieldLegend variant="label" class="sr-only">
          {{ $t("providers.music_quiz.playback_mode") }}
        </FieldLegend>
        <RadioGroup
          :model-value="modelValue.mode ?? undefined"
          class="grid gap-3 sm:grid-cols-2"
          :disabled="disabled"
          @update:model-value="updateMode"
        >
          <label
            for="music-quiz-playback-venue"
            class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-lg border p-3 transition-colors select-none"
            :class="modeCardClasses('venue', venueAvailable)"
          >
            <RadioGroupItem
              id="music-quiz-playback-venue"
              value="venue"
              :class="RADIO_CLASS"
              :disabled="disabled || !venueAvailable"
              aria-describedby="music-quiz-playback-venue-description"
            >
              <span :class="RADIO_DOT_CLASS"></span>
            </RadioGroupItem>
            <span class="min-w-0 font-medium">
              {{ $t("providers.music_quiz.playback_venue") }}
            </span>
            <span
              id="music-quiz-playback-venue-description"
              class="text-muted-foreground col-start-2 text-sm"
            >
              {{ $t("providers.music_quiz.playback_venue_help") }}
            </span>
            <span
              v-if="!venueAvailable"
              class="text-destructive col-start-2 text-xs"
              data-testid="music-quiz-venue-unavailable"
            >
              {{ venueUnavailableReason }}
            </span>
          </label>

          <label
            for="music-quiz-playback-remote"
            class="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-lg border p-3 transition-colors select-none"
            :class="modeCardClasses('remote', options.remote_available)"
          >
            <RadioGroupItem
              id="music-quiz-playback-remote"
              value="remote"
              :class="RADIO_CLASS"
              :disabled="disabled || !options.remote_available"
              aria-describedby="music-quiz-playback-remote-description"
            >
              <span :class="RADIO_DOT_CLASS"></span>
            </RadioGroupItem>
            <span class="min-w-0 font-medium">
              {{ $t("providers.music_quiz.playback_remote") }}
            </span>
            <span
              id="music-quiz-playback-remote-description"
              class="text-muted-foreground col-start-2 text-sm"
            >
              {{ $t("providers.music_quiz.playback_remote_help") }}
            </span>
            <span
              v-if="!options.remote_available"
              class="text-destructive col-start-2 text-xs"
              data-testid="music-quiz-remote-unavailable"
            >
              {{ $t("providers.music_quiz.playback_remote_unavailable") }}
            </span>
          </label>
        </RadioGroup>
      </FieldSet>

      <Field v-if="modelValue.mode === 'venue'">
        <FieldLabel for="music-quiz-venue-player">
          {{ $t("providers.music_quiz.player") }}
        </FieldLabel>
        <Select v-model="venuePlayerId" :disabled="disabled || !venueAvailable">
          <SelectTrigger
            id="music-quiz-venue-player"
            class="w-full"
            :aria-invalid="!disabled && venueAvailable && !venueSelectionValid"
          >
            <SelectValue
              :placeholder="$t('providers.music_quiz.choose_player')"
            >
              {{ venuePlayerName ?? $t("providers.music_quiz.choose_player") }}
              <PlayerDeviceBadge v-if="selectedIsThisDevice" label />
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="player in venuePlayers"
              :key="player.player_id"
              :value="player.player_id"
            >
              {{ player.name }}
              <PlayerDeviceBadge
                v-if="player.player_id === thisDevicePlayerId"
                label
              />
            </SelectItem>
          </SelectContent>
        </Select>
      </Field>

      <Button
        v-if="canPlayOnThisDevice"
        variant="outline"
        size="sm"
        type="button"
        class="self-start"
        :disabled="disabled || connectingThisDevice"
        data-testid="music-quiz-play-on-this-device"
        @click="playOnThisDevice"
      >
        <Spinner v-if="connectingThisDevice" aria-hidden="true" />
        <MonitorSpeaker v-else class="size-4" aria-hidden="true" />
        {{ $t("play_on_this_device") }}
      </Button>

      <p
        v-if="!hasAvailableMode"
        class="text-destructive text-sm"
        role="alert"
        data-testid="music-quiz-no-playback-modes"
      >
        {{ $t("providers.music_quiz.no_playback_modes") }}
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import PlayerDeviceBadge from "@/components/PlayerDeviceBadge.vue";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import type {
  MusicQuizMode,
  MusicQuizPlaybackOptions,
} from "@/composables/music-quiz/useMusicQuiz";
import { useMusicQuizThisDevice } from "@/composables/music-quiz/useMusicQuizThisDevice";
import {
  orderMusicQuizVenuePlayers,
  type MusicQuizPlaybackSelection,
} from "@/helpers/music_quiz_playback";
import { $t } from "@/plugins/i18n";
import { MonitorSpeaker, RefreshCw, TriangleAlert } from "@lucide/vue";
import type { AcceptableValue } from "reka-ui";
import { computed } from "vue";

const RADIO_CLASS =
  "grid size-5 place-items-center border-2 border-input shadow-none data-[state=checked]:border-primary dark:data-[state=checked]:bg-transparent";
const RADIO_DOT_CLASS =
  "bg-primary animate-in zoom-in-50 size-2.5 rounded-full duration-150";

const props = defineProps<{
  modelValue: MusicQuizPlaybackSelection;
  options: MusicQuizPlaybackOptions | null;
  loading: boolean;
  error: boolean;
  disabled: boolean;
  hideTitle?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [selection: MusicQuizPlaybackSelection];
  retry: [];
}>();

const venueAvailable = computed(
  () =>
    !!props.options?.venue_available && props.options.venue_players.length > 0,
);
const hasAvailableMode = computed(
  () => venueAvailable.value || !!props.options?.remote_available,
);
const venueSelectionValid = computed(
  () =>
    !!props.modelValue.venuePlayerId &&
    !!props.options?.venue_players.some(
      (player) => player.player_id === props.modelValue.venuePlayerId,
    ),
);
const {
  thisDevicePlayerId,
  canPlayOnThisDevice,
  connecting: connectingThisDevice,
  playOnThisDevice,
  cancelPlayOnThisDevice,
} = useMusicQuizThisDevice(() => props.options, {
  refresh: () => emit("retry"),
  select: (playerId) =>
    emit("update:modelValue", { mode: "venue", venuePlayerId: playerId }),
});
const selectedIsThisDevice = computed(
  () =>
    !!thisDevicePlayerId.value &&
    props.modelValue.venuePlayerId === thisDevicePlayerId.value,
);
const venuePlayers = computed(() =>
  orderMusicQuizVenuePlayers(
    props.options?.venue_players ?? [],
    thisDevicePlayerId.value,
  ),
);
const venuePlayerId = computed({
  get: () => props.modelValue.venuePlayerId ?? undefined,
  set: (value: AcceptableValue) => updateVenuePlayer(value),
});
const venuePlayerName = computed(
  () =>
    props.options?.venue_players.find(
      (player) => player.player_id === props.modelValue.venuePlayerId,
    )?.name,
);
const venueUnavailableReason = computed(() =>
  props.options?.venue_players.length === 0
    ? $t("providers.music_quiz.no_available_players")
    : $t("providers.music_quiz.playback_venue_unavailable"),
);

// The step-by-step setup waits for this device before it moves on.
defineExpose({ connecting: connectingThisDevice });

function updateMode(value: AcceptableValue) {
  if (value !== "venue" && value !== "remote") return;
  cancelPlayOnThisDevice();
  emit("update:modelValue", {
    ...props.modelValue,
    mode: value,
  });
}

function updateVenuePlayer(value: AcceptableValue) {
  cancelPlayOnThisDevice();
  emit("update:modelValue", {
    ...props.modelValue,
    venuePlayerId: typeof value === "string" && value ? value : null,
  });
}

function modeCardClasses(mode: MusicQuizMode, available: boolean) {
  if (!available) return "cursor-not-allowed bg-muted/30 opacity-70";
  return props.modelValue.mode === mode
    ? "border-primary bg-primary/5 cursor-pointer"
    : "hover:border-primary/50 hover:bg-accent/30 cursor-pointer";
}
</script>
