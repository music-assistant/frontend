/// constants
export const SECURE_STRING_SUBSTITUTE = "this_value_is_encrypted";
export const MASS_LOGO_ONLINE =
  "https://github.com/home-assistant/brands/raw/master/core_integrations/music_assistant/icon%402x.png";
export const PLAYER_CONTROL_NONE = "none";

/// dsp
export enum AudioChannel {
  ALL = "ALL",
  FL = "FL",
  FR = "FR",
  FC = "FC",
  LFE = "LFE",
  BL = "BL",
  BR = "BR",
  SL = "SL",
  SR = "SR",
  UNKNOWN = "unknown",
}

export enum DSPFilterType {
  PARAMETRIC_EQ = "parametric_eq",
  TONE_CONTROL = "tone_control",
  GAIN = "gain",
  BALANCE = "balance",
  TRANSPOSE = "transpose",
  SAFETY_LIMITER = "safety_limiter",
  COMPRESSOR = "compressor",
  HIGH_LOW_PASS = "high_low_pass",
  CONVOLUTION = "convolution",
  STEREO_WIDTH = "stereo_width",
  CROSSFEED = "crossfeed",
  LOUDNESS = "loudness",
  SPEAKER_DISTANCE = "speaker_distance",
}

export enum HighLowPassMode {
  HIGH_PASS = "high_pass",
  LOW_PASS = "low_pass",
}

export enum ParametricEQBandType {
  PEAK = "peak",
  HIGH_SHELF = "high_shelf",
  LOW_SHELF = "low_shelf",
  HIGH_PASS = "high_pass",
  LOW_PASS = "low_pass",
  NOTCH = "notch",
}

// Base interface for all DSP filters
export interface DSPFilterBase {
  type: DSPFilterType;
  enabled: boolean;
}

export interface ParametricEQBand {
  frequency: number;
  q: number;
  gain: number;
  type: ParametricEQBandType;
  enabled: boolean;
  channel: AudioChannel;
}

// Specific filter types
export interface ParametricEQFilter extends DSPFilterBase {
  preamp?: number | null;
  per_channel_preamp: Partial<Record<AudioChannel, number>>;
  type: DSPFilterType.PARAMETRIC_EQ;
  bands: Array<ParametricEQBand>;
}

export interface ToneControlFilter extends DSPFilterBase {
  type: DSPFilterType.TONE_CONTROL;
  bass_level: number;
  mid_level: number;
  treble_level: number;
}

export interface GainFilter extends DSPFilterBase {
  type: DSPFilterType.GAIN;
  gain: number;
}

export interface BalanceFilter extends DSPFilterBase {
  type: DSPFilterType.BALANCE;
  balance: number;
}

export interface TransposeFilter extends DSPFilterBase {
  type: DSPFilterType.TRANSPOSE;
  // Key shift in semitones, -12.0 to +12.0. Fractional values are valid.
  semitones: number;
}

// All values are in user-facing units (dB/ms/ratio); the server converts to
// ffmpeg parameters, so the UI must never send anything else.
export interface SafetyLimiterFilter extends DSPFilterBase {
  type: DSPFilterType.SAFETY_LIMITER;
  ceiling: number;
}

export interface CompressorFilter extends DSPFilterBase {
  type: DSPFilterType.COMPRESSOR;
  threshold: number;
  ratio: number;
  attack: number;
  release: number;
  knee: number;
  makeup: number;
}

// Slope in dB/octave. Each biquad section is 12 dB/oct, so the filter is a
// cascade of 1/2/4 sections. The server coerces anything else to 12 without
// reporting an error, so only these three values may be sent.
export type HighLowPassSlope = 12 | 24 | 48;

// A first-class high-pass / low-pass filter. `frequency` is the cutoff in Hz,
// 20..20000.
export interface HighLowPassFilter extends DSPFilterBase {
  type: DSPFilterType.HIGH_LOW_PASS;
  mode: HighLowPassMode;
  frequency: number;
  slope: HighLowPassSlope;
  // on a 5.1 or 7.1 stream ALL leaves the LFE alone
  channel: AudioChannel;
}

// Applies a stored impulse response to the audio. `ir_id` references an entry
// in the server-side IR library; an empty string is valid and means "none
// selected", which makes the filter a no-op. `gain` trims the output level,
// since an impulse response changes overall loudness (-60..60 dB).
export interface ConvolutionFilter extends DSPFilterBase {
  type: DSPFilterType.CONVOLUTION;
  ir_id: string;
  gain: number;
  // the impulse response of each speaker of a 5.1 or 7.1 stream, which leaves `ir_id` out; a
  // speaker without one is not convolved
  per_channel_irs: Partial<Record<AudioChannel, string>>;
}

// Distance from the listener to each speaker, in metres (0..50). The nearest speaker gets
// the largest delay and the farthest none; a speaker without a distance is not delayed.
export interface SpeakerDistanceFilter extends DSPFilterBase {
  type: DSPFilterType.SPEAKER_DISTANCE;
  distances: Partial<Record<AudioChannel, number>>;
}

// Metadata of a stored impulse response. Everything but `name` is probed from
// the file server-side and is informational only.
export interface DSPIRMetadata {
  ir_id: string;
  name: string;
  sample_rate: number;
  channels: number;
  duration: number | null;
}

export interface StereoWidthFilter extends DSPFilterBase {
  type: DSPFilterType.STEREO_WIDTH;
  // 0.0 mono, 1.0 unchanged, 2.0 widest
  width: number;
}

export interface CrossfeedFilter extends DSPFilterBase {
  type: DSPFilterType.CROSSFEED;
  strength: number;
  soundstage: number;
}

// Adds bass as the player's volume drops, at most one per list
export interface LoudnessFilter extends DSPFilterBase {
  type: DSPFilterType.LOUDNESS;
  // volume (1-100) at which loudness adds no bass, null until loudness is switched on and the
  // server sets it from the player's volume
  reference_volume: number | null;
}

// Union type for all possible filters
export type DSPFilter =
  | ParametricEQFilter
  | ToneControlFilter
  | GainFilter
  | BalanceFilter
  | TransposeFilter
  | SafetyLimiterFilter
  | CompressorFilter
  | HighLowPassFilter
  | ConvolutionFilter
  | StereoWidthFilter
  | CrossfeedFilter
  | LoudnessFilter
  | SpeakerDistanceFilter;

// Main DSP chain configuration
export interface DSPConfig {
  enabled: boolean;
  filters: DSPFilter[];
  // deprecated: replaced by a Gain filter at the start of the filters, no longer applied
  // TODO: remove after the 2.13 release
  input_gain: number;
  // deprecated: replaced by a Gain filter at the end of the filters, ahead of a last Safety
  // Limiter, no longer applied
  // TODO: remove after the 2.13 release
  output_gain: number;
  preset_id?: string | null;
}

// DSPConfigPreset represents a preset configuration for DSP
export interface DSPConfigPreset {
  preset_id?: string | null;
  name: string;
  config: DSPConfig;
}

export enum DSPState {
  ENABLED = "enabled",
  DISABLED = "disabled",
  DISABLED_BY_UNSUPPORTED_GROUP = "disabled_by_unsupported_group",
  UNKNOWN = "unknown",
}

/// enums

export enum MediaType {
  ARTIST = "artist",
  ALBUM = "album",
  TRACK = "track",
  PLAYLIST = "playlist",
  RADIO = "radio",
  AUDIOBOOK = "audiobook",
  AUDIO_SOURCE = "audio_source",
  SOUND_EFFECT = "sound_effect",
  PODCAST = "podcast",
  PODCAST_EPISODE = "podcast_episode",
  COLLECTION = "collection",
  GENRE = "genre",
  GENRE_ALIAS = "genre_alias",
  FOLDER = "folder",
  UNKNOWN = "unknown",
}

export enum ListingType {
  LIBRARY_ARTISTS = "library_artists",
  LIBRARY_ALBUMS = "library_albums",
  LIBRARY_TRACKS = "library_tracks",
  LIBRARY_PLAYLISTS = "library_playlists",
  LIBRARY_RADIOS = "library_radios",
  LIBRARY_AUDIOBOOKS = "library_audiobooks",
  LIBRARY_PODCASTS = "library_podcasts",
  LIBRARY_GENRES = "library_genres",
  ALBUM_TRACKS = "album_tracks",
  ARTIST_ALBUMS = "artist_albums",
  ARTIST_TRACKS = "artist_tracks",
  ARTIST_APPEARS_ON = "artist_appears_on",
  ARTIST_DISCOGRAPHY = "artist_discography",
  ARTIST_TOP_TRACKS = "artist_top_tracks",
  ARTIST_TOP_ALBUMS = "artist_top_albums",
  ARTIST_AUDIOBOOKS = "artist_audiobooks",
  SIMILAR_ARTISTS = "similar_artists",
  SIMILAR_TRACKS = "similar_tracks",
  TRACK_ALBUMS = "track_albums",
  VERSIONS = "versions",
  PLAYLIST_TRACKS = "playlist_tracks",
  PODCAST_EPISODES = "podcast_episodes",
  GENRE_TRACKS = "genre_tracks",
  GENRE_ALBUMS = "genre_albums",
  BROWSE = "browse",
}

export enum SortField {
  NAME = "name",
  SORT_NAME = "sort_name",
  TIMESTAMP_ADDED = "timestamp_added",
  TIMESTAMP_MODIFIED = "timestamp_modified",
  LAST_PLAYED = "last_played",
  PLAY_COUNT = "play_count",
  DURATION = "duration",
  YEAR = "year",
  POSITION = "position",
  ARTIST_NAME = "artist_name",
  RANDOM = "random",
  RANDOM_PLAY_COUNT = "random_play_count",
  TRACK_NUMBER = "track_number",
  ALBUM_NAME = "album_name",
  PROVIDER = "provider",
  FAVORITE_TIMESTAMP = "favorite_timestamp",
  ORIGINAL = "original",
  RELEASE_DATE = "release_date",
}

export enum SortDirection {
  ASC = "asc",
  DESC = "desc",
}

export interface SortOptionInfo {
  field: SortField;
  supports_direction: boolean;
  default_direction: SortDirection | null;
  label_key: string | null;
}

// where a letter starts in a library listing sorted by name: the letter ("#"
// for numbers and symbols) and the row of its first item in the listing order
export interface LetterIndexEntry {
  letter: string;
  offset: number;
}

export enum LinkType {
  WEBSITE = "website",
  FACEBOOK = "facebook",
  TWITTER = "twitter",
  LASTFM = "lastfm",
  YOUTUBE = "youtube",
  INSTAGRAM = "instagram",
  SNAPCHAT = "snapchat",
  TIKTOK = "tiktok",
  DISCOGS = "discogs",
  WIKIPEDIA = "wikipedia",
  ALLMUSIC = "allmusic",
}

export enum ImageType {
  THUMB = "thumb",
  LANDSCAPE = "landscape",
  FANART = "fanart",
  LOGO = "logo",
  CLEARART = "clearart",
  BANNER = "banner",
  CUTOUT = "cutout",
  BACK = "back",
  DISCART = "discart",
  OTHER = "other",
}

export enum AlbumType {
  ALBUM = "album",
  SINGLE = "single",
  COMPILATION = "compilation",
  EP = "ep",
  LIVE = "live",
  SOUNDTRACK = "soundtrack",
  UNKNOWN = "unknown",
}

export enum ArtistType {
  SINGER = "singer",
  AUTHOR = "author",
  NARRATOR = "narrator",
  UNKNOWN = "unknown",
}

export enum ExternalID {
  MB_ARTIST = "musicbrainz_artistid", // MusicBrainz Artist ID (or AlbumArtist ID)
  MB_ALBUM = "musicbrainz_albumid", // MusicBrainz Album ID
  MB_RELEASEGROUP = "musicbrainz_releasegroupid", // MusicBrainz ReleaseGroupID
  MB_TRACK = "musicbrainz_trackid", // MusicBrainz Track ID
  MB_RECORDING = "musicbrainz_recordingid", // MusicBrainz Recording ID
  ISRC = "isrc", // used to identify unique recordings
  BARCODE = "barcode", // EAN-13 barcode for identifying albums
  ACOUSTID = "acoustid", //unique fingerprint (id) for a recording
  ASIN = "asin", // amazon unique number to identify albums
  DISCOGS = "discogs", // id for media item on discogs
  TADB = "tadb", // the audio db id
  UNKNOWN = "unknown",
}

// Enum with audio content/container types supported by ffmpeg.
export enum ContentType {
  // --- Containers ---
  OGG = "ogg", // Ogg container (Vorbis/Opus/FLAC)
  WAV = "wav", // WAV container (usually PCM)
  AIFF = "aiff", // AIFF container
  MPEG = "mpeg", // MPEG-PS/MPEG-TS container
  M4A = "m4a", // MPEG-4 Audio (AAC/ALAC)
  MP4A = "mp4a", // MPEG-4 Audio (AAC/ALAC)
  MP4 = "mp4", // MPEG-4 container
  M4B = "m4b", // MPEG-4 Audiobook
  DSF = "dsf", // DSD Stream File

  // --- Can both be a container and codec ---
  FLAC = "flac", // FLAC lossless audio
  MP3 = "mp3", // MPEG-1 Audio Layer III
  WMA = "wma", // Windows Media Audio
  WMAV2 = "wmav2", // Windows Media Audio v2
  WMAPRO = "wmapro", // Windows Media Audio Professional
  WMALOSSLESS = "wmalossless", // Windows Media Audio Lossless
  WAVPACK = "wavpack", // WavPack lossless
  TAK = "tak", // Tom's Lossless Audio Kompressor
  APE = "ape", // Monkey's Audio
  MUSEPACK = "mpc", // MusePack

  // --- Codecs ---
  AAC = "aac", // Advanced Audio Coding
  ALAC = "alac", // Apple Lossless Audio Codec
  OPUS = "opus", // Opus audio codec
  VORBIS = "vorbis", // Ogg Vorbis compression
  AC3 = "ac3", // Dolby Digital (common in DVDs)
  EAC3 = "eac3", // Dolby Digital Plus (streaming/4K)
  DTS = "dts", // Digital Theater System
  TRUEHD = "truehd", // Dolby TrueHD (lossless)
  DTSHD = "dtshd", // DTS-HD Master Audio
  DTSX = "dtsx", // DTS:X immersive audio
  COOK = "cook", // RealAudio Cook Codec
  RA_144 = "ralf", // RealAudio Lossless
  MP2 = "mp2", // MPEG-1 Audio Layer II
  MP1 = "mp1", // MPEG-1 Audio Layer I
  DRA = "dra", // Chinese Digital Rise Audio
  ATRAC3 = "atrac3", // Sony MiniDisc format

  // --- PCM Codecs ---
  PCM_S16LE = "s16le", // PCM 16-bit little-endian
  PCM_S24LE = "s24le", // PCM 24-bit little-endian
  PCM_S32LE = "s32le", // PCM 32-bit little-endian
  PCM_F32LE = "f32le", // PCM 32-bit float
  PCM_F64LE = "f64le", // PCM 64-bit float
  PCM_S16BE = "s16be", // PCM 16-bit big-endian
  PCM_S24BE = "s24be", // PCM 24-bit big-endian
  PCM_S32BE = "s32be", // PCM 32-bit big-endian
  PCM_BLURAY = "pcm_bluray", // Blu-ray specific PCM
  PCM_DVD = "pcm_dvd", // DVD specific PCM

  // --- ADPCM Codecs ---
  ADPCM_IMA = "adpcm_ima_qt", // QuickTime variant
  ADPCM_MS = "adpcm_ms", // Microsoft variant
  ADPCM_SWF = "adpcm_swf", // Flash audio

  // --- PDM Codecs ---
  DSD_LSBF = "dsd_lsbf", // DSD least-significant-bit first
  DSD_MSBF = "dsd_msbf", // DSD most-significant-bit first
  DSD_LSBF_PLANAR = "dsd_lsbf_planar", // DSD planar least-significant-bit first
  DSD_MSBF_PLANAR = "dsd_msbf_planar", // DSD planar most-significant-bit first

  // --- Voice Codecs ---
  AMR = "amr_nb", // Adaptive Multi-Rate Narrowband, voice codec
  AMR_WB = "amr_wb", // Adaptive Multi-Rate Wideband, voice codec
  SPEEX = "speex", // Open-source voice codec, voice codec
  PCM_ALAW = "alaw", // G.711 A-law, voice codec
  PCM_MULAW = "mulaw", // G.711 µ-law, voice codec
  G722 = "g722", // ITU-T 7 kHz audio
  G726 = "g726", // ADPCM telephone quality

  // --- Special ---
  PCM = "pcm", // PCM generic (details determined later)
  UNKNOWN = "?", // Unknown type
}

export enum QueueOption {
  PLAY = "play",
  REPLACE = "replace",
  NEXT = "next",
  REPLACE_NEXT = "replace_next",
  ADD = "add",
}

export enum RepeatMode {
  OFF = "off", // no repeat at all
  ONE = "one", // repeat current/single track
  ALL = "all", // repeat entire queue
}

export enum PlaybackState {
  IDLE = "idle",
  PAUSED = "paused",
  PLAYING = "playing",
}

export enum SleepTimerMode {
  DURATION = "duration",
  END_OF_ITEM = "end_of_item",
  END_OF_CHAPTER = "end_of_chapter",
}

export enum PlayerType {
  PLAYER = "player", // A regular player.
  MULTI_CHANNEL = "multi_channel", // One player made of several speakers that play as one.
  STEREO_PAIR = "stereo_pair", // A stereo pair as an older server reports it.
  GROUP = "group", // A (dedicated) group player or playergroup.
  PROTOCOL = "protocol",
  DISPLAY = "display",
  VISUALIZER = "visualizer",
  LIGHT = "light",
  SOURCE = "source", // A capture-only device that provides audio input.
  CONTROLLER = "controller", // A device that only controls playback, such as a remote.
  UNKNOWN = "unknown",
}

export enum ChannelLayout {
  // How the speakers of a multi-channel player are laid out: the number of
  // full-range speakers and of subwoofers; a set of two speakers is stereo.
  STEREO = "stereo",
  LAYOUT_1_1 = "1.1",
  LAYOUT_2_1 = "2.1",
  LAYOUT_3_0 = "3.0",
  LAYOUT_3_1 = "3.1",
  LAYOUT_4_0 = "4.0",
  LAYOUT_4_1 = "4.1",
  LAYOUT_5_0 = "5.0",
  LAYOUT_5_1 = "5.1",
  LAYOUT_7_1 = "7.1",
  UNKNOWN = "unknown",
}

export enum SpeakerChannel {
  // The channel a speaker of a multi-channel player plays: a speaker position
  // of the FLAC channel mask, as the Sendspin specification names them.
  FRONT_LEFT = "front_left",
  FRONT_RIGHT = "front_right",
  FRONT_CENTER = "front_center",
  LFE = "lfe",
  BACK_LEFT = "back_left",
  BACK_RIGHT = "back_right",
  FRONT_LEFT_OF_CENTER = "front_left_of_center",
  FRONT_RIGHT_OF_CENTER = "front_right_of_center",
  BACK_CENTER = "back_center",
  SIDE_LEFT = "side_left",
  SIDE_RIGHT = "side_right",
  TOP_CENTER = "top_center",
  TOP_FRONT_LEFT = "top_front_left",
  TOP_FRONT_CENTER = "top_front_center",
  TOP_FRONT_RIGHT = "top_front_right",
  TOP_REAR_LEFT = "top_rear_left",
  TOP_REAR_CENTER = "top_rear_center",
  TOP_REAR_RIGHT = "top_rear_right",
  UNKNOWN = "unknown",
}

export enum PlayerOptionType {
  BOOLEAN = "boolean",
  INTEGER = "integer",
  FLOAT = "float",
  STRING = "string",
}

export type PlayerOptionValueType = number | string | boolean;

export enum PlayerFeature {
  POWER = "power",
  VOLUME_SET = "volume_set",
  VOLUME_MUTE = "volume_mute",
  PAUSE = "pause",
  SET_MEMBERS = "set_members",
  MULTI_DEVICE_DSP = "multi_device_dsp",
  SEEK = "seek",
  ACCURATE_TIME = "accurate_time",
  NEXT_PREVIOUS = "next_previous",
  PLAY_ANNOUNCEMENT = "play_announcement",
  ENQUEUE = "enqueue",
  SELECT_SOURCE = "select_source",
  SELECT_SOUND_MODE = "select_sound_mode",
  OPTIONS = "options",
}

export enum SourceControl {
  PLAY = "play",
  PAUSE = "pause",
  NEXT = "next",
  PREVIOUS = "previous",
  SEEK = "seek",
  UNKNOWN = "unknown",
}

export enum EventType {
  PLAYER_ADDED = "player_added",
  PLAYER_UPDATED = "player_updated",
  PLAYER_REMOVED = "player_removed",
  PLAYER_SETTINGS_UPDATED = "player_settings_updated",
  PLAYER_SLEEP_TIMER_UPDATED = "player_sleep_timer_updated",
  QUEUE_ADDED = "queue_added",
  QUEUE_UPDATED = "queue_updated",
  QUEUE_ITEMS_UPDATED = "queue_items_updated",
  QUEUE_TIME_UPDATED = "queue_time_updated",
  QUEUE_SETTINGS_UPDATED = "queue_settings_updated",
  CORE_STATE_UPDATED = "core_state_updated",
  MEDIA_ITEM_ADDED = "media_item_added",
  MEDIA_ITEM_UPDATED = "media_item_updated",
  MEDIA_ITEM_DELETED = "media_item_deleted",
  MEDIA_ITEM_PLAYED = "media_item_played",
  // an item's playlog entry changed; object_id is the item uri
  PLAYLOG_UPDATED = "playlog_updated",
  // a user's like, dislike or unset on an item changed; object_id is the item uri
  FAVORITE_UPDATED = "favorite_updated",
  // a user's bookmarks of one copy changed; object_id is the copy's uri, data the user id
  BOOKMARKS_UPDATED = "bookmarks_updated",
  PROVIDERS_UPDATED = "providers_updated",
  // the community catalog or the provider manifests changed
  COMMUNITY_CATALOG_UPDATED = "community_catalog_updated",
  TASKS_UPDATED = "tasks_updated",
  MUSIC_SYNC_COMPLETED = "music_sync_completed",
  PLAYER_CONFIG_UPDATED = "player_config_updated",
  PLAYER_DSP_CONFIG_UPDATED = "player_dsp_config_updated",
  // the DSP config a user saved for a player is heard: object_id is the id of that player, data
  // the seconds (float) from the event until the listener hears it
  PLAYER_DSP_APPLIED = "player_dsp_applied",
  PLAYER_OPTIONS_UPDATED = "player_options_updated",
  DSP_PRESETS_UPDATED = "dsp_presets_updated",
  DSP_IRS_UPDATED = "dsp_irs_updated",
  // object_id is the room correction session id, data the session
  ROOM_CORRECTION_SESSION_UPDATED = "room_correction_session_updated",
  // object_id is the player that owns the profiles, data its room correction profiles
  ROOM_CORRECTION_PROFILES_UPDATED = "room_correction_profiles_updated",
  // object_id is the player that owns the profiles, data its room correction setting
  ROOM_CORRECTION_SETTING_UPDATED = "room_correction_setting_updated",
  // data is every stored microphone calibration, newest first
  ROOM_CORRECTION_CALIBRATIONS_UPDATED = "room_correction_calibrations_updated",
  AUTH_SESSION = "auth_session",
  // the sign-in policy or the list of sign-in methods changed
  AUTH_SIGNIN_METHODS_UPDATED = "auth_signin_methods_updated",
  // the profile, preferences or player access of a user changed; object_id is the user id
  USER_UPDATED = "user_updated",
  PROVIDER_EVENT = "provider_event",
  DASHBOARD_SESSIONS_UPDATED = "dashboard_sessions_updated",
  DASHBOARD_SHOW = "dashboard_show",
  DASHBOARD_HIDE = "dashboard_hide",
  DASHBOARDS_UPDATED = "dashboards_updated",
  // setup_flow_updated: a running setup flow produced a new/updated step;
  // object_id is the flow_id, data is the SetupFlowStep
  SETUP_FLOW_UPDATED = "setup_flow_updated",
  // special types for local subscriptions only
  CONNECTED = "connected",
  DISCONNECTED = "disconnected",
  ALL = "*",
}

export enum ProviderFeature {
  // browse/explore/recommendations
  BROWSE = "browse",
  SEARCH = "search",
  RECOMMENDATIONS = "recommendations",
  // provider can enumerate sound effect items (used as audio overlay sources)
  SOUND_EFFECTS = "sound_effects",
  // library feature per mediatype
  LIBRARY_ARTISTS = "library_artists",
  LIBRARY_ALBUMS = "library_albums",
  LIBRARY_TRACKS = "library_tracks",
  LIBRARY_PLAYLISTS = "library_playlists",
  LIBRARY_RADIOS = "library_radios",
  LIBRARY_PODCASTS = "library_podcasts",
  LIBRARY_AUDIOBOOKS = "library_audiobooks",
  LIBRARY_GENRES = "library_genres",
  // additional library features
  ARTIST_ALBUMS = "artist_albums",
  ARTIST_TRACKS = "artist_tracks",
  ARTIST_TOPTRACKS = "artist_toptracks",
  ARTIST_TOPALBUMS = "artist_topalbums",
  AUTHOR_AUDIOBOOKS = "author_audiobooks",
  NARRATOR_AUDIOBOOKS = "narrator_audiobooks",
  // bookmarks of the user per mediatype: read, and add/rename/remove
  AUDIOBOOK_BOOKMARKS = "audiobook_bookmarks",
  AUDIOBOOK_BOOKMARKS_EDIT = "audiobook_bookmarks_edit",
  PODCAST_EPISODE_BOOKMARKS = "podcast_episode_bookmarks",
  PODCAST_EPISODE_BOOKMARKS_EDIT = "podcast_episode_bookmarks_edit",
  // library edit (=add/remove) feature per mediatype
  LIBRARY_ARTISTS_EDIT = "library_artists_edit",
  LIBRARY_ALBUMS_EDIT = "library_albums_edit",
  LIBRARY_TRACKS_EDIT = "library_tracks_edit",
  LIBRARY_PLAYLISTS_EDIT = "library_playlists_edit",
  LIBRARY_RADIOS_EDIT = "library_radios_edit",
  LIBRARY_PODCASTS_EDIT = "library_podcasts_edit",
  LIBRARY_AUDIOBOOKS_EDIT = "library_audiobooks_edit",
  LIBRARY_GENRES_EDIT = "library_genres_edit",
  // bonus features
  SIMILAR_TRACKS = "similar_tracks",
  SIMILAR_ARTISTS = "similar_artists",
  // playlist-specific features
  PLAYLIST_TRACKS_EDIT = "playlist_tracks_edit",
  PLAYLIST_TRACKS_MOVE = "playlist_tracks_move",
  PLAYLIST_CREATE = "playlist_create",
  PLAYLIST_CREATE_TRACKS = "playlist_create_tracks",
  PLAYLIST_CREATE_AUDIOBOOKS = "playlist_create_audiobooks",
  PLAYLIST_CREATE_PODCAST_EPISODES = "playlist_create_podcast_episodes",
  PLAYLIST_CREATE_RADIOS = "playlist_create_radios",
  PLAYLIST_CREATE_MIXED = "playlist_create_mixed",
  // player provider specific features
  SYNC_PLAYERS = "sync_players",
  REMOVE_PLAYER = "remove_player",
  REMOVE_GROUP_PLAYER = "remove_group_player",
  CREATE_GROUP_PLAYER = "create_group_player",
  CREATE_MULTI_CHANNEL_PLAYER = "create_multi_channel_player",
  // metadata provider specific features
  ARTIST_METADATA = "artist_metadata",
  ALBUM_METADATA = "album_metadata",
  TRACK_METADATA = "track_metadata",
  // provider delivers live audio sources, such as a receiver or a line-in
  AUDIO_SOURCE = "audio_source",
  // plugin specific features
  AI_QUERY = "ai_query",
  TTS = "tts",
}

export enum ProviderType {
  MUSIC = "music",
  PLAYER = "player",
  METADATA = "metadata",
  PLUGIN = "plugin",
  AUDIO_ANALYSIS = "audio_analysis",
  AUTH = "auth",
}

export enum ConfigEntryType {
  BOOLEAN = "boolean",
  STRING = "string",
  SECURE_STRING = "secure_string",
  PAIRING_CODE = "pairing_code",
  INTEGER = "integer",
  FLOAT = "float",
  LABEL = "label",
  DIVIDER = "divider",
  ACTION = "action",
  ICON = "icon",
  ALERT = "alert",
  // image: presentational entry whose value/default_value is a data-URI image
  IMAGE = "image",
  // url: clickable link; in an invoke_action response the frontend opens it (one-shot)
  URL = "url",
  // folder: absolute path of a folder on the server, picked from the storage locations
  FOLDER = "folder",

  // Only used in the frontend
  OPTIONS = "options",
}

export enum VolumeNormalizationMode {
  DISABLED = "disabled",
  DYNAMIC = "dynamic",
  MEASUREMENT_ONLY = "measurement_only",
  FALLBACK_FIXED_GAIN = "fallback_fixed_gain",
  FIXED_GAIN = "fixed_gain",
  FALLBACK_DYNAMIC = "fallback_dynamic",
  // the source levelled its own audio, so the server left it alone: distinct from
  // DISABLED, which means nothing normalized it at all
  SOURCE = "source",
  UNKNOWN = "unknown",
}

export enum CrossfadeMode {
  SMART_CROSSFADE = "smart_crossfade",
  STANDARD_CROSSFADE = "standard_crossfade",
  // a spoken tail mixed over the next track's start, with the track ducked under it
  VOICE_OVER = "voice_over",
  DISABLED = "disabled",
  // the source crossfades its own playback, so the server does not
  SOURCE = "source",
  UNKNOWN = "unknown",
}

export enum SpatialFormat {
  DOLBY_ATMOS = "dolby_atmos",
  UNKNOWN = "unknown",
}

export enum AudioQuality {
  LOW = "low",
  STANDARD = "standard",
  LOSSLESS = "lossless",
  HI_RES = "hi_res",
  UNKNOWN = "unknown",
}

export enum AudioNormalizationMeasurementSource {
  TRACK = "track",
  ALBUM = "album",
  LIVE = "live",
  FALLBACK = "fallback",
  UNKNOWN = "unknown",
}

export enum IdentifierType {
  // Types of identifiers/connections for a device.
  // Also used to match protocol players to their parent device.
  MAC_ADDRESS = "mac_address", // Most reliable - e.g., "AA:BB:CC:DD:EE:FF"
  SERIAL_NUMBER = "serial_number", // Device serial number
  UUID = "uuid", // Universal unique identifier
  IP_ADDRESS = "ip_address", // Less reliable (DHCP) but useful for fallback
  UNKNOWN = "unknown",
}

export enum CoreState {
  STARTING = "starting",
  RUNNING = "running",
  STOPPING = "stopping",
  STOPPED = "stopped",
}

//// api

export interface CommandMessage {
  // Model for a Message holding a command from server to client or client to server.

  message_id?: string;
  command: string;
  args?: Record<string, unknown>;
}

export interface ResultMessageBase {
  // Base class for a result/response of a Command Message.

  message_id: string;
}

export interface SuccessResultMessage extends ResultMessageBase {
  // Message sent when a Command has been successfully executed.

  result: unknown;
  partial: boolean;
}

export interface ErrorResultMessage extends ResultMessageBase {
  // Message sent when a Command did not execute successfully.

  error_code: number;
  details: string | null;
  // context a client can act on without parsing `details`; the keys depend on the error
  data: Record<string, unknown> | null;
}

export interface EventMessage {
  event: EventType;
  // the frontend also emits synthetic events (connect/disconnect, optimistic updates)
  // without an object_id, so this stays optional as well as nullable
  object_id?: string | null; // player_id, queue_id or uri
  // the server always sends data (null when the event carries none), but those same
  // synthetic events leave it out entirely, so it stays optional
  data?: unknown;
}
export type MassEvent = EventMessage;

// data of the PLAYLOG_UPDATED event
export interface PlaylogUpdate {
  uri: string;
  media_type: MediaType;
  fully_played: boolean;
  seconds_played: number;
  // the user the change applies to, null when it applies to all users
  userid?: string | null;
}

// data of the FAVORITE_UPDATED event
export interface FavoriteUpdate {
  uri: string;
  media_type: MediaType;
  // the library (database) id of the item
  item_id: string;
  // true is a like, false a dislike, null nothing at all
  favorite: boolean | null;
  // the user the change applies to; the server only sends the event to that
  // user, but it is checked anyway
  user_id: string;
}

export interface ServerInfoMessage {
  server_id: string;
  server_version: string;
  schema_version: number;
  min_supported_schema_version: number;
  base_url: string;
  homeassistant_addon: boolean;
  onboard_done: boolean;
  name: string | null;
  status: CoreState;
  // internal_url supersedes base_url
  internal_url: string | null;
  external_url: string | null;
  has_remote_access: boolean;
  unsupported_install: boolean;
  unsupported_cpu: boolean;
}

export type MessageType =
  | CommandMessage
  | EventMessage
  | SuccessResultMessage
  | ErrorResultMessage
  | ServerInfoMessage;

// config entries

export type ConfigValueType =
  | number
  | string
  | boolean
  | number[]
  | string[]
  | boolean[]
  | number[]
  | string[]
  | null;

// The server sends every key of the two interfaces below, but the settings UI also
// fabricates config entries and options of its own (frontend-only preferences, injected
// player fields), setting only what it needs - so the fields that carry a server-side
// default stay optional here rather than burdening every synthetic entry.

export interface ConfigValueOption {
  // Model for a value with separated name/value.
  // title: display title, resolved server-side from the translations; null when the
  // option carries no in-code title and no translation matches - fall back to `value`
  title: string | null;
  value: ConfigValueType;
  // disabled: when true the option is shown but not selectable (currently unavailable)
  disabled?: boolean;
  // disabled_reason: optional explanation of why the option is disabled
  disabled_reason?: string | null;
  // description: optional per-option help text shown under the option
  description?: string | null;
}

export interface ConfigEntry {
  // Model for a Config Entry.
  // The definition of something that can be configured for an object (e.g. provider or player)
  // within Music Assistant (without the value).
  // key: used as identifier for the entry, also for localization
  key: string;
  type: ConfigEntryType;
  // label: localized display label, resolved server-side; null when the entry carries no
  // in-code label and no translation matches - fall back to `key`. An empty string is a
  // deliberate "no label", for entries whose control speaks for itself
  label: string | null;
  default_value: ConfigValueType;
  required: boolean;
  // options: select from list of possible values/options, empty when the entry has no fixed set
  options: ConfigValueOption[];
  // range [optional]: select values within range
  range?: number[] | null;
  // step [optional]: step size of the slider for a ranged entry; without it a float moves
  // in steps of 0.5 and an integer in whole steps
  step?: number | null;
  // format [optional]: for PAIRING_CODE entries — '#' digit box, 'X' alphanumeric
  // (uppercase) box, any other character a rendered separator; the value is the code
  // without separators. For STRING entries, 'multiline' shows a text area.
  format?: string | null;
  // description [optional]: extended description of the setting.
  description?: string | null;
  // help_link [optional]: link to help article.
  help_link?: string | null;
  // multi_value [optional]: allow multiple values from the list
  multi_value?: boolean;
  // expanded_options [optional]: render the options inline - all of them, with their
  // descriptions, visible at once - instead of behind a dropdown. A setup flow step whose
  // only entry is a required one of these submits as soon as an option is picked.
  // Ignored when the entry has no options or is multi_value.
  expanded_options?: boolean;
  // depends_on [optional]: key of another entry that gates this one; an unresolved key counts
  // as unmet. While unmet, input types and ACTION stay visible but render disabled;
  // DIVIDER/LABEL/ALERT/IMAGE have nothing to disable, so they are hidden instead.
  depends_on?: string | null;
  // depends_on_value [optional]: complementary to depends_on, the dependency is only met when
  // the other entry holds this exact value (without it, any truthy value will do)
  depends_on_value?: ConfigValueType;
  // depends_on_value_not [optional]: same as depends_on_value but inverted
  depends_on_value_not?: ConfigValueType;
  // hidden: hide from UI
  hidden?: boolean;
  // read_only: prevent user from changing this setting (make it disabled)
  read_only?: boolean;
  // category: category to group this setting into in the frontend (e.g. advanced)
  category: string;
  // action: (configentry)action that is needed to get the value for this entry
  action?: string | null;
  // action_label: default label for the action when no translation for the action is present
  action_label?: string | null;
  // immediate_apply: whether changes to this config entry should be applied immediately
  immediate_apply?: boolean;
  // requires_reload: indicates that a reload of the provider (or player playback)
  // is required when this setting is changed
  requires_reload?: boolean;
  // category_label: localized category display name, resolved server-side
  category_label?: string | null;
  // advanced: indicates this is an advanced setting (hidden by default)
  advanced?: boolean;
  // destructive: an action that removes data the user cannot get back; ask to confirm it first
  destructive?: boolean;

  value?: ConfigValueType;
}

export interface Config {
  // Base Configuration object.
  values: Record<string, ConfigEntry>;
}

export interface ConfigActionResult {
  // Outcome of a one-shot config action: a message to show to the user
  // and/or a url to open once. Either may be null; a result that carries
  // neither reports a generic success.
  // message: already localized server-side for the connection locale
  message: string | null;
  open_url: string | null;
  // open_page: relative path (query allowed) inside the page the answering
  // provider declares, opened at that path; an older server sends none
  open_page?: string | null;
}

export enum FlowStepType {
  // form: render config entries and wait for the user to submit
  FORM = "form",
  // external: the user must open an external url (e.g. OAuth); the server
  // advances the flow on the callback (pushed via SETUP_FLOW_UPDATED)
  EXTERNAL = "external",
  // progress: the server is working/waiting on something; no user input
  PROGRESS = "progress",
  // finish: the flow completed; result references the created/updated object
  FINISH = "finish",
  // abort: the flow ended without a result
  ABORT = "abort",
  // fallback
  UNKNOWN = "unknown",
}

// step_id a FINISH step carries when there is nothing to report (e.g. a one-click
// device approval); the setup dialog closes instead of showing a success screen
export const SILENT_FINISH_STEP_ID = "finish_silent";

// step_id of the FINISH step the troubleshooter ends on when nothing helps: nothing is
// saved, and its result holds the player_id, the domain and instance_id of the provider
// the problem is about (each empty when it does not apply), the problem, an English
// summary of it (empty when not listed) and the English details
export const REPORT_ISSUE_STEP_ID = "report_issue";

// step_id of the FINISH step the troubleshooter hands a provider that needs a new sign-in
// over with: its result holds the instance_id to reconfigure
export const TROUBLESHOOT_RECONFIGURE_STEP_ID = "reconfigure";

// step_id of the FINISH step the troubleshooter hands a player that is out of sync over
// to Sendspin Sync with: nothing is saved, and its result holds the player_id
export const TROUBLESHOOT_SENDSPIN_SYNC_STEP_ID = "sendspin_sync";

// step_ids of the FINISH steps the troubleshooter ends on once something is fixed: the
// settings of the player, provider or stream server are saved, or the provider works
// again. Its other endings explain how things stand, with nothing changed
export const TROUBLESHOOT_FIXED_STEP_IDS: readonly string[] = [
  "saved",
  "provider_saved",
  "streams_saved",
  "fixed",
];

// where the troubleshooter starts besides a player or provider: at picking a player, or
// at picking a provider the user may manage
export type TroubleshootArea = "player" | "provider";

export interface SetupFlowStep {
  // A single step of a running setup flow (add/reconfigure a provider or set up a player).
  // Human-readable fields (title/description/progress_text/reason and error values) are
  // already resolved server-side for the connection locale.

  // flow_id: identifier of the running flow this step belongs to
  flow_id: string;
  // step_id: stable slug identifying this step
  step_id: string;
  type: FlowStepType;
  title?: string | null;
  description?: string | null;
  // entries [FORM]: the config entries that make up the form fields
  entries: ConfigEntry[];
  // errors [FORM]: field-key (or "base") -> localized error message
  errors: Record<string, string>;
  // last_step [FORM]: hint for the submit button label (final step vs. continue)
  last_step?: boolean | null;
  // url [EXTERNAL]: url the user must open (e.g. an OAuth authorize url)
  url?: string | null;
  // copy_text [FORM, EXTERNAL]: optional value the user can copy to the clipboard
  copy_text?: string | null;
  // progress_text [PROGRESS]: localized status message
  progress_text?: string | null;
  // progress [PROGRESS]: optional completion fraction between 0 and 1
  progress?: number | null;
  // image [PROGRESS]: optional data-URI illustration (e.g. a pairing QR code)
  image?: string | null;
  // expires_at [FORM/EXTERNAL/PROGRESS]: UTC epoch deadline for this step; the client
  // countdown is cosmetic, the server enforces the deadline
  expires_at?: number | null;
  // result [FINISH]: reference to the created/updated object (e.g. {"instance_id": ...})
  result?: Record<string, string> | null;
  // reason [ABORT]: localized reason the flow ended
  reason?: string | null;
}

export enum ProviderSharing {
  // Who, besides its owner, a music source is shared with.
  // only the owner
  PRIVATE = "private",
  // the owner plus the users listed on the access record
  SELECTED = "selected",
  // every signed-in household member, guests excluded
  MEMBERS = "members",
  // every user, guests included
  EVERYONE = "everyone",
}

export enum SharedPlayback {
  // When a shared account of a streaming service plays for others than its owner.
  // only its owner plays from it
  NEVER = "never",
  // a user it is shared with who has no account of the service closer to them:
  // one of their own comes before one shared with them by name, and that before
  // one shared with all
  WITHOUT_OWN = "without_own",
  // as above, and also a user whose closer accounts are all busy
  WHEN_BUSY = "when_busy",
}

export interface AccessRecord {
  // Who a shareable object serves: its owner and the users it is shared with.
  // owner: user_id of the member the object belongs to; null = managed by
  // admins, and then sharing alone decides who may use it
  owner: string | null;
  sharing: ProviderSharing;
  // shared_users: only consulted with ProviderSharing.SELECTED
  shared_users: string[];
}

export interface ProviderAccess extends AccessRecord {
  // Who a music source serves: its owner and the users it is shared with.
  // shared_playback: when the users it is shared with may play from it, only
  // consulted for an account of a streaming service
  shared_playback: SharedPlayback;
}

export interface PlaylistAccess extends AccessRecord {
  // Who a Music Assistant playlist serves: its owner, who may see it and who may edit it.
  // collaborative: everyone the playlist is shared with may also add and remove its
  // items; otherwise only the owner may
  collaborative: boolean;
}

export interface ProviderConfig extends Config {
  // Provider(instance) Configuration.
  type: ProviderType;
  domain: string;
  instance_id: string;
  // enabled: boolean to indicate if the provider is enabled
  enabled: boolean;
  // name: a custom name for this provider instance/config
  name: string | null;
  // default_name: default name to use when there is name available
  default_name: string | null;
  // last_error: structured error if the provider could not be setup with this config
  last_error: ProviderError | null;
  // access: who this instance serves. null = no record: a legacy config, or a
  // provider type where ownership is meaningless (player/metadata/...), which
  // is treated as visible to everyone
  access: ProviderAccess | null;
  // status: load/lifecycle status, derived server-side
  status: ProviderStatus | null;
}

export interface PlayerConfig extends Config {
  // Player Configuration.
  provider: string;
  player_id: string;
  // enabled: boolean to indicate if the player is enabled
  enabled: boolean;
  // name: a custom name for this player
  name: string | null;
  // default_name: default name to use when there is name available
  default_name: string | null;
  // player_type: what the player is; a protocol player is one output of
  // another player, configured as part of it
  player_type: PlayerType;
}

export interface CoreConfig extends Config {
  // Core(controller) Configuration.
  domain: string;
  last_error: string | null;
}

export interface PlayerQueueConfig extends Config {
  // PlayerQueue Configuration.
  queue_id: string;
}

//// media_items

// Media item types are the one place where `foo?: X | null` is deliberate rather than
// sloppy. Library listings return the slim summary variant of an item, which leaves out
// the fields it has no value for, while fetching the item in full carries every key with
// null instead - and both shapes deserialize as the interfaces below. Only the types that
// have such a summary variant (artist, album, track, playlist, radio, audiobook, podcast,
// genre, item mapping and their metadata) are spelled that way; everything else here,
// including podcast episodes, gets a plain nullable field.

export interface ProviderMapping {
  // Model for a MediaItem's provider mapping details.
  item_id: string;
  provider_domain: string;
  provider_instance: string;
  available: boolean;
  in_library: boolean | null;
  // quality details, carrying defaults for anything but streamable content
  audio_format: AudioFormat;
  // optional details to store provider specific details
  details: string | null;
  // url = link to provider details page if exists
  url: string | null;
}

export interface MediaItemLink {
  type: LinkType;
  url: string;
}

export interface MediaItemImage {
  type: ImageType;
  path: string;
  provider: string;
  remotely_accessible: boolean;
  // Opaque sha256(provider+path) id used to address the image via the
  // canonical /imageproxy/<proxy_id> endpoint; null when the server issues no id.
  proxy_id?: string | null;
}

export interface MediaItemChapter {
  position: number;
  name: string;
  start: number;
  end: number | null;
}

// a user's bookmark on one provider copy of a media item
export interface MediaItemBookmark {
  name: string;
  start: number;
  provider_instance: string;
  item_id: string;
  stored_by_music_assistant: boolean;
}

// only decides what a collection is called
export enum CollectionType {
  SERIES = "series",
  FOLDER = "folder",
  COLLECTION = "collection",
  UNKNOWN = "unknown",
}

// a collection groups related items, such as an audiobook series or a playlist folder
export interface MediaItemCollection {
  title: string;
  collection_type: CollectionType;
  // titles of the folders above this one, outermost first
  parents: string[];
  // the account a folder belongs to, null for a series across providers
  provider_instance: string | null;
  // sorts the item within the collection, e.g. the book number in a series
  sequence: number | string | null;
  // the item's sequence in each of the parents, empty if unknown
  parent_sequences: (number | string | null)[];
}

// one timed line of a transcript, as spoken
export interface TranscriptCue {
  start: number;
  end?: number | null;
  text: string;
  speaker?: string | null;
}

export interface MediaItemLyricsWord {
  text: string;
  // start position in seconds
  start?: number | null;
  // end position in seconds if known
  end?: number | null;
}

export interface MediaItemLyricsLine {
  text: string;
  start?: number | null;
  end?: number | null;
  words?: MediaItemLyricsWord[] | null;
  agent_id?: string | null;
}

export interface MediaItemLyricsAgent {
  id: string;
  role: string;
  name?: string | null;
}

export type LyricsKind = "main" | "translation" | "pronunciation" | "unknown";

export interface MediaItemLyrics {
  lines: MediaItemLyricsLine[];
  kind?: LyricsKind;
  language?: string | null;
  agents?: MediaItemLyricsAgent[] | null;
}

export interface MediaItemMetadata {
  description?: string | null;
  // ISO 639-1 language code of `description`
  description_language?: string | null;
  review?: string | null;
  explicit?: boolean | null;
  images?: MediaItemImage[] | null;
  genres?: string[] | null;
  mood?: string | null;
  style?: string | null;
  copyright?: string | null;
  lyrics?: string | null;
  lrc_lyrics?: string | null;
  word_lyrics?: MediaItemLyrics[] | null;
  transcript?: string | null;
  transcript_cues?: TranscriptCue[] | null;
  // whether a transcript can be fetched, null when the provider cannot tell
  has_transcript?: boolean | null;
  label?: string | null;
  links?: MediaItemLink[] | null;
  performers?: string[] | null;
  preview?: string | null;
  popularity?: number | null;
  release_date?: string | null;
  // spoken languages of the content, mostly set for audiobooks and podcasts.
  // the spelling is whatever the provider reports, e.g. "en", "en-us" or "English"
  languages?: string[] | null;
  chapters?: MediaItemChapter[] | null;
  collections?: MediaItemCollection[] | null;
  life_span?: LifeSpan | null;
  artist_entity_type?: ArtistEntityType | null;
}

interface _MediaItemBase {
  item_id: string;
  provider: string;
  name: string;
  version: string;
  // always sent by the server, but omitted from the payloads we send back so the server
  // re-derives it from the (possibly edited) name
  sort_name?: string;
  uri: string;
  external_ids: Array<[ExternalID, string]>;
  is_playable: boolean; // if the item is playable (can be used in play_media command)
  media_type: MediaType;
}

export interface MediaItem extends _MediaItemBase {
  provider_mappings: ProviderMapping[];
  metadata: MediaItemMetadata;
  // the signed-in user's own state: true is a like, false a dislike, null
  // nothing at all. Every user has their own. A summary listing leaves the key
  // out of the items it returns when there is no state, so absent reads as null.
  favorite?: boolean | null;
  position?: number | null; //required for playlist tracks, optional for all other
  date_added?: string | null;
}

export interface ItemMapping extends _MediaItemBase {
  available: boolean;
  image?: MediaItemImage | null;
  year?: number | null;
}

/** The time window a statistics command covers. */
export type StatisticsPeriod = "today" | "week" | "month" | "year" | "all_time";

/** The bucket size of the statistics time series. */
export type StatisticsGranularity = "hour" | "day" | "week" | "month";

/** How `statistics/listening_time` groups its minutes. */
export type StatisticsGroupBy =
  | "artist"
  | "genre"
  | "audiobook"
  | "podcast"
  | "radio"
  | "author"
  | "narrator";

/** Whose plays the statistics commands combine; empty is the current user. */
export interface StatisticsUsers {
  // user ids or usernames
  users?: string[];
  all_users?: boolean;
}

/** A ranked media item and its completed-play count from statistics endpoints. */
export interface StatisticsTopItemResult {
  item: ItemMapping;
  play_count: number;
  // estimated, set by the commands that report it
  listening_seconds?: number | null;
  // a track's artists, set by the commands that include them
  artists?: ItemMapping[] | null;
}

export interface HiddenTrack {
  item: ItemMapping;
  // UTC epoch seconds when the track was hidden
  hidden_at: number;
}

/** Completed track plays, listening time and unique counts of a period. */
export interface StatisticsListeningSummary {
  // the ISO date of the period's first day
  period: string;
  // Unix seconds, the end exclusive
  period_start: number;
  period_end: number;
  total_listening_seconds: number;
  total_plays: number;
  unique_tracks: number;
  unique_albums: number;
  unique_artists: number;
  top_genre?: string | null;
}

/** A recap of the current user's listening over the last three whole months. */
export interface StatisticsSeasonalWrap {
  // its period identifies the wrap
  summary: StatisticsListeningSummary;
  days_listened: number;
  longest_streak: number;
  busiest_day: StatisticsTimeSeriesPoint;
  top_artists: StatisticsTopItemResult[];
  top_tracks: StatisticsTopItemResult[];
  genres: StatisticsDistributionItem[];
  decades: StatisticsDistributionItem[];
  listening_activity: StatisticsHeatmapPoint[];
  // the three months before, only when the history covers them
  previous_summary?: StatisticsListeningSummary | null;
  // only when the history reaches back far enough to tell
  new_artists?: number | null;
  top_new_artist?: StatisticsTopItemResult | null;
}

export interface StatisticsDistributionItem {
  name: string;
  value: number;
}

export interface StatisticsTimeSeriesPoint {
  timestamp: string;
  value: number;
}

/** Plays or seconds of listening in one weekday (0 is Monday) and local hour (0-23) cell. */
export interface StatisticsHeatmapPoint {
  hour: number;
  weekday: number;
  value: number;
}

/** Minutes of listening for one artist, genre, audiobook, podcast or person. */
export interface StatisticsListeningTimeItem {
  name: string;
  minutes: number;
  // the grouped item, null for a genre
  item?: ItemMapping | null;
}

export interface Artist extends MediaItem {
  artist_type: ArtistType;
}

export interface Album extends MediaItem {
  year?: number | null;
  artists: Array<ItemMapping | Artist>;
  album_type: AlbumType;
}

export interface AudioMetadata {
  // Audio analysis details (e.g. bpm, musical key).
  bpm: number | null;
  musical_key: string | null;
  // Camelot wheel notation of musical_key, e.g. "11A"
  camelot_key: string | null;
  // 1 (calmest) to 10 (most energetic)
  energy_level: number | null;
}

export interface Track extends MediaItem {
  duration: number;
  artists: Array<ItemMapping | Artist>;
  // album: the album this track appears on; omitted on slim listings, null for
  // tracks that are not album tracks
  album?: ItemMapping | Album | null;
  disc_number: number;
  disc_subtitle?: string | null;
  track_number: number;
  // only populated when the full track is requested (get_track), never on listings
  audio_metadata?: AudioMetadata | null;
}

export interface Playlist extends MediaItem {
  owner: string;
  is_editable: boolean;
  supported_mediatypes: MediaType[];
  is_dynamic: boolean;
  // access: only Music Assistant's own (builtin) playlists carry a record. null
  // or omitted means everyone: a playlist without a record, or a playlist of a
  // music source, which follows the access of that source. Listings send
  // summaries that leave out null fields, so the key may be missing. Its owner
  // is a user id, unrelated to the display name in owner
  access?: PlaylistAccess | null;
}

// track matching tier accepted when matching playlist tracks against a
// provider's library. matching always cascades exact -> same_recording ->
// best_effort; the policy only sets the lowest tier that is still accepted.
export enum PlaylistMatchPolicy {
  EXACT = "exact",
  SAME_RECORDING = "same_recording",
  BEST_EFFORT = "best_effort",
}

export interface Radio extends MediaItem {
  is_dynamic: boolean;
  // false: the station is finite (an AI Radio show) and the queue plays it out and
  // ends, instead of streaming or refilling forever
  is_endless?: boolean;
}

export interface SoundEffect extends MediaItem {
  duration: number;
}

export interface AudioSource extends MediaItem {
  can_play_pause: boolean;
  can_seek: boolean;
  can_next_previous: boolean;
  exclusive: boolean;
  allow_external_trigger: boolean;
  // the player the source belongs to; null for a source of no player
  owner_player_id: string | null;
}

export interface Audiobook extends MediaItem {
  publisher?: string | null;
  authors: string[] | Artist[];
  narrators: string[] | Artist[];
  duration: number;
  fully_played?: boolean | null;
  resume_position_ms?: number | null;
}

export interface Podcast extends MediaItem {
  publisher?: string | null;
  total_episodes?: number | null;
}

export interface PodcastEpisode extends MediaItem {
  position: number;
  podcast: Podcast | ItemMapping;
  duration: number;
  // the publisher's own episode and season number, null when it does not number them
  episode_number: number | null;
  season: number | null;
  fully_played: boolean | null;
  resume_position_ms: number | null;
}

export interface Genre extends MediaItem {
  genre_aliases?: string[] | null;
  // mapped alias count (own name excluded), sent on summary listings
  // instead of the full genre_aliases list
  genre_alias_count?: number | null;
  // taxonomy this genre belongs to; null/undefined = music/general
  content_type?: MediaType | null;
}

// a browse folder is not a library item: it has no provider mappings, metadata,
// favorite flag or position, so it extends the bare base instead of MediaItem
export interface BrowseFolder extends _MediaItemBase {
  // always FOLDER: lets TS drop the folder from the MediaItemType union on any
  // other media_type check, and makes Exclude<MediaItemType, BrowseFolder> work
  media_type: MediaType.FOLDER;
  path: string;
  image: MediaItemImage | null;
}
export enum RecommendationFolderType {
  DEFAULT = "default",
  TIMELINE = "timeline",
}

export enum ArtistEntityType {
  PERSON = "person",
  GROUP = "group",
  ORCHESTRA = "orchestra",
  CHOIR = "choir",
  CHARACTER = "character",
  OTHER = "other",
}

export interface LifeSpan {
  begin: string | null;
  end: string | null;
  ended: boolean;
}

export interface TimelineEvent {
  id: string;
  artist: Artist;
  eventType: string;
  dateLabel: string;
  offset: number;
}

/** Mirrors music_assistant_models RecommendationFolder. `items` is populated by
 *  the server; per-user visibility is owned by the frontend (discover.rows). */
export interface RecommendationFolder extends BrowseFolder {
  icon: string | null;
  subtitle: string | null;
  items: MediaItemTypeOrItemMapping[];
  enabled_by_default: boolean;
  type: RecommendationFolderType;
  supports_provider_filter: boolean;
  supports_hide_played: boolean;
}

// computed over all items of a collection, also when it holds a filtered subset
export interface MediaCollectionMetadata extends MediaItemMetadata {
  total_items: number | null;
  duration: number | null;
  fully_played: boolean | null;
  in_progress: boolean | null;
}

export interface MediaCollection<M extends MediaItemType> extends MediaItem {
  items: M[];
  metadata: MediaCollectionMetadata;
  collection_type: CollectionType;
}

// unlike the server alias of the same name this includes BrowseFolder, because
// browse listings render folders and media items through the same components.
// use Exclude<MediaItemType, BrowseFolder> where only real media items apply.
export type MediaItemType =
  | Artist
  | Album
  | Track
  | Radio
  | AudioSource
  | Playlist
  | Audiobook
  | Podcast
  | PodcastEpisode
  | Genre
  | MediaCollection<MediaItemType>
  | BrowseFolder;

export type PlayableMediaItemType =
  Track | Radio | AudioSource | Audiobook | PodcastEpisode;
export type MediaItemTypeOrItemMapping = MediaItemType | ItemMapping;

export interface SearchResults {
  artists: Artist[];
  albums: Album[];
  tracks: Track[];
  playlists: Playlist[];
  radio: Radio[];
  podcasts: Podcast[];
  audiobooks: Audiobook[];
  genres: Genre[];
}

export interface AudioFormat {
  content_type: ContentType;
  codec_type: ContentType;
  sample_rate: number;
  bit_depth: number;
  channels: number;
  output_format_str: string;
  bit_rate: number;
  // the spatial audio carried on top of the channels, null for plain channels
  spatial_format?: SpatialFormat | null;
}

export interface AudioFidelity {
  quality: AudioQuality;
  // null when bit-perfect status cannot be determined
  bit_perfect: boolean | null;
}

export interface AudioNormalizationDetails {
  mode: VolumeNormalizationMode;
  measurement_source: AudioNormalizationMeasurementSource;
  target_lufs: number | null;
  measured_lufs: number | null;
  applied_gain_db: number | null;
}

export interface AudioQueueProcessing {
  // internal PCM format shared by queue processing, including F32 headroom
  pcm_format: AudioFormat | null;
  normalization: AudioNormalizationDetails | null;
  playback_speed: number;
  crossfade_mode: CrossfadeMode;
  overlay_active: boolean;
}

export interface AudioDSPDetails {
  state: DSPState;
  // deprecated: always 0, the input gain is a Gain filter at the start of the filters
  // TODO: remove after the 2.13 release
  input_gain: number;
  filters: DSPFilter[];
  // deprecated: always 0, the output gain is a Gain filter at the end of the filters, ahead of
  // a last Safety Limiter
  // TODO: remove after the 2.13 release
  output_gain: number;
  // cleared when the user changes DSP settings manually
  preset_id: string | null;
  // the bass loudness adds at the player's current volume, null when no loudness plays; the
  // loudness filter itself is left out of the filters
  loudness_bass_db: number | null;
  // the delay in milliseconds the speaker distances give each speaker, empty when none is
  // delayed; the speaker distance filter itself is left out of the filters
  speaker_delays_ms: Partial<Record<AudioChannel, number>>;
  // the saved room correction that plays on this output, null while a measurement previews one
  room_correction_name: string | null;
}

export interface AudioOutputDetails {
  player_ids: string[];
  dsp: AudioDSPDetails;
  // set only for explicit left/right routing; formats show mono/stereo conversion
  source_channel: AudioChannel | null;
  // furthest downstream format known to Music Assistant
  output_format: AudioFormat | null;
  fidelity: AudioFidelity;
}

export interface AudioProcessingChain {
  input_fidelity: AudioFidelity;
  queue_processing: AudioQueueProcessing | null;
  outputs: AudioOutputDetails[];
}

// active_source_audio: a compact audio-path snapshot for a live external source
// (e.g. Spotify Connect) that has no queue item to carry StreamDetails on.
export interface ActiveSourceAudioDetails {
  input_format: AudioFormat;
  input_fidelity: AudioFidelity;
  crossfade_mode: CrossfadeMode;
  volume_normalization_mode: VolumeNormalizationMode;
  outputs: AudioOutputDetails[];
}

export interface StreamMetadata {
  // mandatory fields
  title: string;
  // nullable fields (always present, null when not set)
  artist: string | null;
  album: string | null;
  image_url: string | null;
  duration: number | null;
  uri: string | null;
}

export interface StreamDetails {
  provider: string;
  item_id: string;
  audio_format: AudioFormat;
  media_type: MediaType;
  stream_metadata: StreamMetadata | null;
  duration: number | null;
  audio_processing: AudioProcessingChain | null;
}

// queue_item

export interface QueueItemOrigin {
  // the album, playlist, folder or other item the queue item was played from
  container: ItemMapping | null;
  // the copy of the item in the container's listing, if known
  provider_instance: string | null;
  item_id: string | null;
}

export interface QueueItem {
  queue_id: string;
  queue_item_id: string;
  name: string;
  // duration: null for items without a fixed length (radio stations, live sources)
  duration: number | null;
  sort_index: number;
  streamdetails: StreamDetails | null;
  media_item: PlayableMediaItemType | null;
  image: MediaItemImage | null;
  available: boolean;
  // where the item was played from, null when not recorded
  origin: QueueItemOrigin | null;
  // Autoplay added the item after what was picked to play; an older server leaves it out
  added_by_autoplay?: boolean;
  // Party: extra_attributes for guest-added items
  extra_attributes?: {
    party_guest?: boolean; // true if added by party guest
    party_boosted?: boolean; // true if added as "boost" (play next)
    party_skip_votes?: number; // guests that voted to skip this (currently playing) item
    playback_speed?: number; // current playback speed multiplier (audiobook/podcast)
  };
}

// player_queue

export interface PlayerQueue {
  queue_id: string;
  // active: whether the player is currently playing this queue. Server-derived from the
  // player's active_source: false only while an external source (line-in, Spotify Connect,
  // another queue in a group) has taken the player over - a stopped or finished queue stays
  // active and idle. Recalculated ~0.5s after the active_source change that causes it, so
  // during a handover it can briefly still hold the value from before.
  active: boolean;
  display_name: string;
  available: boolean;
  items: number;
  shuffle_enabled: boolean;
  // smart_shuffle_active: whether shuffle is currently in "smart" mode (server-derived,
  // read-only). True when shuffle is on with the per-queue smart-shuffle setting enabled,
  // or while radio mode is active. Lets clients show a smart-shuffle indicator.
  smart_shuffle_active: boolean;
  autoplay_enabled: boolean;
  repeat_mode: RepeatMode;
  crossfade_enabled: boolean;
  // smart_fades_active: whether the effective crossfade is currently smart crossfade (server-derived,
  // read-only). Lets clients show a smart-fades indicator when crossfade is on and smart is active.
  smart_fades_active: boolean;
  // crossfade_available: whether crossfade can be switched on with the playback method of the
  // queue's player (server-derived, read-only); for a sync group that of its leader. An older
  // server leaves it out, which counts as available.
  crossfade_available?: boolean;
  // audio overlay: a looping sound effect mixed into this queue's playback.
  // overlay_source holds the selected sound effect (kept when the overlay is
  // disabled so it can be re-enabled with the same sound), overlay_volume is
  // the overlay loudness relative to the music in percent (100 = equally loud).
  overlay_enabled: boolean;
  overlay_source: ItemMapping | null;
  overlay_volume: number;
  current_index: number | null;
  index_in_buffer: number | null;
  // last_locked_index: the items up to and including this index are held by the player and
  // can't be moved or removed (server-derived, read-only). Null while nothing is locked.
  last_locked_index: number | null;
  // ended: whether the queue played all the way to its end and is waiting to be restarted
  // (server-derived, read-only). The position stays on the last item, so this flag is what
  // tells a finished queue apart from one that is merely stopped on that item. Pressing play
  // on an ended queue starts it over from the beginning.
  ended: boolean;
  elapsed_time: number;
  /**
   * UTC timestamp (seconds since epoch) when `elapsed_time` was last updated.
   *
   * Semantics/units:
   * - `elapsed_time` is expressed in seconds (number, can be fractional).
   * - `elapsed_time_last_updated` is a UTC timestamp in seconds since epoch.
   *   Convert to milliseconds (multiply by 1000) when comparing to Date.now().
   *
   * Use this timestamp to compute the current progress while playback is
   * ongoing by adding (now - elapsed_time_last_updated*1000)/1000 to
   * `elapsed_time`.
   */
  elapsed_time_last_updated: number;
  state: PlaybackState;
  current_item: QueueItem | null;
  next_item: QueueItem | null;
  // The queue's enqueued parent items (its origin), present regardless of mode.
  // When one or more sources are dynamic, the queue runs in dynamic mode
  // (is_dynamic), implicitly enabling autoplay and smart shuffle.
  sources: ItemMapping[];
  is_dynamic: boolean;
  // extra_attributes: additional attributes for this player_queue to store/forward
  // additional data that is not part of the standard model
  // must be serializable types only
  extra_attributes?: Record<string, unknown>;
}

// player

export interface OutputProtocol {
  // Represents an output protocol for a player.
  // This provides a unified view of all ways to play audio to a device:
  // - Native output (if player supports PLAY_MEDIA)
  // - Protocol outputs (AirPlay, Chromecast, DLNA, etc.)

  output_protocol_id: string; // Unique ID: "native" or protocol player_id
  name: string; // Display name: "Native (Sonos)" or "AirPlay"
  is_native: boolean; // True if this is the player's native output
  protocol_domain: string; // e.g., "airplay", "dlna"; the player's own domain for native
  priority: number; // Lower = more preferred (native = 0 if supported)
  available: boolean; // Whether this output protocol is currently available
  // derived_from: for a derived transport that rides on another protocol (e.g. a Sendspin
  // bridge over an AirPlay player), the output_protocol_id of the base output; null for direct outputs
  derived_from: string | null;
}

export enum ProtocolRole {
  // The role a protocol has within a player.
  NATIVE = "native", // the vendor-specific protocol of the device, with full control
  CONTROL = "control", // controls the device (e.g. power, volume) but does not play audio
  AUDIO = "audio", // a generic protocol that plays audio on the device (e.g. AirPlay)
  VIRTUAL = "virtual", // a protocol without a physical device behind it (e.g. a group player)
  UNKNOWN = "unknown",
}

export interface PlayerProtocolInfo {
  // A protocol a player is made up of (e.g. the device's own protocol plus AirPlay and Chromecast).
  protocol_id: string; // Unique ID of the protocol (its own id, not the player id)
  domain: string; // Domain of the protocol's provider, e.g. "airplay", "sonos"
  provider: string; // instance_id of the protocol's provider
  role: ProtocolRole;
  available: boolean; // Whether this protocol is currently available
  // active: the player's current playback path: the protocol of an app Music Assistant
  // did not start that the player shows, else the one of its active output
  active: boolean;
}

export interface DeviceInfo {
  model: string;
  manufacturer: string;
  software_version: string | null;
  model_id: string | null;
  manufacturer_id: string | null;
  // Identifiers for device identification and protocol player linking
  // Maps IdentifierType to value (e.g., MAC_ADDRESS -> "AA:BB:CC:DD:EE:FF")
  identifiers: Record<IdentifierType, string>;
}

export interface MediaItemPalette {
  background_dark: [number, number, number] | null;
  background_light: [number, number, number] | null;
  primary: [number, number, number] | null;
  accent: [number, number, number] | null;
  on_dark: [number, number, number] | null;
  on_light: [number, number, number] | null;
}

export interface PlayerMedia {
  uri: string; // uri or other identifier of the loaded media
  media_type: MediaType;
  title: string | null;
  artist: string | null;
  album: string | null;
  image_url: string | null;
  palette: MediaItemPalette | null;
  duration: number | null;
  source_id: string | null;
  elapsed_time: number | null;
  elapsed_time_last_updated: number | null;
  queue_item_id: string | null; // only set for requests from the queue controller
}

export interface PlayerSource {
  id: string;
  name: string;
  passive: boolean;
  // an input of a device, such as Line-in, TV or Optical
  is_input: boolean;
  // the player the source belongs to: in a player's source list only when that is
  // another player, in the list of live sources always; null for a source of no player
  owner_player_id: string | null;
  can_play_pause: boolean;
  can_seek: boolean;
  can_next_previous: boolean;
  can_shuffle: boolean;
  can_repeat: boolean;
  // the ordering the source reports for itself; null = it has not said
  shuffle_enabled: boolean | null;
  repeat_mode: RepeatMode | null;
}

export interface PlayerSoundMode {
  id: string;
  name: string;
  passive: boolean;
}

// TTS engine that can speak an announcement; its name is already
// formatted for display as "<provider> | <engine>".
export interface AnnouncementTtsEngine {
  uid: string;
  name: string;
}

export interface PlayerOptionEntry {
  key: string;
  name: string;
  type: PlayerOptionType;

  value: PlayerOptionValueType;
}

export interface PlayerOption {
  key: string;
  name: string;
  type: PlayerOptionType;

  translation_key: string;

  value: PlayerOptionValueType;
  read_only: boolean;

  min_value: number | null;
  max_value: number | null;
  step: number | null;

  options: PlayerOptionEntry[] | null;
}

export interface Player {
  player_id: string;
  provider: string;
  type: PlayerType;
  name: string;
  available: boolean;
  device_info: DeviceInfo;
  supported_features: PlayerFeature[];
  can_group_with: string[];
  // grouping_locked: the grouping of this player is read-only, so it can not be added
  // to a group either; missing when the server is older than this field
  grouping_locked?: boolean;
  enabled: boolean;

  elapsed_time: number | null;
  elapsed_time_last_updated: number | null;
  current_media: PlayerMedia | null;
  playback_state: PlaybackState;
  powered: boolean | null;
  volume_level: number | null;
  volume_muted: boolean | null;
  group_members: string[];
  static_group_members: string[];
  // active_source: id of the source the player is currently playing - its own queue_id for
  // Music Assistant playback, or an external source id. PlayerQueue.active is derived from
  // this, and PLAYER_UPDATED carries a new value before the queue is recalculated, so the
  // two can disagree for about half a second during a source handover.
  active_source: string | null;
  source_list: PlayerSource[];
  active_sound_mode: string | null;
  sound_mode_list: PlayerSoundMode[];
  options: PlayerOption[];
  active_group: string | null;
  synced_to: string | null;

  // group_volume: the server currently substitutes 0 for an unset value, so null does not
  // reach us today; it stays nullable because that substitution is a temporary shim for
  // older Home Assistant integration versions.
  group_volume: number | null;
  group_volume_muted: boolean | null;
  hide_in_ui: boolean;
  // private: the player belongs to a single device (a web/app client) or is an
  // internal anchor; together with hide_in_ui it keeps the player out of the
  // pickers on every other device
  private: boolean;
  icon: string;
  power_control: string;
  volume_control: string;
  mute_control: string;
  needs_setup: boolean;
  // setup_reason: why the player needs setup or has no way to play at all, such as
  // "pairing_required" or "provider_not_installed"; null when it gave no reason
  setup_reason: string | null;
  // this player (or a wrapped protocol child) offers a setup flow that can be re-run on demand
  has_setup_flow: boolean;
  // legacy_ids: ids the player was known under before (such as a player merged into it),
  // which it keeps answering to
  legacy_ids: string[];
  // protocols: the protocols the player is made up of, also those that are away
  protocols: PlayerProtocolInfo[];
  // channel_layout: how the speakers of a multi-channel player are laid out;
  // null for a player that is no set of speakers or whose layout is not known
  channel_layout?: ChannelLayout | null;

  // output_protocols: all available output methods for this player
  // Includes native output (if PLAY_MEDIA supported) + protocol outputs
  output_protocols: OutputProtocol[];

  // active_output_protocol: which output protocol is currently being used for playback
  // Can be "native" or a protocol player_id
  // null means no playback in progress or native playback without explicit selection
  active_output_protocol: string | null;

  // sleep_timer_expires_at: unix (utc) timestamp at which the active sleep timer
  // will stop playback, or null when no sleep timer is set.
  sleep_timer_expires_at: number | null;

  // sleep_timer_mode: the point at which the active sleep timer stops playback, or
  // null when no sleep timer is set. For END_OF_ITEM/END_OF_CHAPTER,
  // sleep_timer_expires_at is an estimate while playing and null while paused.
  sleep_timer_mode: SleepTimerMode | null;

  // active_source_audio: audio-path snapshot for a live external source (e.g.
  // Spotify Connect) playing on active_source; null while a queue item is
  // playing instead, or while nothing is known yet.
  active_source_audio: ActiveSourceAudioDetails | null;
}

// provider

export enum ProviderIconVariant {
  DEFAULT = "default",
  DARK = "dark",
  MONOCHROME = "monochrome",
}

export interface ProviderManifest {
  // ProviderManifest, details of a provider.
  type: ProviderType;
  domain: string;
  name: string;
  description: string;
  codeowners: string[];
  credits: string[];
  requirements: string[];
  // documentation: link/url to documentation.
  documentation: string | null;
  // multi_instance: whether multiple instances of the same provider are allowed/possible
  multi_instance: boolean;
  // builtin: whether this provider is a system/builtin and can not disabled/removed
  builtin: boolean;
  // allow_disable: whether this provider can be disabled (used with builtin)
  allow_disable: boolean;
  // has_setup_flow: whether setup can be run again to reconfigure the provider
  has_setup_flow: boolean;
  // self_service: whether a member may set up (and reconfigure) a music source of
  // this provider itself, instead of only a user who manages every music source
  self_service: boolean;
  stage: ProviderStage;
  // tier: who builds and maintains the provider
  tier: ProviderTier;
  // support_url: where the maintainer takes reports, null = the project's support repository
  support_url: string | null;
  // icon: material design icon
  icon: string | null;
  // icon_images: which icon variants this provider supplies as image files.
  icon_images: ProviderIconVariant[];
  // depends on: domain of another provider that is required for this provider
  depends_on: string | null;
  // menu_actions: entries this provider adds to the menu of a media item;
  // absent from an older server
  menu_actions?: ProviderMenuAction[];
  // provides: what the provider offers whatever its config, for discovery only:
  // the media types of a music provider, audio_source for one that plays audio
  // into Music Assistant, or the main features of a plugin; absent from an
  // older server
  provides?: ProviderOffering[];
  // page: a page this provider serves, listed in the app's menu; an older
  // server declares none
  page?: ProviderPage | null;
}

export interface ProviderPage {
  // A page a provider serves, opened through providers/open_page.
  // label: the text of the menu entry, already in the user's language
  label: string;
  // scope: what a user needs to see and open the page
  scope: Scope;
  // icon: name of a material design icon, such as mdi-chart-line
  icon: string | null;
}

export interface ProviderMenuAction {
  // An entry a provider adds to the menu of a media item.
  // id: names the action within its provider
  id: string;
  // label: the text of the entry, already in the user's language
  label: string;
  // media_types: the kinds of media item the entry is offered for
  media_types: MediaType[];
  // scope: what a user needs to see and use the entry
  scope: Scope;
  // icon: name of a material design icon, such as mdi-image-frame
  icon: string | null;
  // requires_player: whether the action acts on a player, which the app then passes
  requires_player: boolean;
}

export enum ProviderOffering {
  // what a music provider offers
  ARTIST = "artist",
  ALBUM = "album",
  TRACK = "track",
  PLAYLIST = "playlist",
  RADIO = "radio",
  PODCAST = "podcast",
  AUDIOBOOK = "audiobook",
  SOUND_EFFECT = "sound_effect",
  // live audio played into Music Assistant
  AUDIO_SOURCE = "audio_source",
  // what a plugin delivers
  AI = "ai",
  TTS = "tts",
  SCROBBLE = "scrobble",
  ASSISTANT = "assistant",
  VISUALIZER = "visualizer",
  RECOMMENDATIONS = "recommendations",
  FUN = "fun",
  // the fallback for a value that is not known
  UNKNOWN = "unknown",
}

export enum ProviderStage {
  ALPHA = "alpha",
  BETA = "beta",
  STABLE = "stable",
  EXPERIMENTAL = "experimental",
  UNMAINTAINED = "unmaintained",
  DEPRECATED = "deprecated",
}

export enum ProviderTier {
  CORE = "core",
  COMMUNITY = "community",
}

export enum ProviderStatus {
  LOADED = "loaded",
  LOADING = "loading",
  DISABLED = "disabled",
  AUTH_REQUIRED = "auth_required",
  INCOMPATIBLE = "incompatible",
  ERROR = "error",
  // the code of the provider is not on this server; the reason is in last_error
  UNAVAILABLE = "unavailable",
}

export interface ProviderError {
  // Structured error describing why a provider failed to load. The server
  // localizes `message` (translation key/args are stripped server-side), so the
  // client renders it directly.
  error_code: number;
  message: string;
}

export enum CommunityProviderState {
  AVAILABLE = "available",
  INSTALLED = "installed",
  UPDATE_AVAILABLE = "update_available",
  RESTART_REQUIRED = "restart_required",
  BLOCKED = "blocked",
  UNAVAILABLE = "unavailable",
  WITHDRAWN = "withdrawn",
}

export interface CommunityProvider {
  // A provider of the community catalog: one that can be installed, or one that is.
  domain: string;
  // owner/name of the repository on GitHub
  repository: string;
  maintainers: string[];
  // a data URI to show in an image element
  icon: string | null;
  // the manifest of the installed version, else the one of the latest version
  manifest: ProviderManifest;
  state: CommunityProviderState;
  installed_version: string | null;
  // whether that is a pre-release
  installed_prerelease?: boolean;
  // the version an update installs, else the newest one this server gets: a
  // pre-release only while pre-releases are switched on
  latest_version: string | null;
  // the version an update installs, whatever the state; lower than the installed
  // one when that is a pre-release and pre-releases are switched off
  update_version: string | null;
  // whether pre-releases are offered to this server as well, and the one the
  // catalog has, also while they are not
  prereleases?: boolean;
  prerelease_version?: string | null;
  // the version that becomes active at the next start of the server
  pending_version: string | null;
  // a version that failed to load here; installed again only when asked for by domain
  failed_version: string | null;
  // ISO dates: when it entered the catalog, and when latest_version was released
  added: string | null;
  released: string | null;
  // the GitHub release page of latest_version, and its release notes as markdown while an update to it is on offer
  release_url?: string | null;
  release_notes?: string | null;
  // what the catalog says about a provider it blocked or withdrew, and where it explains it
  reason: string | null;
  reason_url: string | null;
  // why an installed provider does not run
  error: ProviderError | null;
  // what the app tells the admin until it is dismissed: "moved"
  notice: string | null;
}

export enum CatalogRecommendationReason {
  // Why the Marketplace suggests a provider, in the order the suggestions come in.
  DISCOVERED = "discovered",
  COMPLEMENTS = "complements",
  POPULAR = "popular",
  NEW = "new",
  UPDATED = "updated",
}

export interface CatalogRecommendation {
  // A provider the Marketplace suggests the user adds, and why.
  domain: string;
  reason: CatalogRecommendationReason;
  // for complements: the domain of the provider it goes well with, which is set up
  detail: string | null;
}

export interface ProviderInstance {
  // Provider instance details when a provider is serialized over the api.
  type: ProviderType;
  domain: string;
  name: string;
  instance_id: string;
  supported_features: ProviderFeature[];
  available: boolean;
  is_streaming_provider: boolean | null;
  supported_artist_types: ArtistType[];
  // user id of the owner of a music source, null without one and for anything else
  owner: string | null;
}

export interface DashboardDevice {
  // A dashboard endpoint self-registered with the server (e.g. a Chromecast).
  dashboard_id: string;
  name: string;
  supported_types: DashboardType[];
  provider_domain_hint: string | null; // provider domain used to resolve this endpoint's icon
}

export type DashboardType = "party" | "now_playing" | "music_quiz";

export interface DashboardSession {
  // An active dashboard cast session on a device.
  dashboard_id: string;
  name: string;
  dashboard: DashboardType;
  player_id: string | null; // target player for the now_playing dashboard
}

export enum TaskStatus {
  IDLE = "idle",
  PENDING = "pending",
  RUNNING = "running",
  SUCCESS = "success",
  PARTIAL_SUCCESS = "partial_success",
  FAILED = "failed",
  CANCELLED = "cancelled",
  UNKNOWN = "unknown",
}

export enum TaskScheduleType {
  HOURLY = "hourly",
  DAILY = "daily",
  WEEKLY = "weekly",
  UNKNOWN = "unknown",
}

export interface TaskSchedule {
  type: TaskScheduleType;
  enabled: boolean;
  every?: number | null;
  days_of_week?: number[] | null;
  hour?: number | null;
  minute?: number | null;
}

export type TaskMetadataValue =
  | null
  | boolean
  | number
  | string
  | TaskMetadataValue[]
  | { [key: string]: TaskMetadataValue };

export type TaskMetadata = Record<string, TaskMetadataValue>;

export interface BackgroundTask {
  id: string;
  name: string;
  status: TaskStatus;
  report: string | null;
  logs: string[];
  schedule: TaskSchedule | null;
  last_run: string | null;
  next_run: string | null;
  user_id: string | null;
  last_run_user_id: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
  last_error: string | null;
  failure_count: number;
  failure_messages: string[];
  metadata: TaskMetadata;
  progress: number | null;
  progress_text: string | null;
  allow_retry: boolean;
  allow_cancel: boolean;
}

export enum MobileDeviceType {
  ALL,
  TABLET,
  PHONE,
}

// Authentication interfaces

export enum UserRole {
  // The ids of the builtin user roles; User.role may also hold the id of a
  // custom role (see Role).
  ADMIN = "admin",
  USER = "user",
  GUEST = "guest",
  // service accounts, such as the Home Assistant integration
  SERVICE = "service",
}

export enum Scope {
  // Fine grained access to (parts of) the API, granted through the user's role.
  ALL = "*",
  LIBRARY_READ = "library.read",
  LIBRARY_WRITE = "library.write",
  LIBRARY_MANAGE = "library.manage",
  PLAYERS_READ = "players.read",
  PLAYERS_CONTROL = "players.control",
  QUEUES_READ = "queues.read",
  QUEUES_CONTROL = "queues.control",
  PROVIDERS_READ = "providers.read",
  CONFIG_PLAYERS_READ = "config.players.read",
  CONFIG_PLAYERS_WRITE = "config.players.write",
  CONFIG_PROVIDERS_READ = "config.providers.read",
  CONFIG_PROVIDERS_WRITE = "config.providers.write",
  // add and manage the music sources you own yourself
  CONFIG_PROVIDERS_OWN = "config.providers.own",
  CONFIG_CORE_READ = "config.core.read",
  CONFIG_CORE_WRITE = "config.core.write",
  USERS_READ = "users.read",
  USERS_MANAGE = "users.manage",
  USERS_IMPERSONATE = "users.impersonate",
  USERS_INVITE = "users.invite",
  SYSTEM_READ = "system.read",
  SYSTEM_MANAGE = "system.manage",
}

export enum AuthProviderType {
  BUILTIN = "builtin",
  HOME_ASSISTANT = "homeassistant",
  OIDC = "oidc",
}

export interface User {
  user_id: string;
  username: string;
  // role: the id of the role assigned to the user, one of UserRole for the builtin roles
  role: string;
  enabled: boolean;
  created_at: string;
  display_name: string | null;
  avatar_url: string | null;
  // email: only an administrator sets it
  email?: string | null;
  preferences: Record<string, unknown>;
  // provider_filter: the music sources the user may use, derived by the server
  // from the access records of the sources (read-only)
  provider_filter: string[];
  player_filter: string[];
  // has_password: read it with userHasPassword(), a server may leave it out
  has_password?: boolean;
  // login_methods: "password" and the provider_id of each linked sign-in that
  // works right now; only filled in the user listing
  login_methods?: string[];
  // Use authManager.isPartyGuest() to check for party sessions.
}

export interface UserSummary {
  // The public face of a user account, safe to serve to every member.
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface Role {
  // A user role: a named set of scopes.
  role_id: string;
  // name: the English name of a builtin role (shown translated by its id), or
  // the name an admin gave a custom role
  name: string;
  scopes: string[];
  // builtin: a role that ships with Music Assistant and can not be changed or removed
  builtin: boolean;
}

export interface AuthToken {
  token_id: string;
  name: string;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
  is_long_lived: boolean;
}

/** An account at an identity provider, or at Home Assistant, that a user signs in with. */
export interface UserIdentity {
  identity_id: string;
  user_id: string;
  provider_type: AuthProviderType;
  // the provider_id of its sign-in method
  provider_id: string;
  provider_name: string;
  issuer: string;
  // the profile the identity provider gave at the last sign-in
  email: string | null;
  email_verified: boolean;
  display_name: string | null;
  created_at: string;
  // null until the first sign-in after linking, and always for Home Assistant
  last_login_at: string | null;
}

/** A passkey a user signs in with. */
export interface PasskeyInfo {
  credential_id: string;
  user_id: string;
  // the host name the passkey works on
  rp_id: string;
  name: string;
  // false when the server is not reachable at rp_id (any more)
  usable: boolean;
  created_at: string;
  last_used_at: string | null;
}

/** What the browser needs to create a passkey. */
export interface PasskeyRegistration {
  // identifies this registration when the created passkey is sent back
  challenge_id: string;
  options: PublicKeyCredentialCreationOptionsJSON;
}

/** What a browser answers about a passkey, its binary values in base64url. */
export interface PasskeyResponse {
  id: string;
  rawId: string;
  type: string;
  authenticatorAttachment?: string;
  clientExtensionResults: AuthenticationExtensionsClientOutputs;
}

/** The passkey a browser created. */
export interface PasskeyRegistrationResponse extends PasskeyResponse {
  response: {
    clientDataJSON: string;
    attestationObject: string;
    // how the browser reaches the passkey; left out when it doesn't tell
    transports?: string[];
  };
}

/** What the browser needs to sign in with a passkey. */
export interface PasskeySignIn {
  // identifies this sign-in when the answer is sent back
  challenge_id: string;
  options: PublicKeyCredentialRequestOptionsJSON;
}

/** The answer of the passkey that the user picked to sign in with. */
export interface PasskeySignInResponse extends PasskeyResponse {
  response: {
    clientDataJSON: string;
    authenticatorData: string;
    signature: string;
    userHandle?: string;
  };
}

export interface PasskeySignInResult {
  success: boolean;
  access_token?: string;
  error?: string;
  translation_key?: string;
}

/** The sign-in of a device, such as a TV, that a user is asked to approve. */
export interface DeviceSignInRequest {
  user_code: string;
  // the name the device gave itself
  device_name: string;
  // seconds
  expires_in: number;
}

export interface AuthProvider {
  provider_id: string;
  provider_type: AuthProviderType;
  requires_redirect: boolean;
  // whether a sign-in can return to the remote app; servers before schema 87 omit it
  supports_remote_app?: boolean;
  // the name and icon of the method; the username and password method has neither
  name?: string;
  icon?: string;
}

/** The sign-in policy of the server, as an administrator set it. */
export interface AuthPolicy {
  // whether everyone may sign in with a password; administrators always can
  password_login_enabled: boolean;
  // the sign-in method the login page opens right away, also while it is not loaded
  auto_launch_provider_id: string | null;
  // whether password sign-in can be off right now; while it is stored as off and
  // this is false, the server lets everyone sign in with a password again
  can_disable_password_login: boolean;
  cannot_disable_reason: string | null;
}

/** A way to sign in that the login page can offer next to the password form. */
export interface SignInMethod {
  provider_id: string;
  provider_type: string;
  name: string;
  icon: string;
  requires_redirect: boolean;
  available: boolean;
  unavailable_reason: string | null;
  supports_remote_app: boolean;
}

/** What the login page offers right now. */
export interface SignInOptions {
  methods: SignInMethod[];
  password_enabled: boolean;
  // null while the chosen method can not be used
  auto_launch_provider_id: string | null;
  // the host name a client can create and use a passkey on over this connection,
  // null when the connection has none
  passkey_rp_id: string | null;
}

/** The PKCE challenge of a sign-in that the app completes itself. */
export interface AuthorizationChallenge {
  // the S256 challenge of the app's code verifier
  code_challenge: string;
  // where the browser returns to: the return URL ("server"), or the remote app
  // ("app"), which is only accepted over Remote Access
  redirect_target: "server" | "app";
  // links the account to the signed-in user instead of signing a user in
  purpose?: "link";
}

export interface AuthorizationStart {
  // null when the server refused to start the sign-in, with the reason in error
  authorization_url: string | null;
  // servers before schema 87 omit state and expires_at
  state?: string;
  expires_at?: string;
  error?: string;
  translation_key?: string;
}

export interface AuthExchangeResult {
  success: boolean;
  // absent when the sign-in was started to link an account
  access_token?: string;
  error?: string;
  translation_key?: string;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface LoginRequest {
  provider_id: string;
  credentials: LoginCredentials;
  device_name?: string;
}

export interface LoginResponse {
  success: boolean;
  token?: string;
  user?: User;
  error?: string;
}

export interface SetupRequest {
  username: string;
  password: string;
  display_name?: string;
  device_name?: string;
}

// AI interfaces

export enum AIEngineKind {
  TEXT = "text",
  SPEECH = "speech",
  IMAGE = "image",
}

/** An AI engine a plugin provides. */
export interface AIEngine {
  uid: string;
  // the engine name, prefixed with the name of the plugin it comes from
  name: string;
  kind: AIEngineKind;
  // the instance id of the plugin providing the engine
  provider: string;
}

/** An engine setting of a core module or provider, with the engine it selects. */
export interface AIEngineUsage {
  owner_type: "core" | "provider";
  // the core module domain or provider instance id
  owner: string;
  domain: string;
  // the provider instance name or the core module name
  name: string;
  key: string;
  kind: AIEngineKind;
  // the setting is changed through the setup flow of the provider
  in_setup_data: boolean;
  // the setting follows the default engine of its kind
  follows_default: boolean;
  // the uid of the selected engine, null when it selects no available engine
  engine: string | null;
}

/** The AI search of the current user. */
export interface AISearchInfo {
  // the name of the AI engine that the typed text is sent to
  engine_name: string;
  // the media types it can suggest
  media_types: MediaType[];
}

/** A concrete search the AI made of the typed text. */
export interface AISearchSuggestion {
  media_type: MediaType;
  name: string;
  artist: string | null;
  // the text to search for
  search_query: string;
}

// Remote Access interfaces

export interface RemoteAccessInfo {
  enabled: boolean;
  running: boolean;
  connected: boolean;
  remote_id: string;
  using_ha_cloud: boolean;
  signaling_url: string;
}

// Storage interfaces

export enum StorageUsage {
  // anything a music source can use
  MEDIA = "media",
  // the server's own data and cache directories
  DATA = "data",
  CACHE = "cache",
}

export enum StorageKind {
  BUILTIN_MEDIA = "builtin_media",
  CONTAINER_VOLUME = "container_volume",
  NETWORK_SHARE = "network_share",
  REMOVABLE = "removable",
  LOCAL_DISK = "local_disk",
  // a folder an admin registered on the Storage page
  MANUAL = "manual",
}

export enum ShareType {
  CIFS = "cifs",
  NFS = "nfs",
}

export enum MountBackend {
  SUPERVISOR = "supervisor",
  LOCAL_MOUNT = "local_mount",
}

/** A folder or volume the server can see, identified by its path. */
export interface StorageLocation {
  // absolute path inside the server process
  path: string;
  name: string;
  usage: StorageUsage;
  kind: StorageKind;
  // usable right now (mounted and a directory)
  available: boolean;
  read_only: boolean;
  // created by Music Assistant; only managed locations can be edited or removed
  managed: boolean;
  backend: MountBackend | null;
  fstype: string | null;
  mountpoint: string | null;
  // key of a managed network share, used to update, reload or remove it
  share_name: string | null;
  share_type: ShareType | null;
  server: string | null;
  // cifs share name or nfs export path
  share: string | null;
  username: string | null;
  // protocol version the user picked; null is automatic
  version: string | null;
  free_space_gb: number | null;
  total_space_gb: number | null;
  // size of the directory itself; data and cache locations only
  used_space_gb: number | null;
  // localized reason why the location is not available
  error: string | null;
  // names of the music sources that read from the location; empty for a caller that
  // does not manage every source. A location in use can not be removed
  used_by: string[];
  // names of the music sources whose own folder holds this location, so they read its
  // files as part of their folder; they do not keep the location from being removed
  read_by: string[];
}

export interface StorageInfo {
  // filtered by what the caller may see
  locations: StorageLocation[];
  // a backend that can mount a network share is available
  can_mount_shares: boolean;
  mount_backend: MountBackend | null;
  supported_share_types: ShareType[];
  // the protocol versions the mount backend can honour per share type, next to
  // automatic; an empty or missing list means the version can not be chosen
  supported_share_versions: Partial<Record<ShareType, string[]>>;
  // a folder on the server itself can be registered
  can_add_local_folder: boolean;
}

/** The folder a Local files source reads its music from. */
export interface SourceFolder {
  // absolute path inside the server process
  path: string;
  // innermost storage location holding the folder, as last known; null when there is
  // none or the caller may not see it
  location: StorageLocation | null;
}

/** The connection settings of a network share, as the add and update commands take them. */
export interface NetworkShareSettings {
  server: string;
  // cifs share name or nfs export path
  share: string;
  // null is a guest
  username?: string | null;
  // omitted keeps the stored one on an update
  password?: string | null;
  // null is automatic
  version?: string | null;
  read_only?: boolean;
}

// Party interfaces

export interface PartyConfig {
  enable_rate_limiting: boolean;
  enable_add_queue: boolean;
  add_queue_limit: number;
  add_queue_refill_minutes: number;
  enable_boost: boolean;
  boost_limit: number;
  boost_refill_minutes: number;
  enable_skip_song: boolean;
  skip_song_limit: number;
  skip_song_refill_minutes: number;
  // Number of distinct guests that must vote before the current song is skipped
  skip_votes_required: number;
  karaoke_mode: boolean;
  highlight_ahead: boolean;
  request_badge_color?: string;
  boost_badge_color?: string;
  anti_burn_in: boolean;
  party_name: string | null;
  qr_text: string | null;
  hide_back_button: boolean;
  show_progress_bar: boolean;
  prevent_duplicate_tracks: boolean;
  // Shared-audio experience for guests: "venue" (opt-in) or "remote" (silent disco).
  mode?: "venue" | "remote";
}

export interface SmartPlaylistRules {
  genre_ids: number[];
  artist_ids: number[];
  album_ids: number[];
  folder_paths?: string[];
  favorites_only: boolean;
  exclude_favorites?: boolean;
  explicit?: boolean | null;
  seed_track_uris?: string[];
  seed_artist_uris?: string[];
  seed_album_uris?: string[];
  seed_playlist_uris?: string[];
  seed_names?: Record<string, string>;
  min_popularity?: number | null;
  logic: "AND" | "OR";
  limit: number;
  genre_names?: Record<number, string>;
  artist_names?: Record<number, string>;
  album_names?: Record<number, string>;
  year_from?: number | null;
  year_to?: number | null;
  excluded_artist_ids?: number[];
  excluded_album_ids?: number[];
  excluded_genre_ids?: number[];
  excluded_track_uris?: string[];
  excluded_artist_names?: Record<number, string>;
  excluded_album_names?: Record<number, string>;
  excluded_genre_names?: Record<number, string>;
  album_types?: string[];
  excluded_album_types?: string[];
  min_duration?: number | null;
  max_duration?: number | null;
  last_played_before_value?: number | null;
  last_played_before_unit?: string | null;
}

export interface SmartPlaylistTrackStats {
  count: number;
  duration_seconds: number;
}

// AI Radio interfaces

export type AIRadioSectionType = "ai_text" | "ai_meta";
export type AIRadioWebSearchMode = "disabled" | "allow" | "force";

export interface AIRadioSectionConstraints {
  max_chars?: number;
}

export interface AIRadioSection {
  id: string;
  name: string;
  type: AIRadioSectionType;
  prompt: string;
  web_search?: AIRadioWebSearchMode;
  constraints?: AIRadioSectionConstraints;
  cover_image?: string;
  /** Whether this segment may carry over the next track's intro. */
  allow_post?: boolean;
}

export interface AIRadioOptionalGuards {
  min_gap_songs?: number;
  min_gap_minutes?: number;
  require_placeholders_present?: string[];
}

export interface AIRadioAlternativeChoice {
  section: string;
  weight: number;
}

export interface AIRadioFlowMust {
  MUST: string;
}

export interface AIRadioFlowAlternative {
  ALTERNATIVE: {
    choices: AIRadioAlternativeChoice[];
  };
}

export interface AIRadioFlowOptional {
  OPTIONAL: {
    section: string;
    chance?: number;
    guards?: AIRadioOptionalGuards;
  };
}

export type AIRadioFlowItem =
  AIRadioFlowMust | AIRadioFlowAlternative | AIRadioFlowOptional;

export type AIRadioPlacement =
  "start_of_playlist" | "between_songs" | "end_of_playlist";

export interface AIRadioSectionOrderRule {
  when: AIRadioPlacement;
  flow: AIRadioFlowItem[];
}

export interface AIRadioHost {
  id: string;
  name: string;
  instructions: string;
  // tts_engine: "" means use the provider default engine
  tts_engine: string;
  // language: "" means follow the server language
  language: string;
  // options: free-form key/value pairs passed straight through to the TTS engine
  options: Record<string, unknown>;
  section_ids: string[];
  section_order: AIRadioSectionOrderRule[];
  merge_section_id: string;
  // set on an untouched copy of a bundled preset, which the server keeps in sync
  preset_id?: string;
  preset_hash?: string;
}

export interface AIRadioStation {
  id: string;
  name: string;
  source_playlist_id: string;
  source_playlist_provider: string;
  default_player_id?: string;
  max_duration_minutes?: number;
  shuffle_source_tracks?: boolean;
  host_id: string;
  // the user-uploaded picture; set and removed only through its own commands
  image?: MediaItemImage;
}

/**
 * Per-queue AI DJ state. `station_id` is "" for a manually armed DJ and the
 * show's id when the DJ was auto-armed by playing that show (i.e. it's on air).
 */
export type AIRadioQueueDJStatus = Record<
  string,
  { host_id: string; station_id: string }
>;

/** Refetch hints the ai_radio plugin broadcasts as PROVIDER_EVENT payloads; they carry no state. */
export type AIRadioEventName =
  | "hosts_updated"
  | "stations_updated"
  | "sections_updated"
  | "queue_dj_updated";

// Sendspin Sync interfaces

export interface CalibrationPlayer {
  player_id: string;
  name: string;
  // whether the speaker is busy with the user's own content, so a client can warn
  // before a session takes it over
  busy: boolean;
  // whether the server can write a delay to this speaker. A speaker that cannot
  // take one is still worth measuring — the number is set on the device by hand
  adjustable: boolean;
  // whether the speaker is muted or turned all the way down, which the server
  // refuses to start a session over
  silent: boolean;
}

export interface CalibrationApplyResult {
  // the absolute delay the server wrote to each speaker, replacing what it held
  applied: Record<string, number>;
  // the delay each of those speakers carried before the session, which is what
  // to set it back to by hand to undo the correction
  previous: Record<string, number>;
  // for each speaker the server could not write to, the delay to ADD to whatever
  // the device already applies — not a value to set. The server does not read the
  // device's own delay, because the figure it can read is a configured default the
  // device may not be carrying, and trusting it would move the reference every
  // other speaker is normalised against
  manual: Record<string, number>;
}

export interface CalibrationSessionState {
  anchor_player_id: string;
  player_ids: string[];
  soloed_player_id: string | null;
  streaming: boolean;
}
