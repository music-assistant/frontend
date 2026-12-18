<!--
  EQ bars popout for the player overflow menus: per-player on/off switch plus
  the shared blur and opacity sliders; persisted as user preferences. The bars
  follow the theme colors, so there is no palette or preset control here.
-->
<template>
  <div
    class="flex min-w-[260px] flex-col gap-2 px-2 py-1.5 text-sm"
    @pointerdown.stop
    @click.stop
  >
    <div class="flex items-center gap-3">
      <AudioWaveform
        :size="20"
        class="shrink-0"
        :fill="enabledPref ? 'currentColor' : 'none'"
      />
      <span class="flex-1">{{ $t("eq_bars.enabled") }}</span>
      <Switch :model-value="enabledPref" @update:model-value="toggleEqBars" />
    </div>
    <VisualizerMenuSliderRow
      :icon="Focus"
      :value="blurPref"
      :default-value="VISUALIZER_BLUR_DEFAULT"
      :min="0"
      :max="30"
      :step="1"
      unit="px"
      @commit="(v) => setPreference('visualizer_blur', v)"
    />
    <VisualizerMenuSliderRow
      :icon="Contrast"
      :value="opacityPref"
      :default-value="VISUALIZER_OPACITY_DEFAULT"
      :min="10"
      :max="100"
      :step="5"
      unit="%"
      @commit="(v) => setPreference('visualizer_opacity', v)"
    />
  </div>
</template>

<script setup lang="ts">
import { AudioWaveform, Contrast, Focus } from "@lucide/vue";
import { Switch } from "@/components/ui/switch";
import { useUserPreferences } from "@/composables/userPreferences";
import {
  VISUALIZER_BLUR_DEFAULT,
  VISUALIZER_OPACITY_DEFAULT,
} from "@/composables/visualizer/state";
import { useVisualizer } from "@/composables/visualizer/useVisualizer";
import { store } from "@/plugins/store";
import VisualizerMenuSliderRow from "./VisualizerMenuSliderRow.vue";

const props = defineProps<{
  // player whose on/off switch this controls; defaults to the active player
  playerId?: string;
}>();

const { getPreference, setPreference } = useUserPreferences();
const { eqBarsEnabledPref: enabledPref, toggleEqBars } = useVisualizer(
  () => props.playerId || store.activePlayer?.player_id,
);
const blurPref = getPreference("visualizer_blur", VISUALIZER_BLUR_DEFAULT);
const opacityPref = getPreference(
  "visualizer_opacity",
  VISUALIZER_OPACITY_DEFAULT,
);
</script>
