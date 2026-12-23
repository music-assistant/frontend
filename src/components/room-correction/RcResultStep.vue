<template>
  <div ref="root" tabindex="-1" class="scroll-mt-4 outline-none">
    <CardHeader class="border-b p-6 max-sm:p-4">
      <RcScreenHeader
        :title="$t(TITLES[screen])"
        :subtitle="playerName"
        :correction="saved?.name"
        :back="screen !== 'listen' || adjusting"
        @back="goBack"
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
          :blind="blindRunning"
          :designing="designing"
          :resetting="resetVariant !== null"
          :playing="playing"
          :adjusting="adjusting"
          :saving="saving"
          :quieter-db="result.quieter_db[variant] ?? null"
          @set-correction="setCorrection"
          @save="emit('save')"
          @adjust="open('adjust')"
          @about="aboutOpen = true"
          @discard="confirmDiscard"
          @choose-music="emit('chooseMusic', shownVariant)"
          @open-blind="blindOpen = true"
        />
      </template>

      <template v-else-if="screen === 'adjust'">
        <div class="grid gap-2 rounded-lg border px-4 py-3">
          <RcCorrectionSwitch
            ref="correctionSwitch"
            compact
            :correction-on="correctionOn"
            :switching="switching"
            :designing="designing"
            :playing="playing"
            @set="setCorrection"
          />
          <RcBlindRunning v-if="blindRunning" @show="blindOpen = true" />
        </div>
        <div class="rounded-lg border p-4">
          <RcSoundSetting
            :sound="sound"
            :offer-reference="result.follows_speaker"
            :virtual-bass="virtualBass"
            @change="(changes) => changeDesign(changes, null)"
            @change-virtual-bass="
              (on) => changeDesign(null, { virtual_bass: on })
            "
          />
        </div>
        <Button
          size="lg"
          :disabled="designing || blindRunning"
          :loading="saving"
          @click="emit('save')"
        >
          <Check />
          {{ $t("room_correction.result.save") }}
        </Button>
        <Accordion type="single" collapsible>
          <AccordionItem
            value="advanced"
            class="rounded-lg border bg-card px-4 shadow-sm last:border-b"
          >
            <AccordionTrigger>
              <span class="flex flex-1 justify-between gap-2">
                {{ $t("room_correction.advanced.title") }}
                <span
                  v-if="changedAdvanced > 0"
                  class="shrink-0 font-normal text-muted-foreground"
                >
                  {{
                    $t("room_correction.advanced.changed", {
                      count: changedAdvanced,
                    })
                  }}
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <RcAdvancedSettings
                :options="options"
                :variant="shownVariant"
                :variants="result.variants"
                :recommended="result.recommended"
                :option-keys="optionKeys"
                :at-defaults="atDefaults"
                :state-text="advancedStateText"
                :busy="designing || switching"
                :playing="playing"
                @change-options="(changes) => changeDesign(null, changes)"
                @pick-variant="pickStep"
                @compare="blindOpen = true"
                @reset="confirmReset"
              />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </template>
    </CardContent>

    <RcBlindDialog
      v-model:open="blindOpen"
      :session="session"
      :variant="variant"
      :options="options"
      :playing="playing"
      @use="useBlindChoice"
    />

    <Dialog v-model:open="aboutOpen">
      <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{{ $t("room_correction.about.title") }}</DialogTitle>
          <DialogDescription>
            {{ $t("room_correction.about.subtitle") }}
          </DialogDescription>
        </DialogHeader>
        <RcAboutRoom
          :view="aboutView"
          :picked="correctionOn ? null : variant"
          :busy="designing"
        />
      </DialogContent>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { Check, Info } from "@lucide/vue";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  BlindSound,
  RoomCorrectionOption,
  RoomCorrectionOptions,
  RoomCorrectionResult,
  RoomCorrectionSession,
  RoomCorrectionSound,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { useAdvancedSettings } from "@/composables/room-correction/useAdvancedSettings";
import { useResultPreview } from "@/composables/room-correction/useResultPreview";
import { useRoomCorrectionProfiles } from "@/composables/room-correction/useRoomCorrectionProfiles";
import {
  useResultScreen,
  type ResultScreen,
} from "@/composables/room-correction/useResultScreen";
import { aboutRoomView } from "@/helpers/about_room";
import {
  advancedOptionKeys,
  withKeptRecordings,
} from "@/helpers/room_correction";
import { api } from "@/plugins/api";
import { PlaybackState } from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import RcAboutRoom from "./RcAboutRoom.vue";
import RcAdvancedSettings from "./RcAdvancedSettings.vue";
import RcBlindDialog from "./RcBlindDialog.vue";
import RcBlindRunning from "./RcBlindRunning.vue";
import RcCorrectionSwitch from "./RcCorrectionSwitch.vue";
import RcListen from "./RcListen.vue";
import RcScreenHeader from "./RcScreenHeader.vue";
import RcSoundSetting from "./RcSoundSetting.vue";

const props = defineProps<{
  session: RoomCorrectionSession & { result: RoomCorrectionResult };
  playerName: string;
  // the server designs the result again for a changed sound or option
  designing: boolean;
  saving: boolean;
  // the version On plays, when the user picked another one than the session has selected
  pickedVariant?: RoomCorrectionVariant | null;
  // resolves to false when the server refused the preview
  runPreview: (preview: RoomCorrectionVariant | null) => Promise<boolean>;
}>();
const emit = defineEmits<{
  design: [Partial<RoomCorrectionSound> | null, RoomCorrectionOptions | null];
  save: [];
  discard: [];
  chooseMusic: [variant: RoomCorrectionVariant];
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
const { variant, correctionOn, pending, setCorrection, pickVariant } =
  useResultPreview(() => props.session, props.runPreview, props.pickedVariant);
const playing = computed(
  () =>
    api.players[props.session.player_id]?.playback_state ===
    PlaybackState.PLAYING,
);
// only an adjust session loads the saved profiles to compare against
const editedProfiles = props.session.profile_id
  ? useRoomCorrectionProfiles(() => props.session.player_id)
  : null;
const blindOpen = ref(false);
// a running blind block tells no version
const blindRunning = computed(() => props.session.preview === "unknown");
const aboutOpen = ref(false);
const root = useTemplateRef("root");
const correctionSwitch = useTemplateRef("correctionSwitch");
// changes sent to the server, shown until it has designed them
const pendingSound = ref<Partial<RoomCorrectionSound>>({});
const pendingOptions = ref<RoomCorrectionOptions>({});
// the version a reset goes back to once the server designed its options
const resetVariant = ref<RoomCorrectionVariant | null>(null);
let resetOptions: RoomCorrectionOption[] = [];

const result = computed(() => props.session.result);
// a pick is heard once the session shows it and tells that its switch is over
const switching = computed(
  () => pending.value || props.session.preview_switching,
);
const adjusting = computed(() => !!props.session.profile_id);
const sound = computed(() => ({
  ...result.value.design.sound,
  ...pendingSound.value,
}));
const options = computed(() => ({
  ...result.value.design.options,
  ...pendingOptions.value,
}));
const shownVariant = computed(() => resetVariant.value ?? variant.value);
const advancedStateText = computed(() =>
  correctionOn.value === false &&
  playing.value &&
  !switching.value &&
  !props.designing
    ? $t("room_correction.result.listen.preview_off")
    : (correctionSwitch.value?.stateText ?? ""),
);
const {
  changed: changedAdvanced,
  atDefaults,
  reset: resetAdvanced,
} = useAdvancedSettings(
  () => result.value,
  () => options.value,
  shownVariant,
  (changes, next) => {
    resetOptions = Object.keys(changes) as RoomCorrectionOption[];
    if (!resetOptions.length) return pickStep(next);
    // the server checks a preview against the design options in force until the redesign ends
    resetVariant.value = next;
    changeDesign(null, changes);
  },
);
const optionKeys = computed(() => advancedOptionKeys(result.value));
const virtualBass = computed(() =>
  result.value.available_options.includes("virtual_bass")
    ? (options.value.virtual_bass ?? false)
    : null,
);
const aboutView = computed(() => aboutRoomView(props.session));

// the saved correction an adjust session changes, so leaving can tell what it drops
const saved = computed(() =>
  editedProfiles?.profiles.value.find(
    (profile) => profile.profile_id === props.session.profile_id,
  ),
);
// without the saved correction to compare against, there may be changes to lose
const hasChanges = computed(
  () =>
    adjusting.value &&
    (!saved.value ||
      shownVariant.value !== saved.value.variant ||
      differs(sound.value, saved.value.sound) ||
      differs(options.value, saved.value.options)),
);

watch(
  () => props.designing,
  (designing) => {
    if (designing) return;
    const target = resetVariant.value;
    // a refused reset leaves the version as it is too
    const designed = resetOptions.every(
      (key) => result.value.design.options[key] === pendingOptions.value[key],
    );
    pendingSound.value = {};
    pendingOptions.value = {};
    resetVariant.value = null;
    if (target && designed && target !== variant.value) pickVariant(target);
  },
);

// the server moves its own selection when a design rules a version out, but knows no pick made while Off plays
watch(
  () => !props.designing && !!result.value.variants[variant.value]?.not_allowed,
  (ruledOut) => {
    if (ruledOut) variant.value = result.value.selected;
  },
  { immediate: true },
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

function changeDesign(
  soundChanges: Partial<RoomCorrectionSound> | null,
  optionChanges: RoomCorrectionOptions | null,
) {
  if (soundChanges) {
    pendingSound.value = { ...pendingSound.value, ...soundChanges };
  }
  if (optionChanges) {
    pendingOptions.value = { ...pendingOptions.value, ...optionChanges };
  }
  emit("design", soundChanges, optionChanges);
}

function pickStep(step: RoomCorrectionVariant) {
  resetVariant.value = null;
  pickVariant(step);
}

function useBlindChoice(choice: BlindSound) {
  if (choice.options && Object.keys(choice.options).length) {
    changeDesign(null, choice.options);
  }
  resetVariant.value = null;
  variant.value = choice.variant;
  setCorrection(true);
}

function goBack() {
  if (screen.value !== "listen") void back();
  else if (hasChanges.value) confirmDrop(() => emit("discard"));
  else emit("discard");
}

function confirmReset() {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.advanced.reset_title"),
    message: $t("room_correction.advanced.reset_text"),
    confirmLabel: $t("settings.reset_to_defaults"),
    destructive: false,
    onConfirm: resetAdvanced,
  });
}

function confirmDiscard() {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.result.discard_title"),
    message: withKeptRecordings(
      $t("room_correction.result.discard_text"),
      props.session,
    ),
    confirmLabel: $t("room_correction.result.discard"),
    onConfirm: () => emit("discard"),
  });
}

/** Asks before unsaved changes of a saved correction are dropped, then calls `drop`. */
function confirmDrop(drop: () => void | Promise<void>) {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.unsaved.discard_title_adjust"),
    message: $t("room_correction.unsaved.discard_text_adjust"),
    confirmLabel: $t("room_correction.unsaved.discard"),
    onConfirm: drop,
  });
}

function differs<T extends object>(current: T, before: T): boolean {
  return (Object.keys(before) as (keyof T)[]).some(
    (key) => current[key] !== before[key],
  );
}

defineExpose({ variant: shownVariant, hasChanges, confirmDrop });
</script>
