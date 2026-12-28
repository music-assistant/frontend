<template>
  <div class="grid min-w-0 gap-5">
    <Alert v-if="picked && picked !== view.variant" variant="info">
      <Info />
      <AlertDescription>
        {{
          $t("room_correction.about.other_version", {
            picked: variantTitle(picked),
            shown: variantTitle(view.variant),
          })
        }}
      </AlertDescription>
    </Alert>
    <section class="grid min-w-0 gap-2">
      <div class="grid gap-0.5">
        <h4 class="font-medium">
          {{
            $t(
              `room_correction.about.response.title${view.seat ? "" : "_room"}`,
            )
          }}
        </h4>
        <p class="min-h-10 text-sm text-muted-foreground">
          {{
            $t(`room_correction.about.response.note${after ? "_after" : ""}`)
          }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <ButtonGroup
          data-keeps-note
          :aria-label="$t('room_correction.about.response.switch')"
        >
          <Button
            v-for="state in STATES"
            :key="state.after ? 'after' : 'before'"
            type="button"
            size="sm"
            :variant="after === state.after ? 'default' : 'outline'"
            :aria-pressed="after === state.after"
            @click="after = state.after"
          >
            {{ $t(state.label) }}
          </Button>
        </ButtonGroup>
        <span
          class="flex items-center gap-2 text-sm text-muted-foreground"
          :class="{ invisible: !busy }"
          aria-live="polite"
        >
          <Spinner class="size-3.5" />
          {{ $t("room_correction.about.updating") }}
        </span>
      </div>
      <RcChannelLegend :channels="Object.keys(view.room.channels)">
        <span v-if="unchanged.length" class="flex items-center gap-1.5">
          <span class="h-2.5 w-4 rounded-sm border bg-muted"></span>
          {{ $t("room_correction.about.unchanged.legend") }}
        </span>
      </RcChannelLegend>
      <RcRoomResponse
        :room="view.room"
        :seat="view.seat"
        :unchanged="unchanged"
        :findings="responseFindings"
        :after="after"
        :open-note="openNote"
        :class="{ 'opacity-60': busy }"
        class="transition-opacity"
        @hover="hover"
        @pin="pin"
      />
      <RcFindingKeys
        :findings="responseFindings"
        :after="after"
        :open-note="openNote"
        :pinned="pinned"
        @hover="hover"
        @pin="pin"
      />
    </section>

    <section v-if="earlySound" class="grid min-w-0 gap-2">
      <div class="grid gap-0.5">
        <h4 class="font-medium">
          {{ $t("room_correction.about.early.title") }}
        </h4>
        <p class="text-sm text-muted-foreground">
          {{ $t("room_correction.about.early.note") }}
        </p>
      </div>
      <RcChannelLegend :channels="Object.keys(earlySound)" />
      <RcEarlySound
        :early-sound="earlySound"
        :seat="view.seat"
        :findings="echoFindings"
        :open-note="openNote"
        @hover="hover"
        @pin="pin"
      />
      <RcFindingKeys
        :findings="echoFindings"
        :open-note="openNote"
        :pinned="pinned"
        @hover="hover"
        @pin="pin"
      />
      <p v-if="echoFindings.length" class="text-sm text-muted-foreground">
        {{ $t("room_correction.about.early.limit") }}
      </p>
    </section>

    <section v-if="also.length" class="grid gap-2">
      <h4 class="font-medium">{{ $t("room_correction.about.also.title") }}</h4>
      <div class="grid gap-3 sm:grid-cols-2">
        <div
          v-for="item in also"
          :key="item.key"
          class="grid content-start gap-1 rounded-lg border p-3 text-sm"
        >
          <span class="font-medium">{{ item.title }}</span>
          <span class="text-muted-foreground">{{ item.text }}</span>
          <RcFindingChips
            v-if="item.channels.length || item.status"
            :channels="item.channels"
            :status="item.status"
            :corrected="item.corrected"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Info } from "@lucide/vue";
import { useEventListener, useTimeoutFn } from "@vueuse/core";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Spinner } from "@/components/ui/spinner";
import type { RoomCorrectionVariant } from "@/composables/room-correction/types";
import {
  alsoFound,
  roomFindings,
  unchangedRanges,
  type AboutRoomView,
} from "@/helpers/about_room";
import { variantTitle } from "@/helpers/room_correction";
import RcChannelLegend from "./RcChannelLegend.vue";
import RcEarlySound from "./RcEarlySound.vue";
import RcFindingChips from "./RcFindingChips.vue";
import RcFindingKeys from "./RcFindingKeys.vue";
import RcRoomResponse from "./RcRoomResponse.vue";

const STATES = [
  { after: false, label: "room_correction.about.response.before" },
  { after: true, label: "room_correction.about.response.after" },
];

// a mouse that only crosses a number opens nothing
const HOVER_OPEN_MS = 100;
// long enough to reach the next number without the note closing in between
const HOVER_CLOSE_MS = 300;

const props = defineProps<{
  view: AboutRoomView;
  // the version to save, picked while Off plays. The server sends the graphs of the last one played
  picked?: RoomCorrectionVariant | null;
  // a new version is being designed, the graphs show the last one meanwhile
  busy?: boolean;
}>();

const after = ref(false);
const hovered = ref<number | null>(null);
const pinned = ref<number | null>(null);
// a note pinned open comes back once the mouse leaves the number it hovers
const openNote = computed(() => hovered.value ?? pinned.value);

const findings = computed(() => roomFindings(props.view));
const responseFindings = computed(() =>
  findings.value.filter((finding) => finding.chart === "response"),
);
const echoFindings = computed(() =>
  findings.value.filter((finding) => finding.chart === "early"),
);
const unchanged = computed(() => unchangedRanges(props.view.summary));
const earlySound = computed(() => {
  const value = props.view.earlySound;
  return value && Object.keys(value).length ? value : null;
});
const also = computed(() => alsoFound(props.view));

// tapping anywhere but a finding closes the one tapped open, scrolling to its note does not.
// Before and After keep it open, to compare what it says
useEventListener(window, "pointerup", (event) => {
  const target = event.target as Element | null;
  if (!target?.closest?.("[data-finding], [data-keeps-note]")) {
    pinned.value = null;
  }
});

const pointedAt = ref<number | null>(null);
const { start: followPointer, stop: ignorePointer } = useTimeoutFn(
  () => {
    hovered.value = pointedAt.value;
  },
  () => (pointedAt.value === null ? HOVER_CLOSE_MS : HOVER_OPEN_MS),
  { immediate: false },
);

function hover(number: number | null) {
  pointedAt.value = number;
  followPointer();
}

function pin(number: number) {
  ignorePointer();
  hovered.value = null;
  pinned.value = pinned.value === number ? null : number;
}
</script>
