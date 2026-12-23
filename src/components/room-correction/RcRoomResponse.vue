<template>
  <RcChart
    data-testid="room-response"
    :label="label"
    :unit="$t('room_correction.about.response.axis')"
    :height="270"
    log
    :channels="Object.keys(curves)"
    :points="points"
    :x-domain="[MIN_HZ, MAX_HZ]"
    :y-domain="yDomain"
    :x-ticks="narrow ? [100, 1000, 10000] : X_TICKS"
    :y-ticks="yTicks"
    :format-x="formatFrequency"
    :format-y="signedDb"
    :zones="zones"
    :markers="markers"
    :open-note="openNote"
    @hover="(number) => emit('hover', number)"
    @pin="(number) => emit('pin', number)"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useMediaQuery } from "@vueuse/core";
import type {
  FrequencyRange,
  RoomCorrectionAboutRoom,
} from "@/composables/room-correction/types";
import { centeredCurves, type RoomFinding } from "@/helpers/about_room";
import { formatFrequency, signedDb } from "@/helpers/room_correction";
import { speakerName } from "@/helpers/room_correction_measuring";
import { $t } from "@/plugins/i18n";
import RcChart, { type ChartMarker, type ChartPoint } from "./RcChart.vue";

const MIN_HZ = 30;
const MAX_HZ = 20000;
const X_TICKS = [50, 100, 200, 500, 1000, 2000, 5000, 10000];

const props = defineProps<{
  room: RoomCorrectionAboutRoom;
  // measured at one seat, not at spots around the room
  seat: boolean;
  // left as it is by the correction
  unchanged: FrequencyRange[];
  findings: RoomFinding[];
  // shows the room as expected after the correction
  after: boolean;
  openNote: number | null;
}>();
const emit = defineEmits<{
  hover: [number | null];
  pin: [number];
}>();

const narrow = useMediaQuery("(max-width: 640px)");
const curves = computed(() => centeredCurves(props.room));
const points = computed<ChartPoint[]>(() =>
  props.room.freq_hz
    .map((freq, index) => ({
      x: freq,
      values: Object.fromEntries(
        Object.entries(curves.value).map(([channel, curve]) => [
          channel,
          (props.after ? curve.after : curve.before)[index],
        ]),
      ),
    }))
    .filter((point) => isDrawn(point.x)),
);

const label = computed(() =>
  $t(`room_correction.about.response.label${props.seat ? "" : "_room"}`, {
    state: $t(
      `room_correction.about.response.${props.after ? "after" : "before"}`,
    ),
    levels: Object.keys(curves.value)
      .map((channel) => {
        const levels = points.value.map((point) => point.values[channel]);
        return $t("room_correction.about.response.levels", {
          speaker: speakerName(channel),
          low: signedDb(Math.min(...levels)),
          high: signedDb(Math.max(...levels)),
        });
      })
      .join(", "),
  }),
);

// both states share one scale, so the axis stays put when they switch
const yDomain = computed<[number, number]>(() => {
  const values = Object.values(curves.value)
    .flatMap((curve) => [curve.before, curve.after])
    .flatMap((levels) =>
      levels.filter((_, index) => isDrawn(props.room.freq_hz[index])),
    );
  return [
    Math.max(-40, Math.floor(Math.min(...values, -10) / 10) * 10),
    Math.min(40, Math.ceil(Math.max(...values, 10) / 10) * 10),
  ];
});
const yTicks = computed(() => {
  const ticks: number[] = [];
  for (let tick = yDomain.value[0]; tick <= yDomain.value[1]; tick += 10) {
    ticks.push(tick);
  }
  return ticks;
});

const zones = computed(() =>
  props.unchanged
    .map((range): [number, number] => [
      Math.max(MIN_HZ, range[0]),
      Math.min(MAX_HZ, range[1]),
    ])
    .filter(([from, to]) => to > from),
);

const markers = computed<ChartMarker[]>(() =>
  points.value.length
    ? props.findings.map((finding) => {
        const point = nearestPoint(finding.at);
        const channels = finding.channels.filter(
          (item) => item in point.values,
        );
        return {
          finding,
          x: point.x,
          y: Math.max(
            ...(channels.length ? channels : Object.keys(point.values)).map(
              (channel) => point.values[channel],
            ),
          ),
          title: props.after ? finding.titleAfter : finding.title,
          text: props.after ? finding.textAfter : finding.text,
        };
      })
    : [],
);

function isDrawn(freq: number): boolean {
  return freq >= MIN_HZ && freq <= MAX_HZ;
}

function nearestPoint(freq: number) {
  return points.value.reduce((best, point) =>
    Math.abs(Math.log(point.x / freq)) < Math.abs(Math.log(best.x / freq))
      ? point
      : best,
  );
}
</script>
