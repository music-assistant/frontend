<template>
  <component
    :is="as"
    :class="
      cn(
        'flex min-h-14 min-w-0 items-center gap-2.5 rounded-(--radius-xl) border px-3 py-2 text-left transition-colors',
        TONE_CLASS[tone],
        props.class,
      )
    "
  >
    <slot name="leading" />
    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="flex min-w-0 flex-wrap items-center gap-x-1.5">
        <span
          class="min-w-0 text-sm font-medium break-words"
          :class="{ 'text-muted-foreground': dimmed }"
        >
          {{ name }}
        </span>
        <PlayerDeviceBadge v-if="thisDevice" label />
      </span>
      <span
        v-if="$slots.status"
        class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-normal text-muted-foreground"
      >
        <slot name="status" />
      </span>
    </span>
    <slot name="trailing" />
  </component>
</template>

<script setup lang="ts">
import PlayerDeviceBadge from "@/components/PlayerDeviceBadge.vue";
import { isBuiltinPlayer } from "@/helpers/players";
import { cn } from "@/lib/utils";
import { api } from "@/plugins/api";
import { computed, type HTMLAttributes } from "vue";

/** How strongly a tile stands out: `active` is also tinted. */
export type SpeakerTileTone = "neutral" | "emphasis" | "active";

// a ring, because Vuetify's own .border class decides the border colour
const TONE_CLASS: Record<SpeakerTileTone, string> = {
  neutral: "",
  emphasis: "ring-1 ring-primary",
  active: "bg-primary/10 ring-1 ring-primary",
};

const props = withDefaults(
  defineProps<{
    playerId: string;
    name: string;
    /** The element to render, such as `label`, `button` or `li`. */
    as?: string;
    tone?: SpeakerTileTone;
    /** Greys the name, for a speaker that cannot be used right now. */
    dimmed?: boolean;
    class?: HTMLAttributes["class"];
  }>(),
  { as: "div", tone: "neutral", dimmed: false, class: undefined },
);

// the speaker of this browser, marked like on the players page
const thisDevice = computed(() => {
  const player = api.players[props.playerId];
  return player ? isBuiltinPlayer(player) : false;
});
</script>
