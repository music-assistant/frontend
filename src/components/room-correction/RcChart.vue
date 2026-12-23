<template>
  <div class="grid min-w-0 gap-1">
    <span class="text-[11px] text-muted-foreground" aria-hidden="true">
      {{ unit }}
    </span>
    <div ref="plot" class="relative min-w-0">
      <ChartContainer
        :config="{}"
        role="img"
        :aria-label="label"
        class="aspect-auto"
        :style="{ height: `${height}px` }"
      >
        <VisXYContainer
          :x-scale="xScale"
          :y-scale="yScale"
          :x-domain="xDomain"
          :y-domain="yDomain"
          :margin="MARGIN"
          :auto-margin="false"
          :duration="reducedMotion === 'reduce' ? 0 : ANIMATION_MS"
          :on-render-complete="() => drawn++"
        >
          <VisPlotband
            v-for="zone in zones"
            :key="zone[0]"
            axis="x"
            :from="zone[0]"
            :to="zone[1]"
            color="var(--muted)"
          />
          <VisAxis
            type="x"
            :tick-values="xTicks"
            :tick-format="formatX"
            :grid-line="false"
            :domain-line="false"
            :tick-line="false"
          />
          <VisAxis
            type="y"
            :tick-values="yTicks"
            :tick-format="formatY"
            :domain-line="false"
            :tick-line="false"
          />
          <VisLine
            :data="points"
            :x="xOf"
            :y="valuesOf"
            :color="colors"
            :line-dash-array="dashOf"
            :line-width="2"
          />
          <VisScatter
            :data="markers"
            :x="(marker: ChartMarker) => marker.x"
            :y="markerY"
            :size="MARKER_PX"
            color="var(--foreground)"
            stroke-color="var(--background)"
            :stroke-width="2"
            :label="(marker: ChartMarker) => String(marker.finding.number)"
            label-position="center"
            label-color="var(--background)"
            cursor="pointer"
            :events="markerEvents"
            :attributes="MARKER_ATTRIBUTES"
          />
        </VisXYContainer>
      </ChartContainer>
      <RcFindingNote
        v-if="note"
        :finding="note.marker.finding"
        :title="note.marker.title"
        :text="note.marker.text"
        :place="note.place"
      />
    </div>
    <span class="sr-only" aria-live="polite">{{ spokenNote }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from "vue";
import { useElementSize, usePreferredReducedMotion } from "@vueuse/core";
import { Scale, Scatter } from "@unovis/ts";
import {
  VisAxis,
  VisLine,
  VisPlotband,
  VisScatter,
  VisXYContainer,
} from "@unovis/vue";
import { ChartContainer } from "@/components/ui/chart";
import {
  channelColor,
  channelDash,
  type RoomFinding,
} from "@/helpers/about_room";
import RcFindingNote from "./RcFindingNote.vue";

export interface ChartPoint {
  x: number;
  // per speaker
  values: Record<string, number>;
}

export interface ChartMarker {
  finding: RoomFinding;
  x: number;
  // the curve's value the marker sits above
  y: number;
  title: string;
  text: string;
}

const MARGIN = { left: 38, right: 18, top: 16, bottom: 26 };
const ANIMATION_MS = 450;
const MARKER_PX = 20;
const MARKER_ABOVE_PX = 16;
// the page closes an open note on a tap outside every [data-finding] element, so the markers carry it too
const MARKER_ATTRIBUTES = {
  [Scatter.selectors.point]: { "data-finding": "" },
};

const props = defineProps<{
  label: string;
  unit: string;
  height: number;
  log?: boolean;
  channels: string[];
  points: ChartPoint[];
  xDomain: [number, number];
  yDomain: [number, number];
  xTicks: number[];
  yTicks: number[];
  formatX: (x: number) => string;
  formatY: (y: number) => string;
  zones?: [number, number][];
  markers: ChartMarker[];
  openNote: number | null;
}>();
const emit = defineEmits<{
  hover: [number | null];
  pin: [number];
}>();

const reducedMotion = usePreferredReducedMotion();
// the chart sets the ranges of these scales, which places the notes
const xScale = props.log ? Scale.scaleLog() : Scale.scaleLinear();
const yScale = Scale.scaleLinear();
const { width } = useElementSize(useTemplateRef("plot"));
// counts the chart's renders, as each can move the ranges
const drawn = ref(0);

const colors = computed(() => props.channels.map(channelColor));
const dashOf = (_: ChartPoint[], index: number) =>
  channelDash(props.channels[index]);
const xOf = (point: ChartPoint) => point.x;
const valuesOf = computed(() =>
  props.channels.map((channel) => (point: ChartPoint) => point.values[channel]),
);

function markerY(marker: ChartMarker) {
  const [low, high] = props.yDomain;
  const perPx = (high - low) / (props.height - MARGIN.top - MARGIN.bottom);
  return Math.min(
    high - (MARKER_PX / 2) * perPx,
    marker.y + MARKER_ABOVE_PX * perPx,
  );
}

const markerEvents = {
  [Scatter.selectors.point]: {
    mouseenter: (marker: ChartMarker) => emit("hover", marker.finding.number),
    mouseleave: () => emit("hover", null),
    click: (marker: ChartMarker) => emit("pin", marker.finding.number),
  },
};

const note = computed(() => {
  void drawn.value;
  const marker = props.markers.find(
    (item) => item.finding.number === props.openNote,
  );
  if (!marker || !width.value) return null;
  return {
    marker,
    place: {
      left: ((MARGIN.left + xScale(marker.x)) / width.value) * 100,
      y: MARGIN.top + yScale(markerY(marker)),
      plotBottom: props.height - MARGIN.bottom,
    },
  };
});

// a note opened by a button under the graph is far from it for a screen reader
const spokenNote = computed(() => {
  const marker = props.markers.find(
    (item) => item.finding.number === props.openNote,
  );
  return marker
    ? `${marker.title}. ${marker.text} ${marker.finding.status}`
    : "";
});
</script>
