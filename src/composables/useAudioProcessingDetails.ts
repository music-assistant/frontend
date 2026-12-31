import { computed, toValue, type Component, type MaybeRefOrGetter } from "vue";
import { useI18n } from "vue-i18n";
import type { RouteLocationRaw } from "vue-router";
import {
  Armchair,
  AudioLines,
  File as FileIcon,
  FileAudio,
  Gauge,
  Merge,
  SlidersHorizontal,
  Speaker,
  Split,
} from "@lucide/vue";
import { useDSPPresets } from "@/composables/useDSPPresets";
import { useDSPIRs } from "@/composables/useDSPIRs";
import CrossfadeIcon from "@/layouts/default/PlayerOSD/PlayerControlBtn/CrossfadeIcon.vue";
import {
  audioQualityToTier,
  type QualityTier,
} from "@/composables/useStreamQuality";
import {
  areDspFilterEqual,
  DSP_STAGE_QUERY_KEY,
  dspFilterIcon,
  dspFilterPosition,
  dspFilterText,
  formatNumber,
  LOSSLESS_CODECS,
  loudnessInsertIndex,
  newFilterIndex,
} from "@/helpers/audioProcessing";
import { channelLabelKey } from "@/helpers/dspChannels";
import { expertMode } from "@/helpers/expert_mode";
import { getPlayerDisplayName } from "@/helpers/players";
import api from "@/plugins/api";
import { authManager } from "@/plugins/auth";
import {
  AudioChannel,
  type AudioDSPDetails,
  type AudioFormat,
  type AudioNormalizationDetails,
  type AudioOutputDetails,
  type AudioProcessingChain,
  AudioQuality,
  ChannelLayout,
  ContentType,
  CrossfadeMode,
  type DSPConfig,
  type DSPFilter,
  type LoudnessFilter,
  type SpeakerDistanceFilter,
  DSPFilterType,
  DSPState,
  type ItemMapping,
  MediaType,
  type Player,
  Scope,
  SpatialFormat,
  type StreamDetails,
  VolumeNormalizationMode,
} from "@/plugins/api/interfaces";

type TranslationValue = string | number;
type Translate = (key: string, values?: TranslationValue[]) => string;

/**
 * A page a stage links to, with a label naming it.
 */
export interface AudioProcessingStageLink {
  to: RouteLocationRaw;
  label: string;
  // works out a more exact page when clicked, falling back to `to`
  resolve?: () => Promise<RouteLocationRaw>;
}

interface AudioProcessingDisplayStageBase {
  key: string;
  title: string;
  subtitleParts?: string[];
  atomicSubtitleParts?: boolean;
  badge?: string;
  // set when the format of the stage carries Dolby Atmos
  dolbyAtmos?: boolean;
  details?: string[];
  // set when one settings page controls the stage
  link?: AudioProcessingStageLink;
  // set when the subtitle names an item with a page of its own
  subtitleLink?: AudioProcessingStageLink;
}

export type AudioProcessingDisplayStage = AudioProcessingDisplayStageBase &
  (
    | {
        icon: Component;
        providerIconDomain?: never;
      }
    | {
        icon?: never;
        providerIconDomain: string;
      }
  );

export interface AudioProcessingOutputDisplay {
  key: string;
  playerIds: string[];
  qualityTier: QualityTier;
  qualityLabel: string;
  stages: AudioProcessingDisplayStage[];
  destination: AudioProcessingDisplayStage;
}

export interface AudioProcessingDetailsDisplay {
  inputQualityTier: QualityTier;
  inputQualityLabel: string;
  inputStages: AudioProcessingDisplayStage[];
  processingStages: AudioProcessingDisplayStage[];
  outputPaths: AudioProcessingOutputDisplay[];
}

// the fields of Player the display builder reads, derived so they cannot drift
// from the player model
export type AudioProcessingDisplayPlayer = Pick<
  Player,
  | "player_id"
  | "name"
  | "provider"
  | "active_output_protocol"
  | "output_protocols"
>;

export interface AudioProcessingDetailsDependencies {
  translate: Translate;
  locale: string;
  getProviderName: (providerId: string) => string;
  getProviderDomain: (providerId: string) => string | undefined;
  getPresetName: (presetId: string | null | undefined) => string | undefined;
  getIRName: (irId: string | null | undefined) => string | undefined;
  getPlayerName: (player: AudioProcessingDisplayPlayer) => string;
  players: Record<string, AudioProcessingDisplayPlayer>;
  // whether the user may open the settings pages the stages link to
  canOpenSettings: boolean;
  // whether the format steps show their technical details under the title
  expertMode: boolean;
  loadDSPConfig: (playerId: string) => Promise<DSPConfig>;
}

const KNOWN_CONTENT_TYPES = new Set<string>(Object.values(ContentType));
const PCM_CONTENT_TYPES = new Set<string>([
  ContentType.PCM_S16LE,
  ContentType.PCM_S24LE,
  ContentType.PCM_S32LE,
  ContentType.PCM_F32LE,
  ContentType.PCM_F64LE,
  ContentType.PCM_S16BE,
  ContentType.PCM_S24BE,
  ContentType.PCM_S32BE,
  ContentType.PCM_BLURAY,
  ContentType.PCM_DVD,
]);
const FLOAT_PCM_CONTENT_TYPES = new Set<string>([
  ContentType.PCM_F32LE,
  ContentType.PCM_F64LE,
]);
const LOSSY_AUDIO_CODECS = new Set<string>([
  ContentType.AAC,
  ContentType.AC3,
  ContentType.ADPCM_IMA,
  ContentType.ADPCM_MS,
  ContentType.ADPCM_SWF,
  ContentType.AMR,
  ContentType.AMR_WB,
  ContentType.ATRAC3,
  ContentType.COOK,
  ContentType.DRA,
  ContentType.DTS,
  ContentType.EAC3,
  ContentType.G722,
  ContentType.G726,
  ContentType.MP1,
  ContentType.MP2,
  ContentType.MP3,
  ContentType.MUSEPACK,
  ContentType.OPUS,
  ContentType.PCM_ALAW,
  ContentType.PCM_MULAW,
  ContentType.SPEEX,
  ContentType.VORBIS,
  ContentType.WMA,
  ContentType.WMAPRO,
  ContentType.WMAV2,
]);
// the lossless codecs that pack the samples smaller; the other lossless ones
// carry them as they are
const LOSSLESS_COMPRESSED_CODECS = new Set<string>([
  ContentType.ALAC,
  ContentType.APE,
  ContentType.FLAC,
  ContentType.RA_144,
  ContentType.TAK,
  ContentType.TRUEHD,
  ContentType.WAVPACK,
  ContentType.WMALOSSLESS,
]);
// the levels of the server's playback quality setting
type PlaybackQuality =
  "lossless_uncompressed" | "lossless_compressed" | "compressed";
// the items a track can be played from that have a details page, routed by
// their media type
const CONTAINER_DETAIL_PAGES = new Set<string>([
  MediaType.ALBUM,
  MediaType.ARTIST,
  MediaType.AUDIOBOOK,
  MediaType.GENRE,
  MediaType.PLAYLIST,
  MediaType.PODCAST,
  MediaType.RADIO,
]);

export function useAudioProcessingDetails(
  chain: MaybeRefOrGetter<AudioProcessingChain>,
  streamDetails: MaybeRefOrGetter<StreamDetails>,
  crossfadeIntent: MaybeRefOrGetter<CrossfadeMode | undefined> = undefined,
  queueId: MaybeRefOrGetter<string | undefined> = undefined,
  container: MaybeRefOrGetter<ItemMapping | undefined> = undefined,
) {
  const { t, locale } = useI18n({ useScope: "global" });
  const { getPresetName } = useDSPPresets({ optional: true });
  const { getIRName } = useDSPIRs({ optional: true });
  const translate: Translate = (key, values) =>
    values ? t(key, values) : t(key);
  const display = computed(() => {
    void locale.value;
    return buildAudioProcessingDetailsDisplay(
      toValue(chain),
      toValue(streamDetails),
      {
        translate,
        locale: locale.value,
        getProviderName: (providerId) => api.getProviderName(providerId),
        getProviderDomain: (providerId) =>
          api.getProviderManifest(providerId)?.domain,
        getPresetName,
        getIRName,
        getPlayerName: getPlayerDisplayName,
        players: api.players,
        canOpenSettings: authManager.hasScope(Scope.CONFIG_PLAYERS_WRITE),
        expertMode: expertMode(),
        loadDSPConfig: (playerId) => api.getDSPConfig(playerId),
      },
      toValue(crossfadeIntent),
      toValue(queueId),
      toValue(container),
    );
  });

  return {
    inputQualityTier: computed(() => display.value.inputQualityTier),
    inputQualityLabel: computed(() => display.value.inputQualityLabel),
    inputStages: computed(() => display.value.inputStages),
    processingStages: computed(() => display.value.processingStages),
    outputPaths: computed(() => display.value.outputPaths),
  };
}

export function buildAudioProcessingDetailsDisplay(
  chain: AudioProcessingChain,
  streamDetails: StreamDetails,
  dependencies: AudioProcessingDetailsDependencies,
  crossfadeIntent?: CrossfadeMode,
  // the queue the audio plays through; its normalization and crossfade rows
  // then link to its settings
  queueId?: string,
  // the album, playlist or other item the track was played from
  container?: ItemMapping,
): AudioProcessingDetailsDisplay {
  return {
    inputQualityTier: audioQualityToTier(chain.input_fidelity.quality),
    inputQualityLabel: audioQualityLabel(
      chain.input_fidelity.quality,
      dependencies.translate,
    ),
    inputStages: buildInputStages(streamDetails, dependencies, container),
    processingStages: buildProcessingStages(
      streamDetails,
      chain,
      dependencies,
      crossfadeIntent,
      queueId,
    ),
    outputPaths: chain.outputs.map((output, index) =>
      buildOutputDisplay(output, index, dependencies),
    ),
  };
}

function buildInputStages(
  streamDetails: StreamDetails,
  dependencies: AudioProcessingDetailsDependencies,
  container?: ItemMapping,
): AudioProcessingDisplayStage[] {
  const { translate } = dependencies;
  return [
    {
      key: "provider",
      providerIconDomain: streamDetails.provider,
      title: dependencies.getProviderName(streamDetails.provider),
      // the item the track was played from, under the source that streams it
      subtitleParts: container
        ? [
            translate("tooltip.playing_from", [container.name]),
            translate(container.media_type),
          ]
        : undefined,
      subtitleLink: container ? containerLink(container, translate) : undefined,
    },
    formatStage("source-format", streamDetails.audio_format, dependencies),
  ];
}

// a folder has no details page, so it is named only
function containerLink(
  container: ItemMapping,
  translate: Translate,
): AudioProcessingStageLink | undefined {
  if (!CONTAINER_DETAIL_PAGES.has(container.media_type)) return undefined;
  return {
    to: {
      name: container.media_type,
      params: { provider: container.provider, itemId: container.item_id },
    },
    label: translate("streamdetails.open_played_from", [container.name]),
  };
}

function buildProcessingStages(
  streamDetails: StreamDetails,
  chain: AudioProcessingChain,
  dependencies: AudioProcessingDetailsDependencies,
  crossfadeIntent?: CrossfadeMode,
  queueId?: string,
): AudioProcessingDisplayStage[] {
  const { translate } = dependencies;
  const stages: AudioProcessingDisplayStage[] = [];
  const queueLink: AudioProcessingStageLink | undefined =
    queueId && dependencies.canOpenSettings
      ? {
          to: { name: "editqueue", params: { queueId } },
          label: translate("open_queue_settings"),
        }
      : undefined;
  const processing = chain.queue_processing;
  // without an internal format the server hands the stream on without decoding it
  const isPassedThrough =
    processing != null &&
    processing.pcm_format == null &&
    allOutputsAreBitPerfect(chain);
  // a step the source performed is named after the service that did it
  const sourceName = dependencies.getProviderName(streamDetails.provider);
  // such a step is listed too, but it leaves the shared path direct
  let serverAltersAudio = false;
  if (
    processing?.normalization &&
    processing.normalization.mode !== VolumeNormalizationMode.DISABLED
  ) {
    stages.push({
      ...normalizationStage(
        processing.normalization,
        translate,
        dependencies.locale,
        sourceName,
      ),
      link: queueLink,
    });
    serverAltersAudio ||= normalizationAppliedByServer(
      processing.normalization,
    );
  }
  if (processing && processing.playback_speed !== 1) {
    stages.push({
      key: "playback-speed",
      icon: Gauge,
      title: translate("streamdetails.audio_processing.playback_speed", [
        formatNumber(processing.playback_speed, 2, dependencies.locale),
      ]),
    });
    serverAltersAudio = true;
  }
  const reportedCrossfadeMode = processing?.crossfade_mode;
  // Keep source attribution and a voice-over the server applied; otherwise show
  // the queue's current intent, which a passed-through stream takes no part in.
  const crossfadeMode =
    isPassedThrough ||
    reportedCrossfadeMode === CrossfadeMode.SOURCE ||
    reportedCrossfadeMode === CrossfadeMode.VOICE_OVER
      ? reportedCrossfadeMode
      : (crossfadeIntent ?? reportedCrossfadeMode);
  serverAltersAudio ||= crossfadeAppliedByServer(reportedCrossfadeMode);
  if (crossfadeMode && crossfadeMode !== CrossfadeMode.DISABLED) {
    stages.push({
      key: "crossfade",
      icon: CrossfadeIcon,
      title: translate("streamdetails.audio_processing.crossfade_title"),
      subtitleParts: [crossfadeModeLabel(crossfadeMode, translate, sourceName)],
      link: queueLink,
    });
  }
  if (processing?.overlay_active) {
    stages.push({
      key: "overlay",
      icon: AudioLines,
      title: translate("streamdetails.audio_processing.overlay_active"),
    });
    serverAltersAudio = true;
  }
  if (processing?.pcm_format) {
    const contextStage = processingContextStage(
      streamDetails.audio_format,
      processing.pcm_format,
      chain,
      !serverAltersAudio,
      translate,
      dependencies.locale,
    );
    if (contextStage) stages.unshift(contextStage);
  } else if (isPassedThrough) {
    stages.unshift(directSignalPathStage(translate));
  }
  return stages;
}

function buildOutputDisplay(
  output: AudioOutputDetails,
  index: number,
  dependencies: AudioProcessingDetailsDependencies,
): AudioProcessingOutputDisplay {
  const { translate, getPresetName, getIRName } = dependencies;
  const { dsp, player_ids: playerIds } = output;
  const stages: AudioProcessingDisplayStage[] = [];
  const dspPlayerId = dspSettingsPlayerId(playerIds, dependencies);
  const dspLink = dspSettingsLink(dspPlayerId, dependencies);
  // with the DSP off the only filter is the limiter behind a room correction, which the DSP page does not have
  const filterPlayerId =
    dsp.state === DSPState.ENABLED ? dspPlayerId : undefined;

  if (shouldShowDSPState(dsp)) {
    stages.push({
      key: `dsp-state-${index}`,
      icon: SlidersHorizontal,
      title: dspStateLabel(dsp.state, translate),
      link: dspLink,
    });
  }
  if (dsp.room_correction_name) {
    stages.push({
      key: `dsp-room-correction-${index}`,
      icon: Armchair,
      title: translate("room_correction.title"),
      subtitleParts: [dsp.room_correction_name],
      link: roomCorrectionSettingsLink(dspPlayerId, dependencies),
    });
  }
  if (dsp.preset_id) {
    stages.push({
      key: `dsp-preset-${index}`,
      icon: SlidersHorizontal,
      title:
        getPresetName(dsp.preset_id) ??
        translate("settings.dsp.presets.custom"),
      subtitleParts: [
        translate("streamdetails.audio_processing.dsp_preset_label"),
      ],
      link: dspLink,
    });
  }
  const filterStages: AudioProcessingDisplayStage[] = [];
  // a stream of more than two channels plays the impulse response of each speaker, not
  // the stereo one
  const playsStereoIR = (output.output_format?.channels ?? 2) <= 2;
  for (const [filterIndex, filter] of dsp.filters.entries()) {
    const irName =
      filter.type === DSPFilterType.CONVOLUTION && playsStereoIR
        ? getIRName(filter.ir_id)
        : undefined;
    filterStages.push({
      key: `dsp-filter-${index}-${filterIndex}`,
      icon: dspFilterIcon(filter),
      title: dspFilterStageTitle(filter, translate, dependencies.locale),
      subtitleParts: irName ? [irName] : undefined,
      link: dspFilterLink(
        filterPlayerId,
        dsp.filters,
        filterIndex,
        dependencies,
      ),
    });
  }
  const speakerDelays = speakerDelayEntries(dsp);
  if (speakerDelays.length) {
    // the details leave speaker distance out of the filters, so it goes where it is added by
    // default, which is never ahead of loudness
    filterStages.splice(newFilterIndex(dsp.filters), 0, {
      key: `dsp-speaker-distance-${index}`,
      icon: dspFilterIcon(SPEAKER_DISTANCE_STAGE_FILTER),
      title: translate("streamdetails.audio_processing.speaker_delays"),
      subtitleParts: speakerDelays.map(([channel, delayMs]) =>
        translate("streamdetails.audio_processing.speaker_delay", [
          translate(channelLabelKey(channel)),
          formatNumber(delayMs, 1, dependencies.locale),
        ]),
      ),
      link: dspFilterTypeLink(
        filterPlayerId,
        DSPFilterType.SPEAKER_DISTANCE,
        dependencies,
      ),
    });
  }
  if (dsp.loudness_bass_db !== null) {
    // the details leave loudness out of the filters, so it goes where it is added by default
    filterStages.splice(loudnessInsertIndex(dsp.filters), 0, {
      key: `dsp-loudness-${index}`,
      icon: dspFilterIcon(LOUDNESS_STAGE_FILTER),
      title: loudnessStageTitle(
        dsp.loudness_bass_db,
        translate,
        dependencies.locale,
      ),
      link: dspFilterTypeLink(
        filterPlayerId,
        DSPFilterType.LOUDNESS,
        dependencies,
      ),
    });
  }
  stages.push(...filterStages);

  if (output.source_channel) {
    // ALL marks the fold-down of both source channels, so there is no single
    // source channel to name here
    const mixedToMono = output.source_channel === AudioChannel.ALL;
    stages.push({
      key: `source-channel-${index}`,
      icon: mixedToMono ? Merge : Split,
      title: mixedToMono
        ? translate("streamdetails.audio_processing.mixed_to_mono")
        : translate("streamdetails.audio_processing.source_channel", [
            sourceChannelLabel(output.source_channel, translate),
          ]),
    });
  }
  stages.push(finalOutputStage(output, index, dependencies));

  return {
    key: playerIds.join("|") || `output-${index}`,
    playerIds,
    qualityTier: audioQualityToTier(output.fidelity.quality),
    qualityLabel: audioQualityLabel(output.fidelity.quality, translate),
    stages,
    destination: destinationStage(playerIds, dependencies),
  };
}

function destinationStage(
  playerIds: string[],
  dependencies: AudioProcessingDetailsDependencies,
): AudioProcessingDisplayStage {
  if (playerIds.length === 0) {
    return {
      key: "destination",
      icon: Speaker,
      title: dependencies.translate(
        "streamdetails.audio_processing.destination_unavailable",
      ),
    };
  }
  const destinations = resolveDestinations(playerIds, dependencies);
  const primary = destinations[0];
  const additionalDestinationCount = destinations.length - 1;
  const stage = {
    key: "destination",
    title:
      additionalDestinationCount > 0
        ? `${primary.name} +${additionalDestinationCount}`
        : primary.name,
    details:
      additionalDestinationCount > 0
        ? destinations.map((destination) => destination.name)
        : undefined,
  };
  const providerIconDomain = commonDestinationProviderDomain(destinations);
  return providerIconDomain
    ? { ...stage, providerIconDomain }
    : { ...stage, icon: Speaker };
}

// DSP is set per speaker, so an output that feeds several speakers has no
// single settings page to open
function dspSettingsPlayerId(
  playerIds: string[],
  dependencies: AudioProcessingDetailsDependencies,
): string | undefined {
  if (!dependencies.canOpenSettings) return undefined;
  const destinations = resolveDestinations(playerIds, dependencies);
  if (destinations.length !== 1) return undefined;
  const { playerId } = destinations[0];
  // a player the frontend does not know has no settings page to open
  return dependencies.players[playerId] ? playerId : undefined;
}

function dspSettingsLink(
  playerId: string | undefined,
  dependencies: AudioProcessingDetailsDependencies,
): AudioProcessingStageLink | undefined {
  if (!playerId) return undefined;
  return {
    to: dspSettingsRoute(playerId),
    label: dependencies.translate("open_dsp_settings"),
  };
}

function roomCorrectionSettingsLink(
  playerId: string | undefined,
  dependencies: AudioProcessingDetailsDependencies,
): AudioProcessingStageLink | undefined {
  if (!playerId) return undefined;
  return {
    to: { name: "playerroomcorrection", params: { playerId } },
    label: dependencies.translate("open_room_correction"),
  };
}

function dspSettingsRoute(playerId: string, stage?: number): RouteLocationRaw {
  return {
    name: "editplayerdsp",
    params: { playerId },
    ...(stage === undefined
      ? {}
      : { query: { [DSP_STAGE_QUERY_KEY]: String(stage) } }),
  };
}

// Opens the one filter of this type in the player's DSP config; without one the page opens
// as it otherwise does.
function dspFilterTypeLink(
  playerId: string | undefined,
  type: DSPFilterType,
  dependencies: AudioProcessingDetailsDependencies,
): AudioProcessingStageLink | undefined {
  if (!playerId) return undefined;
  const link = dspSettingsLink(playerId, dependencies)!;
  return {
    ...link,
    resolve: async () => {
      // the page loads the config again and reports a failure itself
      const config = await dependencies
        .loadDSPConfig(playerId)
        .catch(() => undefined);
      const position = config?.filters.findIndex(
        (filter) => filter.type === type,
      );
      return position === undefined || position === -1
        ? link.to
        : dspSettingsRoute(playerId, position);
    },
  };
}

// Opens the filter itself, found in the player's DSP config by its settings
// when clicked; without a match the page opens as it otherwise does.
function dspFilterLink(
  playerId: string | undefined,
  shownFilters: DSPFilter[],
  shownIndex: number,
  dependencies: AudioProcessingDetailsDependencies,
): AudioProcessingStageLink | undefined {
  if (!playerId) return undefined;
  const link = dspSettingsLink(playerId, dependencies)!;
  const filter = shownFilters[shownIndex];
  const occurrence = shownFilters
    .slice(0, shownIndex)
    .filter((shown) => areDspFilterEqual(shown, filter)).length;
  return {
    ...link,
    resolve: async () => {
      // the page loads the config again and reports a failure itself
      const config = await dependencies
        .loadDSPConfig(playerId)
        .catch(() => undefined);
      const position =
        config && dspFilterPosition(config.filters, filter, occurrence);
      return position === undefined
        ? link.to
        : dspSettingsRoute(playerId, position);
    },
  };
}

interface ResolvedDestination {
  playerId: string;
  name: string;
  providerDomain?: string;
}

function resolveDestinations(
  playerIds: string[],
  dependencies: AudioProcessingDetailsDependencies,
): ResolvedDestination[] {
  const destinations: ResolvedDestination[] = [];
  const seenPlayerIds = new Set<string>();
  for (const playerId of playerIds) {
    const resolved = resolveDestination(playerId, dependencies);
    const resolvedPlayerId = resolved?.player.player_id ?? playerId;
    if (seenPlayerIds.has(resolvedPlayerId)) continue;
    seenPlayerIds.add(resolvedPlayerId);
    destinations.push({
      playerId: resolvedPlayerId,
      name: resolved
        ? dependencies.getPlayerName(resolved.player)
        : dependencies.translate(
            "streamdetails.audio_processing.destination_unknown",
            [playerId],
          ),
      providerDomain: resolved?.providerDomain,
    });
  }
  return destinations;
}

interface DestinationResolution {
  player: AudioProcessingDisplayPlayer;
  providerDomain?: string;
}

function resolveDestination(
  playerId: string,
  dependencies: AudioProcessingDetailsDependencies,
): DestinationResolution | undefined {
  for (const player of Object.values(dependencies.players)) {
    if (player.player_id === playerId) continue;
    const protocol = player.output_protocols.find(
      (outputProtocol) =>
        !outputProtocol.is_native &&
        outputProtocol.output_protocol_id === playerId,
    );
    if (!protocol) continue;
    return {
      player,
      providerDomain: protocol.protocol_domain,
    };
  }

  const player = dependencies.players[playerId];
  if (!player) return undefined;
  const activeProtocolId = player.active_output_protocol;
  if (
    !activeProtocolId ||
    activeProtocolId === "native" ||
    activeProtocolId === player.player_id
  ) {
    return {
      player,
      providerDomain: playerProviderDomain(player, dependencies),
    };
  }

  const activeProtocol = player.output_protocols.find(
    (protocol) => protocol.output_protocol_id === activeProtocolId,
  );
  return {
    player,
    providerDomain: activeProtocol?.protocol_domain,
  };
}

function playerProviderDomain(
  player: AudioProcessingDisplayPlayer | undefined,
  dependencies: AudioProcessingDetailsDependencies,
): string | undefined {
  return player ? dependencies.getProviderDomain(player.provider) : undefined;
}

function commonDestinationProviderDomain(
  destinations: ResolvedDestination[],
): string | undefined {
  const domain = destinations[0]?.providerDomain;
  return domain &&
    destinations.every((destination) => destination.providerDomain === domain)
    ? domain
    : undefined;
}

function normalizationStage(
  normalization: AudioNormalizationDetails,
  translate: Translate,
  locale: string,
  sourceName: string,
): AudioProcessingDisplayStage {
  // the source names neither a target nor a measurement, so it has no details to show
  const details: string[] =
    normalization.mode === VolumeNormalizationMode.SOURCE
      ? []
      : [
          translate("streamdetails.audio_processing.measurement_source", [
            measurementSourceLabel(normalization.measurement_source, translate),
          ]),
        ];
  addDetail(
    details,
    "streamdetails.audio_processing.target_lufs",
    normalization.target_lufs,
    translate,
    locale,
  );
  addDetail(
    details,
    "streamdetails.audio_processing.measured_lufs",
    normalization.measured_lufs,
    translate,
    locale,
  );
  addDetail(
    details,
    "streamdetails.audio_processing.applied_gain_db",
    normalization.applied_gain_db,
    translate,
    locale,
  );
  return {
    key: "normalization",
    icon: AudioLines,
    title: translate("streamdetails.audio_processing.normalization_title"),
    subtitleParts: [
      normalizationModeLabel(normalization.mode, translate, sourceName),
    ],
    details,
  };
}

function processingContextStage(
  sourceFormat: AudioFormat,
  internalFormat: AudioFormat,
  chain: AudioProcessingChain,
  sharedPathIsDirect: boolean,
  translate: Translate,
  locale: string,
): AudioProcessingDisplayStage | undefined {
  const internalCodec = audioFormatCodec(internalFormat);
  const internalFormatDetail = translate(
    "streamdetails.audio_processing.internal_format_detail",
    [internalFormatSummary(internalFormat, translate, locale)],
  );

  if (
    FLOAT_PCM_CONTENT_TYPES.has(internalCodec) &&
    !FLOAT_PCM_CONTENT_TYPES.has(audioFormatCodec(sourceFormat))
  ) {
    const details = [
      translate("streamdetails.audio_processing.processing_headroom_detail"),
      internalFormatDetail,
    ];
    const reasons = processingHeadroomReasons(chain, translate);
    if (reasons.length > 0) {
      details.push(
        translate(
          "streamdetails.audio_processing.processing_headroom_reasons",
          [reasons.join(", ")],
        ),
      );
    }
    return {
      key: "pcm-format",
      icon: Gauge,
      title: translate("streamdetails.audio_processing.processing_headroom"),
      subtitleParts: [contentTypeLabel(internalCodec, translate)],
      atomicSubtitleParts: true,
      details,
    };
  }

  if (
    sharedPathIsDirect &&
    !hasMeaningfulInternalConversion(sourceFormat, internalFormat)
  ) {
    if (!allOutputsAreBitPerfect(chain)) {
      return {
        key: "pcm-format",
        icon: FileAudio,
        title: translate("streamdetails.audio_processing.no_shared_transforms"),
        details: [
          translate(
            "streamdetails.audio_processing.no_shared_transforms_detail",
          ),
          internalFormatDetail,
        ],
      };
    }
    return directSignalPathStage(translate, internalFormatDetail);
  }

  if (hasMeaningfulInternalConversion(sourceFormat, internalFormat)) {
    return {
      key: "pcm-format",
      icon: FileAudio,
      title: translate(
        "streamdetails.audio_processing.internal_format_conversion",
      ),
      subtitleParts: [internalFormatPrimaryLabel(internalFormat, translate)],
      atomicSubtitleParts: true,
      details: [
        translate(
          "streamdetails.audio_processing.internal_format_conversion_detail",
        ),
        internalFormatDetail,
      ],
    };
  }
  return undefined;
}

function directSignalPathStage(
  translate: Translate,
  internalFormatDetail?: string,
): AudioProcessingDisplayStage {
  return {
    key: "pcm-format",
    icon: FileAudio,
    title: translate("streamdetails.audio_processing.direct_signal_path"),
    details: [
      translate("streamdetails.audio_processing.direct_signal_path_detail"),
      ...(internalFormatDetail ? [internalFormatDetail] : []),
      translate(
        "streamdetails.audio_processing.direct_signal_path_inactive_detail",
      ),
    ],
  };
}

function allOutputsAreBitPerfect(chain: AudioProcessingChain): boolean {
  return Boolean(
    chain.outputs.length &&
    chain.outputs.every((output) => output.fidelity.bit_perfect === true),
  );
}

function finalOutputStage(
  output: AudioOutputDetails,
  index: number,
  dependencies: AudioProcessingDetailsDependencies,
): AudioProcessingDisplayStage {
  const { translate, locale } = dependencies;
  const format = output.output_format;
  const details = format ? audioFormatDetails(format, translate, locale) : [];
  details.push(
    outputFidelityDetail(
      output.fidelity.bit_perfect,
      output.output_format,
      translate,
    ),
  );
  return {
    key: `output-format-${index}`,
    icon: FileIcon,
    ...(format
      ? formatStageText(
          format,
          output.fidelity.bit_perfect === true,
          dependencies,
        )
      : { title: translate("streamdetails.audio_processing.unknown_format") }),
    atomicSubtitleParts: true,
    badge:
      output.fidelity.bit_perfect === true
        ? translate("streamdetails.audio_processing.bit_perfect_badge")
        : undefined,
    dolbyAtmos: format?.spatial_format === SpatialFormat.DOLBY_ATMOS,
    details,
  };
}

function formatStage(
  key: string,
  format: AudioFormat,
  dependencies: AudioProcessingDetailsDependencies,
): AudioProcessingDisplayStage {
  return {
    key,
    icon: FileIcon,
    ...formatStageText(format, true, dependencies),
    atomicSubtitleParts: true,
    dolbyAtmos: format.spatial_format === SpatialFormat.DOLBY_ATMOS,
    details: audioFormatDetails(
      format,
      dependencies.translate,
      dependencies.locale,
    ),
  };
}

/**
 * The title and subtitle of a format step: the quality level of its codec,
 * with what tells its quality under it in expert mode. A lossy stream that
 * comes from the source as it is (the source itself or a bit-perfect output)
 * is not called high quality, as it can be a low bit rate stream.
 */
function formatStageText(
  format: AudioFormat,
  isSourceStream: boolean,
  dependencies: AudioProcessingDetailsDependencies,
): Pick<AudioProcessingDisplayStage, "title" | "subtitleParts"> {
  const { translate, locale } = dependencies;
  const codecLabel = audioFormatTitle(format, translate);
  const sampleParts = audioFormatSampleParts(format, translate, locale);
  const bitRateParts = audioFormatBitRateParts(format, translate, locale);
  const quality = playbackQualityOf(audioFormatCodec(format));
  if (!quality) {
    return {
      title: codecLabel,
      subtitleParts: dependencies.expertMode
        ? [...sampleParts, ...bitRateParts]
        : undefined,
    };
  }
  const qualityKey =
    isSourceStream && quality === "compressed" ? "compressed_source" : quality;
  const surroundParts =
    format.channels > 2
      ? [audioChannelCountLabel(format.channels, translate)]
      : [];
  // a lossy format is as good as its codec and bit rate, a lossless one as its samples
  const technicalParts =
    quality === "compressed"
      ? [codecLabel, ...bitRateParts, ...surroundParts]
      : sampleParts;
  return {
    title: translate(
      `streamdetails.audio_processing.playback_quality.${qualityKey}`,
    ),
    subtitleParts: dependencies.expertMode ? technicalParts : undefined,
  };
}

// undefined for a codec in neither class, such as one that only names a container
function playbackQualityOf(codec: string): PlaybackQuality | undefined {
  if (LOSSY_AUDIO_CODECS.has(codec)) return "compressed";
  if (!LOSSLESS_CODECS.has(codec)) return undefined;
  return LOSSLESS_COMPRESSED_CODECS.has(codec)
    ? "lossless_compressed"
    : "lossless_uncompressed";
}

function outputFidelityDetail(
  bitPerfect: boolean | null,
  format: AudioFormat | null,
  translate: Translate,
): string {
  if (bitPerfect === true) {
    return translate("streamdetails.audio_processing.bit_perfect_detail");
  }
  if (bitPerfect === false) {
    if (format && LOSSY_AUDIO_CODECS.has(audioFormatCodec(format))) {
      return translate("streamdetails.audio_processing.lossy_output_detail");
    }
    return translate("streamdetails.audio_processing.samples_changed_detail");
  }
  return translate("streamdetails.audio_processing.bit_perfect_unknown_detail");
}

function dspFilterStageTitle(
  filter: DSPFilter,
  translate: Translate,
  locale: string,
): string {
  if (filter.type === DSPFilterType.GAIN) {
    return translate("streamdetails.gain", [
      formatNumber(filter.gain, 1, locale),
    ]);
  }
  return dspFilterText(filter);
}

// stands in for the loudness filter the details leave out, to pick its icon
const LOUDNESS_STAGE_FILTER: LoudnessFilter = {
  type: DSPFilterType.LOUDNESS,
  enabled: true,
  reference_volume: null,
};

const SPEAKER_DISTANCE_STAGE_FILTER: SpeakerDistanceFilter = {
  type: DSPFilterType.SPEAKER_DISTANCE,
  enabled: true,
  distances: {},
};

function speakerDelayEntries(dsp: AudioDSPDetails): [AudioChannel, number][] {
  return Object.entries(dsp.speaker_delays_ms) as [AudioChannel, number][];
}

function loudnessStageTitle(
  bassDb: number,
  translate: Translate,
  locale: string,
): string {
  return bassDb > 0
    ? translate("streamdetails.audio_processing.loudness", [
        formatNumber(bassDb, 1, locale),
      ])
    : translate("streamdetails.audio_processing.loudness_none");
}

function shouldShowDSPState(dsp: AudioDSPDetails): boolean {
  return dsp.state !== DSPState.DISABLED || hasDSPConfiguration(dsp);
}

function hasDSPConfiguration(dsp: AudioDSPDetails): boolean {
  return Boolean(
    dsp.preset_id || dsp.filters.length || dsp.loudness_bass_db !== null,
  );
}

function hasActiveDSPTransform(dsp: AudioDSPDetails): boolean {
  return Boolean(
    dsp.state === DSPState.ENABLED &&
    (dsp.preset_id ||
      dsp.loudness_bass_db !== null ||
      speakerDelayEntries(dsp).length ||
      dsp.filters.some((filter) => filter.enabled !== false)),
  );
}

/** Whether a room correction plays, which it does with the DSP on or off. */
function playsRoomCorrection(dsp: AudioDSPDetails): boolean {
  return Boolean(
    dsp.room_correction_name ||
    // a preview has no name, but with the DSP off only its limiter is listed
    (dsp.state !== DSPState.ENABLED &&
      dsp.filters.some((filter) => filter.enabled !== false)),
  );
}

function processingHeadroomReasons(
  chain: AudioProcessingChain,
  translate: Translate,
): string[] {
  const reasons = new Set<string>();
  const processing = chain.queue_processing;
  if (normalizationAppliedByServer(processing?.normalization)) {
    reasons.add(
      translate("streamdetails.audio_processing.normalization_title"),
    );
  }
  if (processing && processing.playback_speed !== 1) {
    reasons.add(
      translate("streamdetails.audio_processing.playback_speed_title"),
    );
  }
  if (crossfadeAppliedByServer(processing?.crossfade_mode)) {
    reasons.add(translate("streamdetails.audio_processing.crossfade_title"));
  }
  if (processing?.overlay_active) {
    reasons.add(translate("streamdetails.audio_processing.overlay_title"));
  }
  for (const output of chain.outputs) {
    if (playsRoomCorrection(output.dsp)) {
      reasons.add(translate("room_correction.title"));
    }
    if (hasActiveDSPTransform(output.dsp)) {
      reasons.add(translate("streamdetails.audio_processing.dsp_title"));
    }
  }
  return [...reasons];
}

/**
 * Whether the server itself corrected the level, rather than the source.
 *
 * A step the source performed is reported for context, but the server applied
 * nothing: it neither reserved headroom for it nor altered the samples.
 */
function normalizationAppliedByServer(
  normalization: AudioNormalizationDetails | null | undefined,
): boolean {
  return (
    !!normalization &&
    normalization.mode !== VolumeNormalizationMode.DISABLED &&
    normalization.mode !== VolumeNormalizationMode.SOURCE
  );
}

/**
 * Whether the server itself mixed the overlap, rather than the source.
 */
function crossfadeAppliedByServer(mode: CrossfadeMode | undefined): boolean {
  return (
    mode !== undefined &&
    mode !== CrossfadeMode.DISABLED &&
    mode !== CrossfadeMode.SOURCE
  );
}

function addDetail(
  details: string[],
  key: string,
  value: number | null | undefined,
  translate: Translate,
  locale: string,
): void {
  if (typeof value === "number") {
    details.push(translate(key, [formatNumber(value, 2, locale)]));
  }
}

function audioFormatTitle(format: AudioFormat, translate: Translate): string {
  return contentTypeLabel(audioFormatCodec(format), translate);
}

function audioFormatSampleParts(
  format: AudioFormat,
  translate: Translate,
  locale: string,
): string[] {
  const codec = audioFormatCodec(format);
  const parts: string[] = [];
  if (format.sample_rate > 0) {
    parts.push(
      translate("streamdetails.audio_processing.sample_rate", [
        formatNumber(format.sample_rate / 1000, 1, locale),
      ]),
    );
  }
  if (format.bit_depth > 0 && !FLOAT_PCM_CONTENT_TYPES.has(codec)) {
    parts.push(
      translate("streamdetails.audio_processing.bit_depth", [format.bit_depth]),
    );
  }
  if (format.channels > 0) {
    parts.push(audioChannelCountLabel(format.channels, translate));
  }
  return parts;
}

function audioFormatBitRateParts(
  format: AudioFormat,
  translate: Translate,
  locale: string,
): string[] {
  if (format.bit_rate <= 0 || PCM_CONTENT_TYPES.has(audioFormatCodec(format))) {
    return [];
  }
  return [
    translate("streamdetails.audio_processing.bit_rate", [
      formatNumber(format.bit_rate, 1, locale),
    ]),
  ];
}

function internalFormatPrimaryLabel(
  format: AudioFormat,
  translate: Translate,
): string {
  const codec = audioFormatCodec(format);
  if (
    PCM_CONTENT_TYPES.has(codec) &&
    !FLOAT_PCM_CONTENT_TYPES.has(codec) &&
    format.bit_depth > 0
  ) {
    return translate("streamdetails.audio_processing.integer_pcm", [
      format.bit_depth,
    ]);
  }
  return contentTypeLabel(codec, translate);
}

function internalFormatSummary(
  format: AudioFormat,
  translate: Translate,
  locale: string,
): string {
  const codec = audioFormatCodec(format);
  const parts = [internalFormatPrimaryLabel(format, translate)];
  if (!PCM_CONTENT_TYPES.has(codec) && format.bit_depth > 0) {
    parts.push(
      translate("streamdetails.audio_processing.bit_depth", [format.bit_depth]),
    );
  }
  if (format.sample_rate > 0) {
    parts.push(
      translate("streamdetails.audio_processing.sample_rate", [
        formatNumber(format.sample_rate / 1000, 1, locale),
      ]),
    );
  }
  if (format.channels > 0) {
    parts.push(audioChannelCountLabel(format.channels, translate));
  }
  return parts.join(" · ");
}

function hasMeaningfulInternalConversion(
  sourceFormat: AudioFormat,
  internalFormat: AudioFormat,
): boolean {
  if (
    formatValueDiffers(sourceFormat.sample_rate, internalFormat.sample_rate) ||
    internalNarrowsBitDepth(sourceFormat, internalFormat) ||
    formatValueDiffers(sourceFormat.channels, internalFormat.channels)
  ) {
    return true;
  }
  const sourceCodec = audioFormatCodec(sourceFormat);
  const internalCodec = audioFormatCodec(internalFormat);
  return (
    PCM_CONTENT_TYPES.has(sourceCodec) &&
    PCM_CONTENT_TYPES.has(internalCodec) &&
    sourceCodec !== internalCodec
  );
}

function formatValueDiffers(
  sourceValue: number,
  internalValue: number,
): boolean {
  return sourceValue > 0 && internalValue > 0 && sourceValue !== internalValue;
}

// a wider internal container carries the source samples untouched: it is either
// processing headroom or a provider that decoded upstream and handed over PCM
// wider than the tier it advertises. Only narrowing drops bits.
function internalNarrowsBitDepth(
  sourceFormat: AudioFormat,
  internalFormat: AudioFormat,
): boolean {
  return (
    sourceFormat.bit_depth > 0 &&
    internalFormat.bit_depth > 0 &&
    internalFormat.bit_depth < sourceFormat.bit_depth
  );
}

function audioFormatCodec(format: AudioFormat): string {
  return format.codec_type && format.codec_type !== ContentType.UNKNOWN
    ? format.codec_type
    : format.content_type;
}

function audioChannelCountLabel(
  channels: number,
  translate: Translate,
): string {
  if (channels === 1) {
    return translate("streamdetails.audio_processing.mono");
  }
  if (channels === 2) {
    return translate("streamdetails.audio_processing.stereo");
  }
  if (channels === 6) return ChannelLayout.LAYOUT_5_1;
  if (channels === 8) return ChannelLayout.LAYOUT_7_1;
  return translate("streamdetails.audio_processing.channel_count", [channels]);
}

function audioFormatDetails(
  format: AudioFormat,
  translate: Translate,
  locale: string,
): string[] {
  const details: string[] = [];
  if (format.codec_type && format.codec_type !== ContentType.UNKNOWN) {
    details.push(
      translate("streamdetails.file_info.codec", [
        contentTypeLabel(format.codec_type, translate),
      ]),
    );
  }
  details.push(
    translate("streamdetails.file_info.container", [
      contentTypeLabel(format.content_type, translate),
    ]),
  );
  if (format.bit_depth > 0) {
    details.push(
      translate("streamdetails.file_info.bit_depth", [format.bit_depth]),
    );
  }
  if (format.sample_rate > 0) {
    details.push(
      translate("streamdetails.file_info.sample_rate", [
        formatNumber(format.sample_rate / 1000, 1, locale),
      ]),
    );
  }
  if (format.channels > 0) {
    details.push(
      translate("streamdetails.file_info.channels", [format.channels]),
    );
  }
  if (format.bit_rate > 0) {
    details.push(
      translate("streamdetails.file_info.bit_rate", [
        formatNumber(format.bit_rate, 1, locale),
      ]),
    );
  }
  return details;
}

function contentTypeLabel(
  contentType: string | undefined,
  translate: Translate,
): string {
  if (
    !contentType ||
    contentType === ContentType.UNKNOWN ||
    !KNOWN_CONTENT_TYPES.has(contentType)
  ) {
    return translate("streamdetails.audio_processing.unknown_format");
  }
  if (contentType === ContentType.PCM_F32LE) {
    return translate("streamdetails.audio_processing.float_pcm_32");
  }
  if (contentType === ContentType.PCM_F64LE) {
    return translate("streamdetails.audio_processing.float_pcm_64");
  }
  if (PCM_CONTENT_TYPES.has(contentType)) {
    return translate("streamdetails.audio_processing.pcm");
  }
  return contentType.toUpperCase();
}

function audioQualityLabel(
  quality: string | undefined,
  translate: Translate,
): string {
  switch (quality) {
    case AudioQuality.LOW:
      return translate("streamdetails.audio_processing.quality.low");
    case AudioQuality.STANDARD:
      return translate("streamdetails.audio_processing.quality.standard");
    case AudioQuality.LOSSLESS:
      return translate("streamdetails.audio_processing.quality.lossless");
    case AudioQuality.HI_RES:
      return translate("streamdetails.audio_processing.quality.hi_res");
    default:
      return translate("streamdetails.audio_processing.quality.unknown");
  }
}

function normalizationModeLabel(
  mode: string | undefined,
  translate: Translate,
  sourceName: string,
): string {
  switch (mode) {
    case VolumeNormalizationMode.DISABLED:
      return translate(
        "streamdetails.audio_processing.normalization_mode.disabled",
      );
    case VolumeNormalizationMode.DYNAMIC:
      return translate(
        "streamdetails.audio_processing.normalization_mode.dynamic",
      );
    case VolumeNormalizationMode.MEASUREMENT_ONLY:
      return translate(
        "streamdetails.audio_processing.normalization_mode.measurement_only",
      );
    case VolumeNormalizationMode.FALLBACK_FIXED_GAIN:
      return translate(
        "streamdetails.audio_processing.normalization_mode.fallback_fixed_gain",
      );
    case VolumeNormalizationMode.FIXED_GAIN:
      return translate(
        "streamdetails.audio_processing.normalization_mode.fixed_gain",
      );
    case VolumeNormalizationMode.FALLBACK_DYNAMIC:
      return translate(
        "streamdetails.audio_processing.normalization_mode.fallback_dynamic",
      );
    case VolumeNormalizationMode.SOURCE:
      return translate(
        "streamdetails.audio_processing.normalization_mode.source",
        [sourceName],
      );
    default:
      return translate("streamdetails.audio_processing.unknown");
  }
}

function measurementSourceLabel(
  source: string | undefined,
  translate: Translate,
): string {
  const knownSources = ["track", "album", "live", "fallback"];
  if (!source || !knownSources.includes(source)) {
    return translate("streamdetails.audio_processing.unknown");
  }
  return translate(`streamdetails.audio_processing.measurement.${source}`);
}

function crossfadeModeLabel(
  mode: string,
  translate: Translate,
  sourceName: string,
): string {
  switch (mode) {
    case CrossfadeMode.SMART_CROSSFADE:
      return translate("streamdetails.audio_processing.crossfade_mode.smart");
    case CrossfadeMode.STANDARD_CROSSFADE:
      return translate(
        "streamdetails.audio_processing.crossfade_mode.standard",
      );
    case CrossfadeMode.VOICE_OVER:
      return translate(
        "streamdetails.audio_processing.crossfade_mode.voice_over",
      );
    case CrossfadeMode.DISABLED:
      return translate(
        "streamdetails.audio_processing.crossfade_mode.disabled",
      );
    case CrossfadeMode.SOURCE:
      return translate("streamdetails.audio_processing.crossfade_mode.source", [
        sourceName,
      ]);
    default:
      return translate("streamdetails.audio_processing.unknown");
  }
}

function dspStateLabel(
  state: string | undefined,
  translate: Translate,
): string {
  switch (state) {
    case DSPState.ENABLED:
      return translate("streamdetails.audio_processing.dsp_state.enabled");
    case DSPState.DISABLED:
      return translate("streamdetails.audio_processing.dsp_state.disabled");
    case DSPState.DISABLED_BY_UNSUPPORTED_GROUP:
      return translate(
        "streamdetails.audio_processing.dsp_state.disabled_by_unsupported_group",
      );
    default:
      return translate("streamdetails.audio_processing.dsp_state.unknown");
  }
}

function sourceChannelLabel(channel: string, translate: Translate): string {
  switch (channel) {
    case AudioChannel.FL:
      return translate("streamdetails.audio_processing.source_channel_left");
    case AudioChannel.FR:
      return translate("streamdetails.audio_processing.source_channel_right");
    default:
      return translate("streamdetails.audio_processing.unknown");
  }
}
