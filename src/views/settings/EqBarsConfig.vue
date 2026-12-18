<!--
  EQ bars visualizer page, reached from the Plugins section in the sidebar.

  Holds the per-user EQ bars preferences (on/off, blur, opacity); changes
  apply immediately without a reload. The bars follow the theme colors, so
  there are no palette or preset settings here.
-->
<template>
  <div class="flex flex-col gap-6 p-6 max-md:gap-5 max-md:px-3 max-md:py-4">
    <Card>
      <CardHeader>
        <div class="flex items-center gap-4">
          <div
            class="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10"
          >
            <AudioWaveform class="size-6 text-primary" />
          </div>
          <div>
            <CardTitle>{{ $t("eq_bars.title") }}</CardTitle>
            <CardDescription>
              {{ $t("settings.eq_bars_description") }}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
    </Card>

    <Card v-if="!providerAvailable">
      <CardContent class="text-sm">
        {{ $t("eq_bars.provider_missing") }}
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <div class="flex items-center gap-2">
          <SlidersHorizontal class="size-4 text-primary" />
          <CardTitle>{{ $t("visualizer.section_general") }}</CardTitle>
        </div>
      </CardHeader>
      <CardContent class="space-y-5">
        <div class="flex items-center justify-between gap-6">
          <div class="min-w-0">
            <div class="font-medium">
              {{ $t("settings.eq_bars_enabled.label") }}
            </div>
            <div class="text-sm text-muted-foreground">
              {{ $t("settings.eq_bars_enabled.description") }}
            </div>
          </div>
          <Switch
            :model-value="enabledPref"
            :aria-label="$t('settings.eq_bars_enabled.label')"
            @update:model-value="toggleEnabled"
          />
        </div>

        <VisualizerSliderRow
          :value="opacityPref"
          :default-value="VISUALIZER_OPACITY_DEFAULT"
          :label="$t('settings.visualizer_opacity.label')"
          :description="$t('settings.visualizer_opacity.description')"
          :min="10"
          :max="100"
          :step="5"
          unit="%"
          @commit="(v) => setPref('visualizer_opacity', v)"
        />

        <VisualizerSliderRow
          :value="blurPref"
          :default-value="VISUALIZER_BLUR_DEFAULT"
          :label="$t('settings.visualizer_blur.label')"
          :description="$t('settings.visualizer_blur.description')"
          :min="0"
          :max="30"
          :step="1"
          unit="px"
          @commit="(v) => setPref('visualizer_blur', v)"
        />
      </CardContent>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AudioWaveform, SlidersHorizontal } from "@lucide/vue";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useUserPreferences } from "@/composables/userPreferences";
import {
  VISUALIZER_BLUR_DEFAULT,
  VISUALIZER_OPACITY_DEFAULT,
} from "@/composables/visualizer/state";
import { eqBarsEnabledForPlayer } from "@/composables/visualizer/useVisualizer";
import { eqBarsProviderAvailable } from "@/plugins/eqbars-relay";
import VisualizerSliderRow from "./VisualizerSliderRow.vue";

const { getPreference, setPreference } = useUserPreferences();
const enabledPref = computed(() => eqBarsEnabledForPlayer());
const opacityPref = getPreference(
  "visualizer_opacity",
  VISUALIZER_OPACITY_DEFAULT,
);
const blurPref = getPreference("visualizer_blur", VISUALIZER_BLUR_DEFAULT);
const providerAvailable = computed(() => eqBarsProviderAvailable());

const setPref = (key: string, value: unknown) => {
  void setPreference(key, value);
};

// Both visualizers share the same layer, so turning EQ bars on clears the
// MilkDrop default switch, matching the player-menu toggles.
const toggleEnabled = (v: boolean) => {
  setPref("eq_bars_enabled", v);
  if (v) setPref("visualizer_enabled", false);
};
</script>
