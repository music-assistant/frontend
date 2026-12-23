<template>
  <RcChart
    data-testid="early-sound"
    :label="label"
    :unit="$t('room_correction.about.early.axis')"
    :height="250"
    :channels="Object.keys(earlySound)"
    :points="points"
    :x-domain="[0, MAX_MS]"
    :y-domain="[FLOOR_DB, 0]"
    :x-ticks="narrow ? [0, 10, 20] : [0, 4, 8, 12, 16, 20]"
    :y-ticks="[-40, -30, -20, -10, 0]"
    :format-x="
      (ms) =>
        ms
          ? $t('room_correction.about.early.ms', { ms })
          : $t('room_correction.about.early.direct')
    "
    :format-y="String"
    :markers="markers"
    :open-note="openNote"
    @hover="(number) => emit('hover', number)"
    @pin="(number) => emit('pin', number)"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useMediaQuery } from "@vueuse/core";
import type { RoomCorrectionEarlySound } from "@/composables/room-correction/types";
import type { RoomFinding } from "@/helpers/about_room";
import { $t } from "@/plugins/i18n";
import RcChart, { type ChartMarker, type ChartPoint } from "./RcChart.vue";

// the server finds reflections up to 20 ms after the direct sound
const MAX_MS = 20;
const FLOOR_DB = -40;

const props = defineProps<{
  earlySound: Record<string, RoomCorrectionEarlySound>;
  // measured at one seat, not at spots around the room
  seat: boolean;
  findings: RoomFinding[];
  openNote: number | null;
}>();
const emit = defineEmits<{
  hover: [number | null];
  pin: [number];
}>();

const narrow = useMediaQuery("(max-width: 640px)");

const label = computed(() =>
  [
    $t(`room_correction.about.early.label${props.seat ? "" : "_room"}`),
    ...props.findings.map((finding) => finding.label),
  ].join(". "),
);

// the speakers share the time steps of their curves
const points = computed<ChartPoint[]>(() => {
  const curves = Object.entries(props.earlySound);
  return (curves[0]?.[1].ms ?? [])
    .map((ms, index) => ({
      x: ms,
      values: Object.fromEntries(
        curves.map(([channel, curve]) => [
          channel,
          Math.max(FLOOR_DB, Math.min(0, curve.db[index])),
        ]),
      ),
    }))
    .filter((point) => point.x <= MAX_MS);
});

const markers = computed<ChartMarker[]>(() =>
  points.value.length
    ? props.findings
        .filter((finding) => finding.at <= MAX_MS)
        .map((finding) => {
          const point = points.value.reduce((best, item) =>
            Math.abs(item.x - finding.at) < Math.abs(best.x - finding.at)
              ? item
              : best,
          );
          const channels = finding.channels.filter(
            (item) => item in point.values,
          );
          return {
            finding,
            x: finding.at,
            y: Math.max(
              ...(channels.length ? channels : Object.keys(point.values)).map(
                (channel) => point.values[channel],
              ),
            ),
            title: finding.title,
            text: finding.text,
          };
        })
    : [],
);
</script>
