<template>
  <div>
    <div class="px-4 pb-0 pt-2">
      <Label
        v-if="!onlySpeakers"
        for="dsp-ir"
        class="mb-1.5 block text-muted-foreground"
      >
        {{
          perSpeaker
            ? $t("settings.dsp.convolution.stereo_stream")
            : $t("settings.dsp.convolution.impulse_response")
        }}
      </Label>
      <div class="@container flex items-center justify-end gap-2">
        <Select
          v-if="!onlySpeakers"
          :model-value="selectedIRId"
          @update:model-value="(val) => (selectedIRId = val as string)"
        >
          <SelectTrigger
            id="dsp-ir"
            class="w-full min-w-0"
            :aria-describedby="perSpeaker ? 'dsp-ir-help' : undefined"
          >
            <SelectValue>{{ itemTitle(irItems, selectedIRId) }}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="item in irItems"
              :key="item.value"
              :value="item.value"
            >
              <div class="flex flex-col">
                <span>{{ item.title }}</span>
                <span
                  v-if="item.subtitle"
                  class="text-xs text-muted-foreground"
                >
                  {{ item.subtitle }}
                </span>
              </div>
            </SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant="secondary"
          class="shrink-0"
          @click="showManager = true"
        >
          <Library />
          <span :class="{ 'hidden @md:inline': !onlySpeakers }">
            {{ $t("settings.dsp.convolution.manage_irs") }}
          </span>
        </Button>
      </div>
      <p
        v-if="perSpeaker && !onlySpeakers"
        id="dsp-ir-help"
        class="mt-1.5 text-sm text-muted-foreground"
      >
        {{ $t("settings.dsp.convolution.stereo_stream_help") }}
      </p>
    </div>

    <div v-if="perSpeaker" class="px-4 pb-0 pt-4">
      <p class="mb-1.5 text-sm font-medium">
        {{ $t("settings.dsp.convolution.speaker_responses") }}
      </p>
      <div
        v-for="channel in speakerChannels"
        :key="channel"
        class="mb-3 grid gap-1"
      >
        <Label :for="`dsp-ir-${channel}`" class="text-muted-foreground">
          {{ $t(channelLabelKey(channel)) }}
        </Label>
        <Select
          :model-value="channelIR(channel)"
          @update:model-value="(val) => setChannelIR(channel, val as string)"
        >
          <SelectTrigger :id="`dsp-ir-${channel}`" class="w-full min-w-0">
            <SelectValue>
              {{ itemTitle(irItemsFor(channel), channelIR(channel)) }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="item in irItemsFor(channel)"
              :key="item.value"
              :value="item.value"
            >
              <div class="flex flex-col">
                <span>{{ item.title }}</span>
                <span
                  v-if="item.subtitle"
                  class="text-xs text-muted-foreground"
                >
                  {{ item.subtitle }}
                </span>
              </div>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>

    <DSPSlider v-model="gain" type="gain" />

    <DSPHelp :text="$t('settings.dsp.convolution.help')" />

    <DSPIRManager
      v-model="showManager"
      :irs="irs"
      @uploaded="onUploaded"
      @removed="onRemoved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { Library } from "@lucide/vue";
import {
  AudioChannel,
  type ConvolutionFilter,
  type DSPIRMetadata,
} from "@/plugins/api/interfaces";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDSPIRs } from "@/composables/useDSPIRs";
import {
  channelLabelKey,
  channelsIncludingStored,
} from "@/helpers/dspChannels";
import { dspIRDetailText } from "@/helpers/dspIR";
import DSPHelp from "./DSPHelp.vue";
import DSPSlider from "./DSPSlider.vue";
import DSPIRManager from "./DSPIRManager.vue";

const { t } = useI18n();

const props = defineProps<{
  // the speakers of the player
  speakers: AudioChannel[];
  // leaves out a speaker with a stored setting that the player does not have, and the
  // choice for stereo streams: a multi-channel player made of speakers never gets one
  onlySpeakers?: boolean;
}>();

const filter = defineModel<ConvolutionFilter>({ required: true });

// a 5.1 or 7.1 stream takes an impulse response per speaker, a stereo stream `ir_id`
const perSpeaker = computed(() => props.speakers.length > 2);
const speakerChannels = computed(() =>
  props.onlySpeakers
    ? props.speakers
    : channelsIncludingStored(
        props.speakers,
        Object.keys(filter.value.per_channel_irs) as AudioChannel[],
      ),
);

const { addIR, irs, refresh } = useDSPIRs();
const showManager = ref(false);

// The server accepts -60..60 dB; the slider itself only spans the usual ±15,
// but the number field next to it takes any value.
const MIN_GAIN = -60;
const MAX_GAIN = 60;

// reka-ui's Select rejects an empty-string item value, so the "none" option
// carries a sentinel that maps back to the empty id the server expects.
const NONE_VALUE = "__none__";

const libraryItems = computed(() => [
  {
    value: NONE_VALUE,
    title: t("settings.dsp.convolution.none"),
    subtitle: undefined as string | undefined,
  },
  ...irs.value.map((ir) => ({
    value: ir.ir_id,
    title: ir.name,
    subtitle: dspIRDetailText(ir),
  })),
]);

const itemsWithIR = (irId: string | undefined) => {
  // An id we can't resolve means the IR was removed (or the config came from
  // another server) — show it rather than silently rendering an empty field.
  if (!irId || irs.value.some((ir) => ir.ir_id === irId)) {
    return libraryItems.value;
  }
  return [
    ...libraryItems.value,
    {
      value: irId,
      title: t("settings.dsp.convolution.missing"),
      subtitle: undefined,
    },
  ];
};

const irItems = computed(() => itemsWithIR(filter.value.ir_id));

const irItemsFor = (channel: AudioChannel) =>
  itemsWithIR(filter.value.per_channel_irs[channel]);

// reka's own value text keeps the label of the first render (before the library
// loads) and runs the subtitle into it, so the trigger gets the title itself.
const itemTitle = (items: { value: string; title: string }[], value: string) =>
  items.find((item) => item.value === value)?.title;

const selectedIRId = computed({
  get: () => filter.value.ir_id || NONE_VALUE,
  set: (value: string) => {
    filter.value.ir_id = value === NONE_VALUE ? "" : (value ?? "");
  },
});

const channelIR = (channel: AudioChannel) =>
  filter.value.per_channel_irs[channel] || NONE_VALUE;

const setChannelIR = (channel: AudioChannel, value: string) => {
  const irs = { ...filter.value.per_channel_irs };
  // a speaker without an impulse response has no entry, as the server stores it
  if (value === NONE_VALUE) {
    delete irs[channel];
  } else {
    irs[channel] = value;
  }
  filter.value.per_channel_irs = irs;
};

const gain = computed({
  get: () => filter.value.gain,
  set: (value: number) => {
    if (Number.isNaN(value)) return;
    filter.value.gain = Math.min(MAX_GAIN, Math.max(MIN_GAIN, value));
  },
});

const onUploaded = (ir: DSPIRMetadata) => {
  // List it before selecting, or the select shows the missing-IR label until
  // the refetch lands.
  addIR(ir);
  // with a picker per speaker the user picks where it plays
  if (!perSpeaker.value) filter.value.ir_id = ir.ir_id;
  void refresh();
  showManager.value = false;
};

const onRemoved = (irId: string) => {
  void refresh();
  // The server blanks the reference server-side; mirror it locally so the
  // editor doesn't hold a dangling id until the update event lands.
  if (filter.value.ir_id === irId) filter.value.ir_id = "";
  for (const [channel, assigned] of Object.entries(
    filter.value.per_channel_irs,
  )) {
    if (assigned === irId) setChannelIR(channel as AudioChannel, NONE_VALUE);
  }
};
</script>
