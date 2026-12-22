<template>
  <section class="p-6 max-md:px-3 max-md:py-4">
    <SettingsHeaderCard
      :icon="AudioLines"
      :title="$t('settings.category.dsp')"
      :description="playerName"
      :documentation-url="documentationUrl"
      :reset-disabled="!dsp"
      @reset-to-defaults="resetToDefaults"
    />

    <template v-if="dsp">
      <Card
        class="flex-row flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 max-md:mb-4 md:mb-6"
      >
        <div class="flex min-w-0 flex-1 items-center gap-3">
          <Switch id="dsp-enabled" v-model="dsp.enabled" />
          <Label for="dsp-enabled" class="cursor-pointer">
            {{ $t("settings.dsp.enable") }}
          </Label>
          <span
            data-testid="dsp-applying"
            class="flex items-center gap-1.5 text-sm text-muted-foreground"
            :class="{ invisible: !applying }"
          >
            <Spinner class="size-3.5" aria-hidden="true" />
            {{ $t("settings.dsp.applying") }}
          </span>
        </div>
        <div class="flex min-w-0 items-center gap-2">
          <Badge
            v-if="selectedPresetLabel"
            :aria-label="selectedPresetLabel"
            :title="selectedPresetLabel"
            data-testid="selected-dsp-preset"
            class="max-w-24 md:max-w-48"
            variant="outline"
          >
            <span class="min-w-0 truncate">{{ selectedPresetLabel }}</span>
          </Badge>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button
                variant="secondary"
                :aria-label="$t('settings.dsp.presets.load')"
              >
                <Download />
                <span class="hidden md:inline">
                  {{ $t("settings.dsp.presets.load") }}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              class="min-w-[max(8rem,var(--reka-dropdown-menu-trigger-width))]"
            >
              <DropdownMenuItem v-if="dspPresets.length === 0" disabled>
                {{ $t("settings.dsp.presets.empty_warning") }}
              </DropdownMenuItem>
              <DropdownMenuItem
                v-for="preset in dspPresets"
                v-else
                :key="preset.preset_id ?? undefined"
                class="justify-between gap-4"
                @click="loadPreset(preset)"
              >
                <span class="min-w-0 truncate">{{ preset.name }}</span>
                <!-- .stop keeps the click off the item, which would otherwise
                     select the preset and close the menu. -->
                <Button
                  variant="ghost"
                  size="icon-xs"
                  :aria-label="`${$t('delete')}: ${preset.name}`"
                  :title="`${$t('delete')}: ${preset.name}`"
                  @click.stop="removePreset(preset.preset_id)"
                >
                  <Trash2 />
                </Button>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="secondary"
            :aria-label="$t('settings.dsp.presets.save')"
            @click="showSavePresetDialog = true"
          >
            <Save />
            <span class="hidden md:inline">
              {{ $t("settings.dsp.presets.save") }}
            </span>
          </Button>
        </div>
      </Card>

      <Alert
        v-if="!dsp.enabled"
        variant="warning"
        class="max-md:mb-4 md:mb-6"
        data-testid="dsp-disabled-note"
      >
        <TriangleAlert />
        <AlertDescription>
          {{ $t("settings.dsp.disabled_message") }}
        </AlertDescription>
      </Alert>

      <div
        data-testid="dsp-editor"
        class="flex flex-nowrap gap-6"
        :class="{
          'md:max-xl:flex-col': !mobileLayout,
          'justify-center': mobileLayout,
        }"
      >
        <!-- Timeline Column -->
        <div
          v-if="!mobileLayout || selectedStage === null"
          class="shrink-0 grow-0 self-start"
          :class="{
            'border-border md:max-xl:self-stretch md:max-xl:border-b md:max-xl:pb-4 xl:border-r xl:pr-4':
              !mobileLayout,
          }"
        >
          <DSPPipeline
            :dsp="dsp"
            :selected="selectedStage"
            @on-select="selectStage"
            @on-add-filter="openAddFilterDialog"
            @on-move-filter="(d) => moveFilter(d.index, d.direction)"
            @on-delete-filter="removeFilter"
          />
        </div>

        <!-- Filter Settings Panel -->
        <div
          v-if="selectedStage != null && dsp.filters[selectedStage]"
          class="min-w-0 flex-1"
        >
          <!-- Toolbar of the selected item -->
          <div
            class="flex min-h-12 items-center gap-1 border-b bg-muted px-2 py-1.5"
          >
            <h3 class="min-w-0 flex-1 truncate px-2 font-medium">
              {{ stageTitle(selectedStage) }}
            </h3>
            <Button
              v-if="!mobileLayout && selectedStage > 0"
              variant="ghost"
              size="icon-sm"
              :aria-label="$t('settings.dsp.move_up')"
              @click="moveFilter(selectedStage, 'up')"
            >
              <ArrowUp />
            </Button>
            <Button
              v-if="!mobileLayout && selectedStage < dsp.filters.length - 1"
              variant="ghost"
              size="icon-sm"
              :aria-label="$t('settings.dsp.move_down')"
              @click="moveFilter(selectedStage, 'down')"
            >
              <ArrowDown />
            </Button>

            <Switch
              v-model="dsp.filters[selectedStage].enabled"
              :aria-label="selectedFilterToggleLabel"
              :title="selectedFilterToggleLabel"
              class="mx-2"
            />
            <Button
              variant="ghost"
              size="icon-sm"
              :aria-label="$t('settings.dsp.delete_filter')"
              @click="removeFilter(selectedStage)"
            >
              <Trash2 />
            </Button>
          </div>

          <!-- Settings of the selected DSP Filter -->
          <div class="bg-muted">
            <DSPParametricEQ
              v-if="
                dsp.filters[selectedStage].type === DSPFilterType.PARAMETRIC_EQ
              "
              v-model="dsp.filters[selectedStage] as ParametricEQFilter"
              :layout-channels="layoutChannels"
            />
            <DSPToneControl
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.TONE_CONTROL
              "
              v-model="dsp.filters[selectedStage] as ToneControlFilter"
            />
            <template
              v-else-if="dsp.filters[selectedStage].type === DSPFilterType.GAIN"
            >
              <DSPSlider
                v-model="(dsp.filters[selectedStage] as GainFilter).gain"
                type="gain"
              />
              <DSPHelp :text="$t('settings.dsp.gain.help')" />
            </template>
            <template
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.BALANCE
              "
            >
              <DSPSlider
                v-model="(dsp.filters[selectedStage] as BalanceFilter).balance"
                :type="{
                  min: -100,
                  max: 100,
                  step: 1,
                  label: $t('settings.dsp.parameter.balance'),
                  unit: '%',
                  is_log: false,
                }"
              />
              <DSPHelp :text="$t('settings.dsp.balance.help')" />
            </template>
            <DSPTranspose
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.TRANSPOSE
              "
              v-model="dsp.filters[selectedStage] as TransposeFilter"
            />
            <DSPSafetyLimiter
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.SAFETY_LIMITER
              "
              v-model="dsp.filters[selectedStage] as SafetyLimiterFilter"
            />
            <DSPCompressor
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.COMPRESSOR
              "
              v-model="dsp.filters[selectedStage] as CompressorFilter"
            />
            <DSPHighLowPass
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.HIGH_LOW_PASS
              "
              v-model="dsp.filters[selectedStage] as HighLowPassFilter"
              :layout-channels="layoutChannels"
            />
            <DSPConvolution
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.CONVOLUTION
              "
              v-model="dsp.filters[selectedStage] as ConvolutionFilter"
              :layout-channels="layoutChannels"
            />
            <DSPDelay
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.DELAY
              "
              v-model="dsp.filters[selectedStage] as DelayFilter"
              :layout-channels="layoutChannels"
            />
            <DSPBassManagement
              v-else-if="
                dsp.filters[selectedStage].type ===
                DSPFilterType.BASS_MANAGEMENT
              "
              v-model="dsp.filters[selectedStage] as BassManagementFilter"
            />
            <DSPStereoWidth
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.STEREO_WIDTH
              "
              v-model="dsp.filters[selectedStage] as StereoWidthFilter"
            />
            <DSPCrossfeed
              v-else-if="
                dsp.filters[selectedStage].type === DSPFilterType.CROSSFEED
              "
              v-model="dsp.filters[selectedStage] as CrossfeedFilter"
            />
            <DSPLoudness
              v-else-if="
                playerId &&
                dsp.filters[selectedStage].type === DSPFilterType.LOUDNESS
              "
              v-model="dsp.filters[selectedStage] as LoudnessFilter"
              :player-id="playerId"
            />
            <div
              v-if="
                multiChannelOutput &&
                STEREO_ONLY_FILTER_TYPES.includes(
                  dsp.filters[selectedStage].type,
                )
              "
              class="px-4 pb-4"
            >
              <Alert variant="warning" data-testid="dsp-multi-channel-note">
                <TriangleAlert />
                <AlertDescription>
                  {{ $t("settings.dsp.multi_channel_skipped") }}
                </AlertDescription>
              </Alert>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Save DSP Preset Dialog -->
    <Dialog v-model:open="showSavePresetDialog">
      <DialogContent class="sm:max-w-[360px]">
        <DialogHeader>
          <DialogTitle>{{ $t("settings.dsp.presets.save") }}</DialogTitle>
        </DialogHeader>
        <div class="grid gap-2">
          <Label for="dsp-preset-name">
            {{ $t("settings.dsp.presets.name") }}
          </Label>
          <Input
            id="dsp-preset-name"
            v-model="newPresetName"
            :placeholder="$t('settings.dsp.presets.name_placeholder')"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" @click="showSavePresetDialog = false">
            {{ $t("cancel") }}
          </Button>
          <Button :disabled="!newPresetName.trim()" @click="savePreset">
            {{ $t("settings.dsp.presets.save") }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- Add Filter Dialog -->
    <Dialog v-model:open="showAddFilterDialog">
      <DialogContent class="sm:max-w-[360px]">
        <DialogHeader>
          <DialogTitle>{{ $t("settings.dsp.filter.add") }}</DialogTitle>
        </DialogHeader>
        <div class="grid gap-2">
          <Label for="dsp-filter-type">
            {{ $t("settings.dsp.filter.type") }}
          </Label>
          <Select
            :model-value="newFilterType"
            @update:model-value="
              (value) => (newFilterType = value as DSPFilterType)
            "
          >
            <SelectTrigger id="dsp-filter-type" class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="filterType in filterTypes"
                :key="filterType.value"
                :value="filterType.value"
                :disabled="filterType.added || filterType.disabled"
              >
                {{
                  filterType.added
                    ? $t("settings.dsp.filter.already_added", [
                        filterType.title,
                      ])
                    : filterType.title
                }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" @click="showAddFilterDialog = false">
            {{ $t("cancel") }}
          </Button>
          <Button @click="addFilter">{{
            $t("settings.dsp.filter.add")
          }}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, shallowRef, toRaw, watch, onBeforeUnmount } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { api } from "@/plugins/api";
import { eventbus } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import {
  DSPConfig,
  DSPConfigPreset,
  ParametricEQBandType,
  DSPFilter,
  DSPFilterType,
  type GainFilter,
  type BalanceFilter,
  type TransposeFilter,
  type ConvolutionFilter,
  type StereoWidthFilter,
  type CrossfeedFilter,
  ParametricEQFilter,
  ToneControlFilter,
  type SafetyLimiterFilter,
  type CompressorFilter,
  type HighLowPassFilter,
  type LoudnessFilter,
  type DelayFilter,
  type BassManagementFilter,
  HighLowPassMode,
  EventType,
  AudioChannel,
} from "@/plugins/api/interfaces";
import { channelsForLayout, layoutHasLfe } from "@/helpers/dspChannels";
import { getExternalLinkUrl } from "@/helpers/utils";
import DSPPipeline from "@/components/dsp/DSPPipeline.vue";
import DSPSlider from "@/components/dsp/DSPSlider.vue";
import DSPParametricEQ from "@/components/dsp/DSPParametricEQ.vue";
import DSPToneControl from "@/components/dsp/DSPToneControl.vue";
import DSPTranspose from "@/components/dsp/DSPTranspose.vue";
import DSPSafetyLimiter from "@/components/dsp/DSPSafetyLimiter.vue";
import DSPCompressor from "@/components/dsp/DSPCompressor.vue";
import DSPHighLowPass from "@/components/dsp/DSPHighLowPass.vue";
import DSPConvolution from "@/components/dsp/DSPConvolution.vue";
import DSPStereoWidth from "@/components/dsp/DSPStereoWidth.vue";
import DSPCrossfeed from "@/components/dsp/DSPCrossfeed.vue";
import { COMPRESSOR_PRESETS } from "@/components/dsp/compressorPresets";
import { DEFAULT_HIGH_PASS_FREQUENCY } from "@/components/dsp/highLowPass";
import DSPHelp from "@/components/dsp/DSPHelp.vue";
import DSPLoudness from "@/components/dsp/DSPLoudness.vue";
import DSPDelay from "@/components/dsp/DSPDelay.vue";
import DSPBassManagement from "@/components/dsp/DSPBassManagement.vue";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Download,
  Save,
  Trash2,
  TriangleAlert,
} from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useDSPPresets } from "@/composables/useDSPPresets";
import { useDSPApplying } from "@/composables/useDSPApplying";
import { useSettingsPageBack } from "@/composables/useSettingsPageBack";
import {
  areDSPConfigsEqual,
  areDSPSettingsEqual,
  DSP_STAGE_QUERY_KEY,
  dspFilterTypeLabel,
  loudnessFilter,
  loudnessInsertIndex,
  newFilterIndex,
  parseDSPStage,
  sanitizeDSPPresetConfig,
} from "@/helpers/audioProcessing";
import SettingsHeaderCard from "./SettingsHeaderCard.vue";

const DSP_DOCS_URL = "https://music-assistant.io/dsp/";
// the server skips these on a 5.1 or 7.1 stream, they only work on two channels
const STEREO_ONLY_FILTER_TYPES = [
  DSPFilterType.BALANCE,
  DSPFilterType.STEREO_WIDTH,
  DSPFilterType.CROSSFEED,
  DSPFilterType.CONVOLUTION,
];
// the values of the "Output channel mode" setting that play more than two channels
const MULTI_CHANNEL_OUTPUT_MODES = ["5.1", "7.1"];

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const props = defineProps<{
  playerId?: string;
}>();

const dsp = ref<DSPConfig>();
const surroundOutput = ref("off");
const layoutChannels = computed(() => channelsForLayout(surroundOutput.value));
const {
  applying: changeApplying,
  markChanged,
  markFailed,
} = useDSPApplying(() => props.playerId);
const { getPresetName, presets: dspPresets } = useDSPPresets();
const selectedStage = ref<number | null>(null);
// any output of the player is set to play 5.1 or 7.1
const multiChannelOutput = ref(false);
const showAddFilterDialog = ref(false);
const showSavePresetDialog = ref(false);
const newFilterType = ref(DSPFilterType.PARAMETRIC_EQ);
const newPresetName = ref("");
// The app's own definition of a mobile layout, which also covers tablets and
// the force-mobile setting, rather than Vuetify's width-only breakpoint.
const mobileLayout = computed(() => store.mobileLayout);
// on a phone the open stage fills the page, so back returns to the stages first
useSettingsPageBack(() => {
  if (!mobileLayout.value || selectedStage.value === null) return false;
  selectedStage.value = null;
  return true;
});
let updatedFromServer = false;
// Last config received from the server, used to tell whether a local edit
// still matches the selected preset.
let serverDSPConfig: DSPConfig | undefined;
let localConfigGeneration = 0;
let applyRequestId = 0;
let playerLoadRequestId = 0;
let manualSaveRequestId = 0;
let playerOperationVersion = 0;
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
// a drag sends its newest value this often
const SAVE_INTERVAL_MS = 500;
interface ManualSaveContext {
  config: DSPConfig;
  generation: number;
  playerId: string;
  requestId: number;
}
const pendingManualSaves: ManualSaveContext[] = [];
const scheduledManualSave = shallowRef<ManualSaveContext>();
const applying = computed(
  () => scheduledManualSave.value !== undefined || changeApplying.value,
);
interface PresetApplyContext {
  canceledManualSave?: ManualSaveContext;
  generation: number;
  operationVersion: number;
  playerId: string;
  presetId: string;
  requestId: number;
  serverGeneration: number;
}
const activePresetApplies = new Map<number, PresetApplyContext>();
const latestPlayerOperationVersions = new Map<string, number>();
let pendingPresetApply: PresetApplyContext | undefined;

let unsubPlayerDSP: (() => void) | undefined = undefined;
let unsubPlayerConfig: (() => void) | undefined = undefined;
let unsubPlayerUpdated: (() => void) | undefined = undefined;

const filterTypes = computed(() =>
  Object.values(DSPFilterType)
    .map((value) => ({
      value,
      title: t(`settings.dsp.types.${value}`),
      // the server allows one loudness filter per list
      added:
        value === DSPFilterType.LOUDNESS &&
        !!dsp.value &&
        !!loudnessFilter(dsp.value),
      disabled:
        value === DSPFilterType.BASS_MANAGEMENT &&
        !layoutHasLfe(surroundOutput.value),
    }))
    .sort((a, b) => a.title.localeCompare(b.title)),
);
const openAddFilterDialog = () => {
  const types = filterTypes.value;
  if (
    types.find((type) => type.value === newFilterType.value)?.added ||
    types.find((type) => type.value === newFilterType.value)?.disabled
  ) {
    newFilterType.value = types.find(
      (type) => !type.added && !type.disabled,
    )!.value;
  }
  showAddFilterDialog.value = true;
};
const selectedPresetLabel = computed(() => {
  const presetId = dsp.value?.preset_id;
  if (!presetId) return undefined;
  const presetName =
    getPresetName(presetId) ?? t("settings.dsp.presets.custom");
  return t("settings.dsp.presets.selected", [presetName]);
});

// Methods
const selectStage = (index: number) => {
  selectedStage.value = index;
};

const stageTitle = (index: number) => {
  const filter = dsp.value?.filters[index];
  return filter ? dspFilterTypeLabel(filter) : "";
};

const addFilter = () => {
  if (!dsp.value) return;

  let filter: DSPFilter;

  if (
    newFilterType.value === DSPFilterType.BASS_MANAGEMENT &&
    !layoutHasLfe(surroundOutput.value)
  ) {
    return;
  }

  switch (newFilterType.value) {
    case DSPFilterType.PARAMETRIC_EQ:
      filter = {
        preamp: 0,
        per_channel_preamp: {},
        enabled: true,
        type: DSPFilterType.PARAMETRIC_EQ,
        bands: [],
      };
      break;
    case DSPFilterType.TONE_CONTROL:
      filter = {
        enabled: true,
        type: DSPFilterType.TONE_CONTROL,
        bass_level: 0,
        mid_level: 0,
        treble_level: 0,
      };
      break;
    case DSPFilterType.GAIN:
      filter = {
        enabled: true,
        type: DSPFilterType.GAIN,
        gain: 0,
      };
      break;
    case DSPFilterType.BALANCE:
      filter = {
        enabled: true,
        type: DSPFilterType.BALANCE,
        balance: 0,
      };
      break;
    case DSPFilterType.TRANSPOSE:
      filter = {
        enabled: true,
        type: DSPFilterType.TRANSPOSE,
        semitones: 0,
      };
      break;
    case DSPFilterType.SAFETY_LIMITER:
      filter = {
        enabled: true,
        type: DSPFilterType.SAFETY_LIMITER,
        ceiling: -2.0,
      };
      break;
    case DSPFilterType.COMPRESSOR:
      // Start from the Light preset so a new compressor opens in Basic mode.
      filter = {
        enabled: true,
        type: DSPFilterType.COMPRESSOR,
        ...COMPRESSOR_PRESETS.light,
      };
      break;
    case DSPFilterType.HIGH_LOW_PASS:
      filter = {
        enabled: true,
        type: DSPFilterType.HIGH_LOW_PASS,
        mode: HighLowPassMode.HIGH_PASS,
        frequency: DEFAULT_HIGH_PASS_FREQUENCY,
        slope: 12,
        channel: AudioChannel.ALL,
      };
      break;
    case DSPFilterType.CONVOLUTION:
      // An empty ir_id is valid: the filter is added first, the impulse
      // response picked afterwards.
      filter = {
        enabled: true,
        type: DSPFilterType.CONVOLUTION,
        ir_id: "",
        gain: 0,
        per_channel_irs: {},
      };
      break;
    case DSPFilterType.DELAY:
      filter = {
        enabled: true,
        type: DSPFilterType.DELAY,
        distances: {},
      };
      break;
    case DSPFilterType.BASS_MANAGEMENT:
      filter = {
        enabled: true,
        type: DSPFilterType.BASS_MANAGEMENT,
        frequency: 80,
        lfe_gain: 0,
      };
      break;
    case DSPFilterType.STEREO_WIDTH:
      filter = {
        enabled: true,
        type: DSPFilterType.STEREO_WIDTH,
        width: 1,
      };
      break;
    case DSPFilterType.CROSSFEED:
      filter = {
        enabled: true,
        type: DSPFilterType.CROSSFEED,
        strength: 0.2,
        soundstage: 0.5,
      };
      break;
    case DSPFilterType.LOUDNESS:
      // the server sets the reference volume at the first save that plays loudness
      filter = {
        enabled: true,
        type: DSPFilterType.LOUDNESS,
        reference_volume: null,
      };
      break;
    default:
      return;
  }

  const index =
    filter.type === DSPFilterType.LOUDNESS
      ? loudnessInsertIndex(dsp.value.filters)
      : newFilterIndex(dsp.value.filters);
  dsp.value.filters.splice(index, 0, filter);
  showAddFilterDialog.value = false;
  selectStage(index); // Select the newly added filter
};

const moveFilter = (index: number, direction: "up" | "down") => {
  if (!dsp.value) return;

  const newIndex = direction === "up" ? index - 1 : index + 1;

  if (newIndex < 0 || newIndex >= dsp.value.filters.length) return;

  const [movedFilter] = dsp.value.filters.splice(index, 1);
  dsp.value.filters.splice(newIndex, 0, movedFilter);

  if (selectedStage.value === index) {
    selectedStage.value = newIndex;
  } else if (selectedStage.value === newIndex) {
    selectedStage.value = index;
  }
};

const removeFilter = (index: number) => {
  if (!dsp.value) return;
  dsp.value.filters.splice(index, 1);
  const selected = selectedStage.value;
  if (selected === null || selected < index) return;
  if (selected > index) {
    selectedStage.value = selected - 1;
  } else if (mobileLayout.value || dsp.value.filters.length === 0) {
    selectedStage.value = null;
  } else {
    selectedStage.value = Math.min(index, dsp.value.filters.length - 1);
  }
};

const loadPreset = async (preset: DSPConfigPreset) => {
  if (!preset.preset_id || !props.playerId) return;

  const carriedManualSave =
    pendingPresetApply?.playerId === props.playerId &&
    isLatestPlayerOperation(pendingPresetApply)
      ? pendingPresetApply.canceledManualSave
      : undefined;
  const canceledManualSave = scheduledManualSave.value ?? carriedManualSave;
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = null;
  scheduledManualSave.value = undefined;
  localConfigGeneration += 1;
  selectedStage.value = null;
  const applyContext = {
    canceledManualSave,
    generation: localConfigGeneration,
    operationVersion: markPlayerOperation(props.playerId),
    playerId: props.playerId,
    presetId: preset.preset_id,
    requestId: ++applyRequestId,
    serverGeneration: playerLoadRequestId,
  };
  pendingPresetApply = applyContext;
  activePresetApplies.set(applyContext.requestId, applyContext);
  const change = markChanged();
  try {
    const config = await api.applyDSPPreset(
      applyContext.playerId,
      applyContext.presetId,
    );
    if (isCurrentPresetApply(applyContext)) {
      setServerDSPConfig(config, applyContext.playerId);
    }
  } catch {
    if (applyContext.playerId === props.playerId) markFailed(change);
    const isCurrentApply = isCurrentPresetApply(applyContext);
    if (
      applyContext.canceledManualSave &&
      isLatestPlayerOperation(applyContext)
    ) {
      if (isCurrentApply && dsp.value) {
        scheduleSave(dsp.value);
      } else {
        void saveManualDSPConfig(applyContext.canceledManualSave, false);
      }
    } else if (isCurrentApply) {
      await reloadDSPConfigAfterFailedApply(applyContext);
    }
  } finally {
    activePresetApplies.delete(applyContext.requestId);
    if (pendingPresetApply?.requestId === applyContext.requestId) {
      pendingPresetApply = undefined;
    }
  }
};

const savePreset = async () => {
  if (!dsp.value || !newPresetName.value.trim()) return;

  const preset: DSPConfigPreset = {
    name: newPresetName.value.trim(),
    config: sanitizeDSPPresetConfig(dsp.value),
  };

  try {
    await api.saveDSPPreset(preset);
    newPresetName.value = "";
    showSavePresetDialog.value = false;
  } catch (error) {
    console.error("Failed to save DSP preset:", error);
  }
};

const resetToDefaults = () => {
  eventbus.emit("deleteConfirmationDialog", {
    title: t("settings.reset_to_defaults"),
    message: t("settings.dsp.reset_confirm"),
    confirmLabel: t("settings.reset_to_defaults"),
    onConfirm: () => {
      // the same config the server hands out for a player without DSP settings
      dsp.value = {
        enabled: false,
        filters: [
          { enabled: true, type: DSPFilterType.GAIN, gain: 0 },
          { enabled: true, type: DSPFilterType.SAFETY_LIMITER, ceiling: -2.0 },
        ],
        input_gain: 0,
        output_gain: 0,
        preset_id: null,
      };
      selectedStage.value = null;
    },
  });
};

const removePreset = (presetId?: string | null) => {
  if (!presetId) return;

  eventbus.emit("deleteConfirmationDialog", {
    message: t("settings.dsp.presets.remove_confirm"),
    onConfirm: () => api.removeDSPPreset(presetId),
  });
};

// Watchers

// The selection only ever points at a filter that is there. The desktop
// layout opens the first filter when none is open, while a phone layout
// shows the list instead.
watch(
  [mobileLayout, () => dsp.value?.filters.length ?? 0, selectedStage],
  ([isMobile, filterCount, selected]) => {
    if (selected !== null && selected >= filterCount) {
      selectedStage.value =
        isMobile || filterCount === 0 ? null : filterCount - 1;
    } else if (!isMobile && selected === null && filterCount > 0) {
      selectedStage.value = 0;
    }
  },
  { immediate: true },
);
const playerName = computed(() => api.players[props.playerId!]?.name ?? "");
// the docs of a beta server live on the beta site
const documentationUrl = computed(() => getExternalLinkUrl(DSP_DOCS_URL));
const selectedFilterToggleLabel = computed(() => {
  if (selectedStage.value === null) {
    return t("settings.enable");
  }
  return stageTitle(selectedStage.value);
});

watch(
  () => props.playerId,
  async (val) => {
    if (unsubPlayerDSP) unsubPlayerDSP();
    if (unsubPlayerConfig) unsubPlayerConfig();
    if (unsubPlayerUpdated) unsubPlayerUpdated();
    flushScheduledManualSave();
    pendingPresetApply = undefined;
    localConfigGeneration += 1;
    const loadRequestId = ++playerLoadRequestId;
    clearServerDSPConfig();
    surroundOutput.value = "off";
    selectedStage.value = null;
    // Don't overwrite the config for the newly selected player
    if (val) {
      unsubPlayerDSP = api.subscribe(
        EventType.PLAYER_DSP_CONFIG_UPDATED,
        (evt: { data: DSPConfig }) => {
          if (props.playerId !== val) return;
          const manualSave = takeMatchingManualSave(evt.data, val);
          if (
            manualSave &&
            (manualSave.playerId !== props.playerId ||
              manualSave.generation !== localConfigGeneration)
          ) {
            return;
          }
          if (shouldIgnorePlayerDSPUpdate(evt.data)) return;
          playerLoadRequestId += 1;
          setServerDSPConfig(evt.data, val);
        },
        val,
      );
      unsubPlayerConfig = api.subscribe(
        EventType.PLAYER_CONFIG_UPDATED,
        () => {
          if (props.playerId !== val) return;
          void refreshPlayerLayout(val);
        },
        val,
      );
      unsubPlayerUpdated = api.subscribe(
        EventType.PLAYER_UPDATED,
        () => {
          if (props.playerId !== val) return;
          void refreshPlayerLayout(val);
        },
        val,
      );
      const config = await api.getDSPConfig(val);
      if (props.playerId !== val) {
        return;
      }
      await refreshPlayerLayout(val);
      if (props.playerId !== val) {
        return;
      }
      // A DSP event during the layout fetch already wrote a newer config.
      if (loadRequestId !== playerLoadRequestId) {
        return;
      }
      setServerDSPConfig(config, val);
      selectStageFromQuery();
    }
  },
  { immediate: true },
);

watch(
  () => props.playerId,
  async (playerId) => {
    multiChannelOutput.value = false;
    if (!playerId) return;
    const config = await api.getPlayerConfig(playerId).catch(() => undefined);
    if (!config || props.playerId !== playerId) return;
    // the native output has the bare key, every other output its protocol-prefixed copy
    multiChannelOutput.value = Object.values(config.values).some(
      (entry) =>
        (entry.key === "output_channels" ||
          entry.key.endsWith("||protocol||output_channels")) &&
        MULTI_CHANNEL_OUTPUT_MODES.includes(String(entry.value)),
    );
  },
  { immediate: true },
);

// a link into an already open page, e.g. from the signal path; a link to
// another player is handled once that player's config has loaded
watch(
  () => route.query[DSP_STAGE_QUERY_KEY],
  (value) => {
    if (
      value !== undefined &&
      dsp.value &&
      route.params.playerId === props.playerId
    ) {
      selectStageFromQuery();
    }
  },
);

onBeforeUnmount(() => {
  if (unsubPlayerDSP) unsubPlayerDSP();
  if (unsubPlayerConfig) unsubPlayerConfig();
  if (unsubPlayerUpdated) unsubPlayerUpdated();
  flushScheduledManualSave();
  localConfigGeneration += 1;
  playerLoadRequestId += 1;
  pendingPresetApply = undefined;
});

async function readPlayerLayout(playerId: string): Promise<string> {
  try {
    const layout = await api.getPlayerConfigValue(playerId, "surround_output");
    if (typeof layout === "string" && layout) return layout;
  } catch {
    // Stereo-only players and combined sets have no surround_output key.
  }
  const channelLayout = api.players[playerId]?.channel_layout;
  return typeof channelLayout === "string" ? channelLayout : "off";
}

async function refreshPlayerLayout(playerId: string): Promise<void> {
  const layout = await readPlayerLayout(playerId);
  if (props.playerId !== playerId) return;
  surroundOutput.value = layout;
}

const scheduleSave = (newVal: DSPConfig) => {
  const playerId = props.playerId;
  if (!playerId) return;
  scheduledManualSave.value = {
    config: structuredClone(toRaw(newVal)),
    generation: localConfigGeneration,
    playerId,
    requestId: ++manualSaveRequestId,
  };
  saveTimeout ??= setTimeout(() => {
    saveTimeout = null;
    const saveContext = scheduledManualSave.value;
    scheduledManualSave.value = undefined;
    if (saveContext) void saveManualDSPConfig(saveContext);
  }, SAVE_INTERVAL_MS);
};

watch(
  dsp,
  (newVal, oldVal) => {
    if (updatedFromServer) {
      // Skip resending, since we just got the config
      if (saveTimeout) clearTimeout(saveTimeout);
      saveTimeout = null;
      scheduledManualSave.value = undefined;
      updatedFromServer = false;
      return;
    }
    if (oldVal === null) return; // We haven't changed anything yet
    if (newVal) {
      localConfigGeneration += 1;
      if (props.playerId) markPlayerOperation(props.playerId);
      if (
        newVal.preset_id &&
        (!serverDSPConfig || !areDSPSettingsEqual(newVal, serverDSPConfig))
      ) {
        newVal.preset_id = null;
      }
      scheduleSave(newVal);
    }
  },
  { deep: true },
);

function setServerDSPConfig(
  config: DSPConfig,
  playerId = props.playerId,
): void {
  if (playerId) markPlayerOperation(playerId);
  updatedFromServer = true;
  serverDSPConfig = structuredClone(config);
  dsp.value = structuredClone(config);
}

// Opens the stage a link asked for, once, so it never overrides what the user
// picks afterwards; an unknown stage keeps the default.
function selectStageFromQuery(): void {
  const value = route.query[DSP_STAGE_QUERY_KEY];
  if (value === undefined) return;
  const stage = parseDSPStage(value, dsp.value?.filters.length ?? 0);
  if (stage !== undefined) selectStage(stage);
  const query = { ...route.query };
  delete query[DSP_STAGE_QUERY_KEY];
  void router.replace({ query });
}

function clearServerDSPConfig(): void {
  updatedFromServer = true;
  serverDSPConfig = undefined;
  dsp.value = undefined;
}

function isCurrentPresetApply(
  applyContext: NonNullable<typeof pendingPresetApply>,
): boolean {
  return (
    pendingPresetApply?.requestId === applyContext.requestId &&
    props.playerId === applyContext.playerId &&
    localConfigGeneration === applyContext.generation &&
    playerLoadRequestId === applyContext.serverGeneration &&
    isLatestPlayerOperation(applyContext)
  );
}

function shouldIgnorePlayerDSPUpdate(config: DSPConfig): boolean {
  if (!config.preset_id) return false;
  const matchingApply = [...activePresetApplies.values()]
    .filter(
      (applyContext) =>
        applyContext.playerId === props.playerId &&
        applyContext.presetId === config.preset_id,
    )
    .sort((left, right) => right.requestId - left.requestId)[0];
  if (!matchingApply) return false;
  return (
    matchingApply.requestId !== pendingPresetApply?.requestId ||
    localConfigGeneration !== matchingApply.generation
  );
}

async function reloadDSPConfigAfterFailedApply(
  applyContext: PresetApplyContext,
): Promise<void> {
  const loadRequestId = playerLoadRequestId;
  try {
    const config = await api.getDSPConfig(applyContext.playerId);
    if (
      loadRequestId === playerLoadRequestId &&
      isCurrentPresetApply(applyContext)
    ) {
      setServerDSPConfig(config, applyContext.playerId);
    }
  } catch {
    // The API already surfaced the command failure.
  }
}

async function saveManualDSPConfig(
  saveContext: ManualSaveContext,
  requireCurrentContext = true,
): Promise<void> {
  if (
    requireCurrentContext &&
    (props.playerId !== saveContext.playerId ||
      localConfigGeneration !== saveContext.generation)
  ) {
    return;
  }
  pendingManualSaves.push(saveContext);
  const change =
    saveContext.playerId === props.playerId ? markChanged() : undefined;
  try {
    await api.saveDSPConfig(saveContext.playerId, saveContext.config);
  } catch {
    // The API already surfaced the command failure.
    if (change !== undefined && saveContext.playerId === props.playerId) {
      markFailed(change);
    }
  } finally {
    const index = pendingManualSaves.findIndex(
      (pending) => pending.requestId === saveContext.requestId,
    );
    if (index !== -1) pendingManualSaves.splice(index, 1);
  }
}

function takeMatchingManualSave(
  config: DSPConfig,
  playerId: string,
): ManualSaveContext | undefined {
  const index = pendingManualSaves.findIndex(
    (pending) =>
      pending.playerId === playerId &&
      areDSPConfigsEqual(asStoredByServer(pending.config, config), config),
  );
  if (index === -1) return undefined;
  return pendingManualSaves.splice(index, 1)[0];
}

// a save fills a missing loudness reference volume
function asStoredByServer(sent: DSPConfig, stored: DSPConfig): DSPConfig {
  const filledVolume = loudnessFilter(stored)?.reference_volume ?? null;
  return {
    ...sent,
    filters: sent.filters.map((filter) =>
      filter.type === DSPFilterType.LOUDNESS && filter.reference_volume === null
        ? { ...filter, reference_volume: filledVolume }
        : filter,
    ),
  };
}

function flushScheduledManualSave(): void {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = null;
  const saveContext = scheduledManualSave.value;
  scheduledManualSave.value = undefined;
  if (saveContext) {
    void saveManualDSPConfig(saveContext, false);
  }
}

function markPlayerOperation(playerId: string): number {
  const version = ++playerOperationVersion;
  latestPlayerOperationVersions.set(playerId, version);
  return version;
}

function isLatestPlayerOperation(applyContext: PresetApplyContext): boolean {
  return (
    latestPlayerOperationVersions.get(applyContext.playerId) ===
    applyContext.operationVersion
  );
}
</script>
