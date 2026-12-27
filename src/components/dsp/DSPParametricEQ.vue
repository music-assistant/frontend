<template>
  <div class="p-2">
    <div class="flex flex-wrap items-center justify-end gap-2 pr-2">
      <!-- Multichannel options -->
      <Button
        v-if="!showMultiChannelControls"
        variant="outline"
        :class="eqActionClass"
        @click="showMultiChannelControls = true"
      >
        <Speaker />
        {{ $t("settings.dsp.parametric_eq.show_multichannel_controls") }}
      </Button>
      <!-- Channel selector + collapse button wrap together as one unit, 18rem
           wide where the row has room and narrower where it has not. -->
      <div
        v-else
        class="eq-channel flex min-w-0 max-w-full shrink basis-72 items-center gap-1"
      >
        <!-- Collapse back to the single-channel button. Only offered while no
             per-channel data exists; adding any L/R band re-locks the dropdown. -->
        <Button
          v-if="!isMultiChannel"
          variant="ghost"
          size="icon-sm"
          :aria-label="
            $t('settings.dsp.parametric_eq.disable_multichannel_controls')
          "
          @click="disableMultiChannel"
        >
          <X />
        </Button>
        <Select
          :model-value="editedChannel"
          @update:model-value="setEditedChannel"
        >
          <SelectTrigger
            :aria-label="$t('settings.dsp.parametric_eq.edited_channel')"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="channel in channelTypes"
              :key="channel.value"
              :value="channel.value"
            >
              {{ channel.title }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <!-- Import/Export Buttons to Load/Save Equalizer APO Settings -->
      <Button
        variant="outline"
        :class="eqActionClass"
        @click="openApoFileImport"
      >
        <Upload />
        {{ $t("settings.dsp.parametric_eq.import_apo") }}
      </Button>

      <Button
        variant="outline"
        :class="eqActionClass"
        @click="exportApoSettings"
      >
        <Download />
        {{ $t("settings.dsp.parametric_eq.export_apo") }}
      </Button>

      <input
        ref="fileInputRef"
        type="file"
        accept=".txt"
        class="hidden"
        :aria-label="$t('tooltip.import_file')"
        @change="handleApoUpload"
      />
    </div>

    <!-- Frequency Response Graph -->
    <div ref="graphContainer" class="graph-container md:min-h-48">
      <canvas ref="canvas" class="frequency-graph"></canvas>
    </div>

    <!-- Band Selection with Visual Indicators -->
    <div class="flex flex-wrap gap-2 border-y border-border p-2">
      <Button
        :variant="selectedBandIndex === -1 ? 'default' : 'secondary'"
        size="sm"
        :aria-pressed="selectedBandIndex === -1"
        @click="selectedBandIndex = -1"
      >
        {{ $t("settings.dsp.parametric_eq.preamp", { index: 100 }) }}
      </Button>
      <Button
        v-for="(band, index) in peq.bands"
        :key="index"
        :variant="selectedBandIndex === index ? 'default' : 'secondary'"
        size="sm"
        :aria-pressed="selectedBandIndex === index"
        :class="{
          // Disabled or not show in the selected (graphed) channel
          'opacity-50': !band.enabled,
        }"
        @click="selectedBandIndex = index"
      >
        {{
          band.channel === AudioChannel.ALL
            ? $t("settings.dsp.parametric_eq.band", { index: index + 1 })
            : $t("settings.dsp.parametric_eq.band_channel", {
                index: index + 1,
                // Just uses `L` or `R` to save some space
                channel: $t(channelCompactLabelKey(band.channel)),
              })
        }}
      </Button>
      <Button variant="outline" size="sm" @click="addBand">
        <Plus />
        {{
          editedChannel === AudioChannel.ALL
            ? $t("settings.dsp.parametric_eq.add_band")
            : $t("settings.dsp.parametric_eq.add_band_channel", {
                channel: $t(channelLabelKey(editedChannel)),
              })
        }}
      </Button>
    </div>
    <!-- Filter Controls -->
    <div v-if="selectedBandIndex === -1">
      <DSPSlider v-model="preamp" type="gain" />
      <DSPSlider
        v-if="editedChannel !== AudioChannel.ALL"
        v-model="channelPreamp"
        :type="{
          min: -15,
          max: 15,
          step: 0.1,
          label: $t('settings.dsp.parametric_eq.per_channel_preamp', {
            channel: $t(channelLabelKey(editedChannel)),
          }),
          unit: 'dB',
          is_log: false,
        }"
      />
    </div>

    <!-- Band Controls Card -->
    <template v-if="selectedBand">
      <!-- Band Header -->
      <div class="flex flex-wrap items-center gap-3 p-4">
        <Switch id="eq-band-enabled" v-model="selectedBand.enabled" />
        <Label for="eq-band-enabled" class="min-w-0">
          {{ $t("settings.dsp.parametric_eq.enable_band") }}
        </Label>
        <Button
          variant="destructive"
          class="ml-auto min-w-0 max-w-full shrink whitespace-normal"
          @click="removeBand(selectedBandIndex)"
        >
          <Trash2 />
          {{ $t("settings.dsp.parametric_eq.delete_band") }}
        </Button>
      </div>

      <!-- Filter Controls -->
      <div class="grid gap-2 px-4 pb-4">
        <Label for="eq-band-type">
          {{ $t("settings.dsp.parametric_eq.filter_type") }}
        </Label>
        <Select
          :model-value="selectedBand.type"
          @update:model-value="setBandType"
        >
          <SelectTrigger
            id="eq-band-type"
            class="w-full"
            :aria-describedby="showLfeHelp ? 'eq-band-lfe-help' : undefined"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="type in filterTypes"
              :key="type.value"
              :value="type.value"
            >
              {{ type.title }}
            </SelectItem>
          </SelectContent>
        </Select>
        <p
          v-if="showLfeHelp"
          id="eq-band-lfe-help"
          class="text-sm text-muted-foreground"
        >
          {{ $t("settings.dsp.high_low_pass.channel_lfe_help") }}
        </p>
      </div>

      <DSPSlider v-model="selectedBand.frequency" type="frequency" />

      <DSPSlider
        v-if="showGainParameter(selectedBand.type)"
        v-model="selectedBand.gain"
        type="gain"
      />

      <DSPSlider v-model="selectedBand.q" type="q" />

      <div v-if="showMultiChannelControls" class="grid gap-2 p-4">
        <Label for="eq-band-channel">
          {{ $t("settings.dsp.parametric_eq.channel") }}
        </Label>
        <Select
          :model-value="selectedBand.channel"
          @update:model-value="setBandChannel"
        >
          <SelectTrigger id="eq-band-channel" class="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="channel in bandChannelTypes"
              :key="channel.value"
              :value="channel.value"
              :disabled="channel.value === AudioChannel.UNKNOWN"
            >
              {{ channel.title }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </template>

    <DSPHelp :text="$t('settings.dsp.parametric_eq.help')" />
  </div>
</template>
<script setup lang="ts">
import {
  ref,
  onMounted,
  watch,
  computed,
  nextTick,
  toRaw,
  watchEffect,
} from "vue";
import {
  ParametricEQBand,
  ParametricEQBandType,
  AudioChannel,
  ParametricEQFilter,
} from "@/plugins/api/interfaces";
import {
  apoChannelName,
  apoLineChannels,
  apoLineSaysAll,
  apoNamesSurroundPair,
  channelCompactLabelKey,
  channelLabelKey,
  channelsIncludingStored,
} from "@/helpers/dspChannels";
import DSPSlider from "./DSPSlider.vue";
import DSPHelp from "./DSPHelp.vue";
import { $t } from "@/plugins/i18n";
import { useMutationObserver } from "@vueuse/core";
import { toast } from "vue-sonner";
import { Download, Plus, Speaker, Trash2, Upload, X } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const props = defineProps<{
  // the speakers of the player
  speakers: AudioChannel[];
}>();

const apoToBandType: Record<string, ParametricEQBandType> = {
  PK: ParametricEQBandType.PEAK,
  PEQ: ParametricEQBandType.PEAK,
  HP: ParametricEQBandType.HIGH_PASS,
  HPQ: ParametricEQBandType.HIGH_PASS,
  LP: ParametricEQBandType.LOW_PASS,
  LPQ: ParametricEQBandType.LOW_PASS,
  LS: ParametricEQBandType.LOW_SHELF,
  HS: ParametricEQBandType.HIGH_SHELF,
  NO: ParametricEQBandType.NOTCH,
  // Currently not supported are:
  // Modal, BP, LSC x dB, HS x dB, AP, LS with dB slope, HS with dB slope
  // and any other non Parametric EQ types
};

const bandTypeToApo: Record<ParametricEQBandType, string> = {
  [ParametricEQBandType.PEAK]: "PK",
  [ParametricEQBandType.HIGH_PASS]: "HP",
  [ParametricEQBandType.LOW_PASS]: "LP",
  [ParametricEQBandType.LOW_SHELF]: "LS",
  [ParametricEQBandType.HIGH_SHELF]: "HS",
  [ParametricEQBandType.NOTCH]: "NO",
};

// Override Button's shrink-0 and whitespace-nowrap so the actions can fit a
// narrow column instead of spilling out of it.
const eqActionClass =
  "h-auto min-h-9 min-w-0 max-w-full shrink whitespace-normal text-[0.8125rem] tracking-[0.02em]";

// an unknown speaker is no target: the server refuses a trim on it
const channelTypes = computed(() =>
  channelsIncludingStored(
    [AudioChannel.ALL, ...props.speakers],
    storedChannels.value,
  )
    .filter((channel) => channel !== AudioChannel.UNKNOWN)
    .map((channel) => ({
      title: $t(channelLabelKey(channel)),
      value: channel,
    })),
);

// a band stored on an unknown speaker keeps its label until it is moved to a speaker
const bandChannelTypes = computed(() =>
  selectedBand.value?.channel === AudioChannel.UNKNOWN
    ? [
        ...channelTypes.value,
        {
          title: $t(channelLabelKey(AudioChannel.UNKNOWN)),
          value: AudioChannel.UNKNOWN,
        },
      ]
    : channelTypes.value,
);

const importApoSettings = (content: string) => {
  const filters = [];
  const lines = content.split("\n");
  const bands: ParametricEQBand[] = [];
  let usesChannelField = false;
  let readPreamp = false;
  let readGlobalPreamp = false;
  const importPreamp: Partial<Record<AudioChannel, number>> = {};

  // Default to all channels
  let currentChannels = [AudioChannel.ALL];
  const rearPairIsSurround = !apoNamesSurroundPair(lines);
  // a high or low pass on a line that names every speaker plays on the LFE too, unlike one on all
  const everySpeakerPassBands = new Set<ParametricEQBand>();
  let namesEverySpeaker = false;

  for (const line of lines) {
    if (line.startsWith("Channel:")) {
      // Parse channel selection
      const channelLine = line.slice("Channel:".length);
      currentChannels = apoLineChannels(
        channelLine,
        props.speakers,
        rearPairIsSurround,
      );
      namesEverySpeaker =
        props.speakers.includes(AudioChannel.LFE) &&
        currentChannels[0] === AudioChannel.ALL &&
        !apoLineSaysAll(channelLine);
      for (const channel of currentChannels) {
        if (channel !== AudioChannel.ALL) usesChannelField = true;
        if (!importPreamp[channel]) {
          importPreamp[channel] = 0; // So we know the config specified this channel
        }
      }
    } else if (line.startsWith("Filter")) {
      // Parses filter settings from REW or Equalizer APO text format.
      // Syntax of APO (from https://sourceforge.net/p/equalizerapo/wiki/Configuration%20reference/):
      // Filter <n>: ON <Type> Fc <Frequency> Hz Gain <Gain value> dB Q <Q value>
      // Filter <n>: ON <Type> Fc <Frequency> Hz Gain <Gain value> dB BW Oct <Bandwidth value>
      // Matches patterns like:
      // - "Filter 1: ON PK Fc 29.15 Hz Gain -9.60 dB Q 1.007" (REW)
      // - "Filter: ON PK 29.15 Hz -9.60 dB 1.007" (EQ APO)
      const match = line.match(
        /Filter(?:\s+\d+)?:\s+(ON|OFF)\s+(\w+)\s+(?:Fc\s+)?(\d+\.?\d*)\s*(?:Hz)?\s+(?:Gain\s+)?(-?\d+\.?\d*)\s+dB\s+(?:(?:Q\s+)?(\d+\.?\d*)|(?:BW\s+Oct\s+)(\d+\.?\d*))/,
      );

      if (match) {
        const [_, enabled, type, frequency, gain, q, bw] = match;
        // Convert BW to Q if BW is present
        const finalQ = bw ? bandwidthToQ(parseFloat(bw)) : parseFloat(q);
        if (type !== "None") {
          // one band per speaker the section names
          for (const channel of currentChannels) {
            const band = {
              frequency: parseFloat(frequency),
              gain: parseFloat(gain),
              q: finalQ,
              type: apoToBandType[type] || ParametricEQBandType.PEAK,
              enabled: enabled === "ON",
              channel,
            };
            bands.push(band);
            if (
              namesEverySpeaker &&
              !allChannelsBandPlaysOn(band, AudioChannel.LFE)
            )
              everySpeakerPassBands.add(band);
          }
        }
      }
    } else if (line.startsWith("Preamp")) {
      const match = line.match(/Preamp:\s*(-?\d+\.?\d*)\s+dB/);
      if (match) {
        for (const channel of currentChannels) {
          importPreamp[channel] = parseFloat(match[1]);
          readPreamp = true;
          if (channel === AudioChannel.ALL) readGlobalPreamp = true;
        }
      }
    }
  }
  // a file with nothing this equalizer can play leaves it as it is
  if (!bands.length && !readPreamp) {
    toast.error($t("settings.dsp.parametric_eq.import_apo_empty"));
    return;
  }

  let existingBands: ParametricEQBand[];
  if (usesChannelField) {
    // Preserve existing bands for channels not in the import
    // So users with split channel presets can import them one after the other
    // regular presets without that will still clear everything
    // raw bands, since the page clones the config to save it and cannot clone a proxy
    existingBands = toRaw(peq.value.bands).filter((band) => {
      // Keep bands whose channel isn't in the imported content
      if (band.channel !== AudioChannel.ALL && band.channel in importPreamp)
        return false;
      return !bands.some(
        (newBand) =>
          newBand.channel === band.channel ||
          newBand.channel === AudioChannel.ALL ||
          band.channel === AudioChannel.ALL,
      );
    });
  } else if (editedChannel.value !== AudioChannel.ALL) {
    // This is a regular EQ preset that applies to all channels, but the user
    // selected the graph of a specific channel. We'll assume that they want
    // to import it to that channel only
    existingBands = toRaw(peq.value.bands).filter(
      // Remove bands that are made for the ALL, or the selected channel
      (band) =>
        band.channel !== AudioChannel.ALL &&
        band.channel !== editedChannel.value,
    );
    if (readGlobalPreamp) {
      // Move the global preamp to the selected channel only
      importPreamp[editedChannel.value] = importPreamp.ALL;
      readGlobalPreamp = false; // Leave the global preamp as it is
    }
    // Make all bands channel specific
    bands.forEach((band) => {
      band.channel = editedChannel.value;
    });
    everySpeakerPassBands.clear();
  } else {
    // All channels preset, applied to all channels
    // Clear all existing bands and preamps
    existingBands = [];
    peq.value.per_channel_preamp = {};
  }

  // Update the PEQ bands
  peq.value.bands = [
    ...existingBands,
    ...bands.flatMap((band) =>
      everySpeakerPassBands.has(band)
        ? props.speakers.map((channel) => ({ ...band, channel }))
        : [band],
    ),
  ];

  // update preamp if specified in import
  if (Object.keys(importPreamp).length > 0) {
    if (readGlobalPreamp) {
      peq.value.preamp = importPreamp.ALL!;
    }
    // But keep preamp of unaffected channels the same (if no preamp or band for that channel in the import)
    Object.entries(importPreamp).forEach(([channel, value]) => {
      if (channel === AudioChannel.ALL) return;
      peq.value.per_channel_preamp[channel as AudioChannel] = value;
    });
  } else {
    // Clear it otherwise
    peq.value.preamp = 0;
    peq.value.per_channel_preamp = {};
  }
  nextTick(() => {
    selectedBandIndex.value = -1;
  });
};

// Helper function to convert bandwidth to Q factor
function bandwidthToQ(bw: number): number {
  // from https://sengpielaudio.com/calculator-bandwidth.htm
  return Math.sqrt(Math.pow(2, bw)) / (Math.pow(2, bw) - 1);
}

const handleApoUpload = (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files[0]) {
    const file = input.files[0];
    const reader = new FileReader();

    reader.onload = (e) => {
      if (e.target?.result) {
        importApoSettings(e.target.result as string);
      }
    };

    reader.readAsText(file);
  }
};

const fileInputRef = ref<HTMLInputElement | null>(null);

const openApoFileImport = () => {
  fileInputRef.value?.click();
};

const exportApoSettings = () => {
  let content = "";

  // Add global preamp
  content += `Preamp: ${preamp.value.toFixed(2)} dB\n`;

  // Equalizer APO plays a band without a channel on the subwoofer too
  if (isMultiChannel.value || passBandSkipsLfe.value) {
    // Export bands by channel, each speaker of the player once; a stored speaker it lacks
    // keeps its settings here but plays nothing, so it gets no section
    for (const channel of props.speakers) {
      // Get channel name for comment
      const channelName =
        channelTypes.value.find((c) => c.value === channel)?.title || channel;
      content += `\n# ${channelName}\n`;
      content += `Channel: ${apoChannelName(channel)}\n`;

      // Add per-channel preamp if it exists
      if (peq.value.per_channel_preamp[channel] !== undefined) {
        content += `Preamp: ${peq.value.per_channel_preamp[channel].toFixed(2)} dB\n`;
      }

      // Add channel-specific bands and ALL bands
      let filterIndex = 1;
      peq.value.bands.forEach((band) => {
        if (band.channel === channel || allChannelsBandPlaysOn(band, channel)) {
          const apoType = bandTypeToApo[band.type];
          content += `Filter ${filterIndex++}: ${band.enabled ? "ON" : "OFF"} ${apoType} Fc ${band.frequency.toFixed(1)} Hz Gain ${band.gain.toFixed(2)} dB Q ${band.q.toFixed(3)}\n`;
        }
      });
    }
  } else {
    // Simple export (only ALL channel bands)
    peq.value.bands.forEach((band, index) => {
      const apoType = bandTypeToApo[band.type];
      content += `Filter ${index + 1}: ${band.enabled ? "ON" : "OFF"} ${apoType} Fc ${band.frequency.toFixed(1)} Hz Gain ${band.gain.toFixed(2)} dB Q ${band.q.toFixed(3)}\n`;
    });
  }

  const blob = new Blob([content], { type: "text/plain" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `music_assistant_eq_settings_${new Date().toISOString().split("T")[0]}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// a high or low pass on all channels leaves the LFE alone
const allChannelsBandPlaysOn = (
  band: ParametricEQBand,
  channel: AudioChannel,
) =>
  band.channel === AudioChannel.ALL &&
  !(
    channel === AudioChannel.LFE &&
    (band.type === ParametricEQBandType.HIGH_PASS ||
      band.type === ParametricEQBandType.LOW_PASS)
  );

const peq = defineModel<ParametricEQFilter>({ required: true });

// The canvas can't use CSS, so the theme tokens are resolved off the element
// itself and handed to the drawing functions.
type GraphColors = {
  curve: string;
  grid: string;
  label: string;
  isDark: boolean;
};

const graphColors = (element: HTMLElement): GraphColors => {
  const styles = getComputedStyle(element);
  const token = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;
  return {
    curve: token("--foreground", "#000"),
    grid: token("--border", "#666"),
    label: token("--muted-foreground", "#222"),
    // Band curves are a generated hue ramp rather than a token, so they still
    // need to know which way to lean.
    isDark: document.documentElement.classList.contains("dark"),
  };
};

const canvas = ref<HTMLCanvasElement | null>(null);
const graphContainer = ref<HTMLDivElement | null>(null);

const filterTypes = Object.values(ParametricEQBandType).map((value) => ({
  title: $t(`settings.dsp.parametric_eq.filter_types.${value}`),
  value: value,
}));

// Helper functions
const showGainParameter = (type: ParametricEQBandType) => {
  return ![
    ParametricEQBandType.HIGH_PASS,
    ParametricEQBandType.LOW_PASS,
    ParametricEQBandType.NOTCH,
  ].includes(type);
};

interface Viewport {
  width: number;
  height: number;
  min_gain: number;
  max_gain: number;
  min_freq: number;
  max_freq: number;
  padding_lr: number;
  padding_right: number;
  padding_tb: number;
}

const DISABLED_BAND_ALPHA = 0.35;
const DISABLED_BAND_DASH = [6, 4];

const viewport = ref<Viewport>({
  width: 0,
  height: 0,
  min_gain: -20,
  max_gain: 20,
  min_freq: 20,
  max_freq: 20000,
  padding_lr: 40,
  // Smaller inset on the right (no axis labels there) so the plot reaches the
  // right edge, aligning with the action button row above it
  padding_right: 8,
  padding_tb: 20,
});

// Graph drawing functions
const drawGraph = () => {
  if (!canvas.value || !graphContainer.value) return;
  const colors = graphColors(canvas.value);

  const ctx = canvas.value.getContext("2d");
  if (!ctx) return;

  // Set canvas size
  canvas.value.width = graphContainer.value.clientWidth * 2;
  canvas.value.height = graphContainer.value.clientHeight * 2;
  viewport.value.width = canvas.value.width / 2;
  viewport.value.height = canvas.value.height / 2;
  ctx.scale(2, 2); // For retina displays

  // Clear canvas
  ctx.clearRect(0, 0, canvas.value.width, canvas.value.height);

  // Draw frequency grid
  drawGrid(ctx, viewport.value, colors);

  const width = ctx.canvas.width / 2;
  const height = ctx.canvas.height / 2;

  // Function to draw a single band's response curve
  const drawBandResponse = (
    band: ParametricEQBand,
    index: number,
    ctx: CanvasRenderingContext2D,
  ) => {
    let color = `hsla(${(index * 360) / peq.value.bands.length}, 60%, ${colors.isDark ? 70 : 50}%, 0.5)`;

    ctx.beginPath();
    if (index === selectedBandIndex.value) {
      ctx.lineWidth = 5;
      color = `hsla(${(index * 360) / peq.value.bands.length}, 70%, ${colors.isDark ? 70 : 60}%, 1)`;
    } else {
      ctx.lineWidth = 2;
    }
    ctx.strokeStyle = color;
    // Switched-off bands stay visible but faded and dashed
    ctx.globalAlpha = band.enabled ? 1 : DISABLED_BAND_ALPHA;
    ctx.setLineDash(band.enabled ? [] : DISABLED_BAND_DASH);

    const frequencies = new Float32Array(width);
    for (let x = 0; x < width; x++) {
      frequencies[x] = xToFreq(x, viewport.value);
    }

    const magResponse = new Float32Array(width);
    const phaseResponse = new Float32Array(width);
    const filter = createBiquadFilter(audioContext, band);
    filter.getFrequencyResponse(frequencies, magResponse, phaseResponse);

    for (
      let x = viewport.value.padding_lr;
      x < width - viewport.value.padding_right;
      x++
    ) {
      const response = 20 * Math.log10(magResponse[x]);
      const y = gainToY(response, viewport.value);

      if (x === viewport.value.padding_lr) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }

    ctx.stroke();

    // Draw handle for the band
    const handleX = freqToX(band.frequency, viewport.value);
    const handleY = gainToY(band.gain, viewport.value);

    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(handleX, handleY, 6, 0, 2 * Math.PI);

    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    return { frequencies, magResponse };
  };

  // Function to draw the response curve for a channel
  const drawChannelResponse = (
    response: Float32Array,
    ctx: CanvasRenderingContext2D,
  ) => {
    ctx.lineWidth = 3;
    ctx.strokeStyle = colors.curve;

    ctx.beginPath();
    for (
      let x = viewport.value.padding_lr;
      x < width - viewport.value.padding_right;
      x++
    ) {
      const y = gainToY(response[x], viewport.value);

      if (x === viewport.value.padding_lr) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }

    ctx.stroke();
  };

  // Skip drawing the multi channel version if this a simple PEQ with only ALL channel filters
  // that all play on the LFE too

  if (
    editedChannel.value === AudioChannel.ALL &&
    (isMultiChannel.value || passBandSkipsLfe.value)
  ) {
    // Get all channels (excluding ALL)
    const channels = props.speakers;

    // Create a response array for each channel
    const channelResponses: Record<AudioChannel, Float32Array> = {} as Record<
      AudioChannel,
      Float32Array
    >;
    channels.forEach((channel) => {
      channelResponses[channel] = new Float32Array(width).fill(
        (peq.value.preamp ?? 0) + (peq.value.per_channel_preamp[channel] ?? 0),
      );
    });

    // Draw individual filter responses
    peq.value.bands.forEach((band, index) => {
      const { magResponse } = drawBandResponse(band, index, ctx);
      if (!band.enabled) return;

      // Add band response to appropriate channel(s)
      if (band.channel === AudioChannel.ALL) {
        // Add to every channel it plays on
        channels
          .filter((ch) => allChannelsBandPlaysOn(band, ch))
          .forEach((ch) => {
            for (let x = 0; x < width; x++) {
              channelResponses[ch][x] += 20 * Math.log10(magResponse[x]);
            }
          });
      } else if (channelResponses[band.channel]) {
        // Add to specific channel
        for (let x = 0; x < width; x++) {
          channelResponses[band.channel][x] += 20 * Math.log10(magResponse[x]);
        }
      }
    });

    // Draw a separate total response curve for each channel
    // We don't color code these since each bands curve is already colored
    // The user can select a channel to know what is what
    channels.forEach((channel) => {
      drawChannelResponse(channelResponses[channel], ctx);
    });
  } else {
    // Single channel view
    const totalResponse = new Float32Array(width).fill(
      (peq.value.preamp ?? 0) +
        (peq.value.per_channel_preamp[editedChannel.value] ?? 0),
    );

    // Draw individual filter responses
    peq.value.bands.forEach((band, index) => {
      if (
        band.channel !== editedChannel.value &&
        !allChannelsBandPlaysOn(band, editedChannel.value)
      ) {
        return;
      }
      const { magResponse } = drawBandResponse(band, index, ctx);
      if (!band.enabled) return;

      // Add to total response
      for (let x = 0; x < width; x++) {
        totalResponse[x] += 20 * Math.log10(magResponse[x]);
      }
    });

    // Draw total response curve with all bands applied
    drawChannelResponse(totalResponse, ctx);
  }
};

const createBiquadFilter = (
  context: AudioContext,
  band: ParametricEQBand,
): BiquadFilterNode => {
  const filter = context.createBiquadFilter();
  switch (band.type) {
    case ParametricEQBandType.HIGH_PASS:
      filter.type = "highpass";
      break;
    case ParametricEQBandType.LOW_PASS:
      filter.type = "lowpass";
      break;
    case ParametricEQBandType.HIGH_SHELF:
      filter.type = "highshelf";
      break;
    case ParametricEQBandType.LOW_SHELF:
      filter.type = "lowshelf";
      break;
    case ParametricEQBandType.NOTCH:
      filter.type = "notch";
      break;
    case ParametricEQBandType.PEAK:
      filter.type = "peaking";
      break;
  }
  filter.frequency.value = band.frequency;
  // Web Audio interprets Q in dB for highpass/lowpass, but MA stores linear Q
  if (filter.type === "highpass" || filter.type === "lowpass") {
    filter.Q.value = 20 * Math.log10(band.q);
  } else {
    filter.Q.value = band.q;
  }
  filter.gain.value = band.gain;
  return filter;
};

const audioContext = new AudioContext();

const biquadFilters = computed(() => {
  return peq.value.bands.map((band) => createBiquadFilter(audioContext, band));
});

const isMultiChannel = computed(() => {
  return (
    peq.value.bands.some((band) => band.channel !== AudioChannel.ALL) ||
    (Object.keys(peq.value.per_channel_preamp).length > 0 &&
      Object.values(peq.value.per_channel_preamp).some((gain) => gain !== 0))
  );
});

// a high or low pass on all speakers leaves the player's LFE alone
const passBandSkipsLfe = computed(
  () =>
    props.speakers.includes(AudioChannel.LFE) &&
    peq.value.bands.some(
      (band) =>
        band.channel === AudioChannel.ALL &&
        !allChannelsBandPlaysOn(band, AudioChannel.LFE),
    ),
);

const showMultiChannelControls = ref(false);

const selectedBandIndex = ref(-1);

const editedChannel = ref(AudioChannel.ALL);

const storedChannels = computed(() => [
  editedChannel.value,
  ...peq.value.bands.map((band) => band.channel),
  ...(Object.keys(peq.value.per_channel_preamp) as AudioChannel[]),
]);

// Collapse the channel dropdown back to the plain button. Safe only when there
// is no per-channel data (the template gates this on !isMultiChannel), so the
// auto-enable watchEffect won't immediately re-open it.
const disableMultiChannel = () => {
  editedChannel.value = AudioChannel.ALL;
  showMultiChannelControls.value = false;
};

// Computed property for the selected band
const selectedBand = computed(() => peq.value.bands[selectedBandIndex.value]);

const showLfeHelp = computed(
  () =>
    !!selectedBand.value &&
    props.speakers.includes(AudioChannel.LFE) &&
    !allChannelsBandPlaysOn(selectedBand.value, AudioChannel.LFE) &&
    selectedBand.value.channel === AudioChannel.ALL,
);

// Select emits reka-ui's loose value type, so each handler narrows it back to
// the enum the model expects.
const setEditedChannel = (value: unknown) => {
  editedChannel.value = value as AudioChannel;
};

const setBandType = (value: unknown) => {
  selectedBand.value.type = value as ParametricEQBandType;
};

const setBandChannel = (value: unknown) => {
  selectedBand.value.channel = value as AudioChannel;
};

// Since preamp could be undefined if the EQ was made with an older version
const preamp = computed({
  get: () => peq.value.preamp ?? 0,
  set: (value) => {
    peq.value.preamp = value;
  },
});

const channelPreamp = computed({
  get: () => peq.value.per_channel_preamp[editedChannel.value] ?? 0,
  set: (value) => {
    if (editedChannel.value !== AudioChannel.ALL) {
      peq.value.per_channel_preamp[editedChannel.value] = value;
    }
  },
});

const removeBand = (index: number) => {
  peq.value.bands.splice(index, 1);
  // Adjust selected index if necessary
  if (selectedBandIndex.value >= peq.value.bands.length) {
    nextTick(() => {
      selectedBandIndex.value = peq.value.bands.length - 1;
    });
  }
};

const addBand = () => {
  const newIndex = peq.value.bands.length;
  peq.value.bands.push({
    frequency: 1000,
    q: 1.0,
    gain: 0,
    type: ParametricEQBandType.PEAK,
    enabled: true,
    channel: editedChannel.value,
  });
  nextTick(() => {
    selectedBandIndex.value = newIndex;
  });
};

// Watch for changes and redraw
watch(() => peq.value.preamp, drawGraph);
watch(() => peq.value.per_channel_preamp, drawGraph, { deep: true });
watch(
  () => (selectedBandIndex.value, peq.value.bands),
  () => {
    if (selectedBandIndex.value >= peq.value.bands.length) {
      selectedBandIndex.value = peq.value.bands.length - 1;
    }
    drawGraph();
  },
  { deep: true },
);
watch(() => editedChannel.value, drawGraph);
watch(() => props.speakers, drawGraph);

// The theme toggle swaps the dark class on <html>, which is what the tokens
// above resolve against, so the graph has to be redrawn when it changes.
useMutationObserver(document.documentElement, drawGraph, {
  attributes: true,
  attributeFilter: ["class"],
});

// Auto enable if the user selects a multichannel EQ
watchEffect(() => {
  if (isMultiChannel.value) showMultiChannelControls.value = true;
});

onMounted(() => {
  drawGraph();
  window.addEventListener("resize", drawGraph);
});

// Convert between screen and frequency coordinates
const freqToX = (freq: number, viewport: Viewport): number => {
  const logFreq = Math.log2(freq / viewport.min_freq);
  const logMax = Math.log2(viewport.max_freq / viewport.min_freq);
  return (
    (logFreq / logMax) *
      (viewport.width - viewport.padding_lr - viewport.padding_right) +
    viewport.padding_lr
  );
};

const xToFreq = (x: number, viewport: Viewport): number => {
  const logMax = Math.log2(viewport.max_freq / viewport.min_freq);
  const freq =
    viewport.min_freq *
    Math.pow(
      2,
      ((x - viewport.padding_lr) /
        (viewport.width - viewport.padding_lr - viewport.padding_right)) *
        logMax,
    );
  return Math.min(Math.max(freq, viewport.min_freq), viewport.max_freq);
};

const gainToY = (gain: number, viewport: Viewport): number => {
  return (
    viewport.height / 2 -
    (gain * (viewport.height - 2 * viewport.padding_tb)) /
      (2 * Math.max(Math.abs(viewport.min_gain), Math.abs(viewport.max_gain)))
  );
};

const yToGain = (y: number, viewport: Viewport): number => {
  return (
    -(
      (y - (viewport.height / 2 - viewport.padding_tb)) *
      2 *
      Math.max(Math.abs(viewport.min_gain), Math.abs(viewport.max_gain))
    ) /
    (viewport.height - 2 * viewport.padding_tb)
  );
};

// Draw frequency response grid
const drawGrid = (
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  colors: GraphColors,
) => {
  const width = ctx.canvas.width / 2;
  const height = ctx.canvas.height / 2;

  ctx.fillStyle = colors.label;
  ctx.strokeStyle = colors.grid;
  ctx.lineWidth = 1;

  // Draw frequency lines
  const frequencies = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
  frequencies.forEach((freq) => {
    const x = freqToX(freq, viewport);
    ctx.beginPath();
    ctx.moveTo(x, viewport.padding_tb);
    ctx.lineTo(x, height - viewport.padding_tb);
    ctx.stroke();

    // Draw frequency labels
    ctx.font = "10px Arial";
    ctx.textAlign = "center";
    ctx.fillText(
      freq >= 1000 ? `${freq / 1000}k` : freq.toString(),
      x,
      height - 5,
    );
  });

  // Draw gain lines
  const gains = [];
  const gainRange = viewport.max_gain - viewport.min_gain;
  const gainStep = Math.ceil(gainRange / (viewport.height / 30));

  for (
    let gain = viewport.min_gain;
    gain <= viewport.max_gain;
    gain += gainStep
  ) {
    const y = gainToY(gain, viewport);
    ctx.beginPath();
    ctx.moveTo(viewport.padding_lr, y);
    ctx.lineTo(width - viewport.padding_right, y);
    ctx.stroke();

    // Draw gain labels
    ctx.font = "10px Arial";
    ctx.textAlign = "right";
    ctx.fillText(`${gain}dB`, viewport.padding_lr - 3, y + 3);
  }
};

// Add resize observer
onMounted(() => {
  const resizeObserver = new ResizeObserver(() => {
    drawGraph();
  });

  if (graphContainer.value) {
    resizeObserver.observe(graphContainer.value);
  }

  return () => {
    resizeObserver.disconnect();
  };
});
</script>

<style scoped>
/* The select fills the channel slot, leaving the collapse icon its own width. */
.eq-channel > [data-slot="select-trigger"] {
  flex: 1 1 auto;
  min-width: 0;
}

.graph-container {
  position: relative;
  aspect-ratio: 7/2;
  width: 100%;
  background: var(--v-surface-variant);
  border-radius: 4px;
  overflow: hidden;
}

.frequency-graph {
  width: 100%;
  height: 100%;
}
</style>
