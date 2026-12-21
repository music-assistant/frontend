import type {
  AIRadioAlternativeChoice,
  AIRadioFlowItem,
  AIRadioHost,
  AIRadioOptionalGuards,
  AIRadioSection,
  AIRadioSectionOrderRule,
  AIRadioStation,
  AIRadioWebSearchMode,
  Player,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";

// Sentinel for "no selection" in shadcn Select components, which do not
// allow SelectItem values to be empty strings.
export const NONE_SELECT_VALUE = "__none__";

export const deepClone = <T>(value: T): T => {
  return JSON.parse(JSON.stringify(value)) as T;
};

export const slugify = (value: string) => {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug || "item";
};

export const errorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  if (error && typeof error === "object") {
    const data = error as Record<string, unknown>;
    for (const key of ["message", "error", "detail", "reason"]) {
      if (typeof data[key] === "string" && data[key].trim()) {
        return data[key];
      }
    }
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
  return String(error);
};

export const formatTimestamp = (value?: string) => {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString();
};

// -----------------------------------------------------------------------
// Host model: the UI "segment" representation of a host's spoken content,
// and the compiler/decompiler for the backend host+section contract.
// -----------------------------------------------------------------------

/** One spoken segment a host can play, edited as a single row in the host editor. */
export interface ShowSegment {
  id: string;
  name: string;
  prompt: string;
  webSearch: AIRadioWebSearchMode;
  allowPost: boolean;
  maxChars: number;
  plays: PlaysRule;
}

/**
 * When a segment plays, expressed in UI-friendly terms.
 * Compiles down to MUST (start/end/every_song) or OPTIONAL with derived
 * chance/guards (every_n_songs/every_n_min/occasionally) — see compileHost.
 */
export type PlaysRule =
  | { kind: "start" }
  | { kind: "end" }
  | { kind: "every_song" }
  | { kind: "every_n_songs"; n: number }
  | { kind: "every_n_min"; n: number }
  | { kind: "occasionally"; percent: number };

/** Station-level fields the Customize UI edits. */
export interface ShowBasics {
  id?: string;
  name: string;
  sourcePlaylistId: string;
  sourcePlaylistProvider: string;
  defaultPlayerId: string;
  maxDurationMinutes: number;
  shuffleSourceTracks: boolean;
}

/** A show is just a playlist plus a reference to the host that voices it. */
export interface ShowDraft {
  basics: ShowBasics;
  hostId: string;
}

const SONG_TRANSITION_PROMPT =
  "The previous track was <prev_songinfo> and the next track is <next_songinfo>. Bridge the two with one natural link, such as a shared era, scene, mood or a surprising contrast, then hand off by naming the next artist and title once. No filler, and mention the previous track at most in passing.";

/** Neutral starter instructions for a brand-new custom host, mirroring the server's built-in default. */
export const GENERIC_HOST_INSTRUCTIONS =
  "You are a warm, sharp, music-literate radio host, slightly premium without sounding formal. Keep segments concise, skip cliches and filler, use concrete details when you have them, and keep a believable flow from one segment into the next. Write for spoken delivery: short sentences, no lists, no headings, no emojis, no stage directions. Never invent facts, dates or quotes; when you lack a detail, say less. Never mention being an AI. Name artists, tracks and albums in their original language and never translate them; when unsure of a name's original form, use its English form. Respelling a name for pronunciation is fine.";

/**
 * Persona-neutral segment templates mirroring the server's built-in section
 * defaults (ai_radio provider's `_default_sections_template`) where one exists.
 */
export const GENERIC_SEGMENT_TEMPLATES: ShowSegment[] = [
  {
    id: "intro",
    name: "Intro",
    prompt:
      "The next track is <next_songinfo>. Open the program: a brief welcome, one concrete hook about the song or artist, then hand off by naming the artist and title once.",
    webSearch: "disabled",
    allowPost: false,
    maxChars: 650,
    plays: { kind: "start" },
  },
  {
    id: "transition",
    name: "Transition",
    prompt: SONG_TRANSITION_PROMPT,
    webSearch: "allow",
    allowPost: false,
    maxChars: 650,
    plays: { kind: "every_song" },
  },
  {
    id: "weather",
    name: "Weather",
    prompt:
      "Using <weather_hourly> and <timestamp>, give a short spoken weather update: how it feels right now, what changes over the next few hours, and one practical tip if the forecast calls for it. Pick the two or three numbers that matter instead of reading the whole table.",
    webSearch: "disabled",
    allowPost: false,
    maxChars: 500,
    plays: { kind: "every_n_min", n: 60 },
  },
  {
    id: "news",
    name: "News",
    prompt:
      "Give a short global news bulletin anchored to <timestamp>. Search the web for today's headlines and pick two or three current, broadly relevant items, each in one or two spoken sentences, fact-focused and clearly separated. Lead with the item most listeners care about and skip speculation.",
    webSearch: "force",
    allowPost: false,
    maxChars: 700,
    plays: { kind: "every_n_min", n: 60 },
  },
  {
    id: "artist_fact",
    name: "Artist fact",
    prompt:
      "The next track is <next_songinfo>. Share one genuinely interesting fact about the track or its artist, keeping it precise, engaging, and free of generic trivia.",
    webSearch: "allow",
    allowPost: false,
    maxChars: 500,
    plays: { kind: "every_n_songs", n: 3 },
  },
  {
    id: "sign_off",
    name: "Sign-off",
    prompt:
      "The last track played was <prev_songinfo>. Close the program: one short reflection on the set or that last track, a warm farewell, and a line that sounds like the real end of a radio segment. Do not announce another track.",
    webSearch: "disabled",
    allowPost: false,
    maxChars: 650,
    plays: { kind: "end" },
  },
];

const GENERIC_HOST_SEED_IDS = ["intro", "transition", "sign_off"] as const;

/**
 * One segment per placement (start/every_song/end) for a brand-new custom
 * host, so it starts generic rather than cloned from a persona preset.
 */
export const GENERIC_HOST_SEGMENTS: ShowSegment[] =
  GENERIC_SEGMENT_TEMPLATES.filter((segment) =>
    (GENERIC_HOST_SEED_IDS as readonly string[]).includes(segment.id),
  );

/** Prompt for the hidden ai_meta merge section, verbatim from the backend example. */
export const MERGE_SECTION_PROMPT =
  "Merge the drafts below into one coherent radio break. Preserve factual content, remove duplication, and make the final segment sound like one host speaking naturally.\n<section_drafts>";

const GUARD_PLACEHOLDER_TOKENS = ["<weather_hourly>", "<timestamp>"] as const;

const detectRequiredPlaceholders = (prompt: string): string[] => {
  return GUARD_PLACEHOLDER_TOKENS.filter((token) => prompt.includes(token));
};

const buildOptionalGuards = (
  prompt: string,
  minGapSongs: number,
  minGapMinutes: number,
): AIRadioOptionalGuards => ({
  min_gap_songs: minGapSongs,
  min_gap_minutes: minGapMinutes,
  max_per_60min: 0,
  require_placeholders_present: detectRequiredPlaceholders(prompt),
});

const flowItemForBetweenSegment = (segment: ShowSegment): AIRadioFlowItem => {
  const { plays } = segment;
  switch (plays.kind) {
    case "every_n_songs": {
      const n = Math.max(1, plays.n);
      return {
        OPTIONAL: {
          section: segment.id,
          chance: Math.min(1, 2 / n),
          guards: buildOptionalGuards(segment.prompt, n, 0),
        },
      };
    }
    case "every_n_min": {
      const n = Math.max(1, plays.n);
      return {
        OPTIONAL: {
          section: segment.id,
          chance: 1,
          guards: buildOptionalGuards(segment.prompt, 0, n),
        },
      };
    }
    case "occasionally": {
      const percent = Math.min(100, Math.max(0, plays.percent));
      return {
        OPTIONAL: {
          section: segment.id,
          chance: percent / 100,
          guards: buildOptionalGuards(segment.prompt, 1, 0),
        },
      };
    }
    // every_song (start/end never reach this list, see compileShow).
    default:
      return { MUST: segment.id };
  }
};

/** Appends numeric suffixes until `id` is not already in `used`, then reserves it. */
const dedupeId = (id: string, used: Set<string>): string => {
  let candidate = id;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${id}_${suffix}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
};

interface CompiledSegments {
  sections: AIRadioSection[];
  sectionOrder: AIRadioSectionOrderRule[];
  mergeSectionId: string;
}

/**
 * Builds a host's sections + section_order, namespacing ids with hostId
 * (shared sections library) idempotently for decompileHost round-trips.
 */
const compileSegments = (
  segments: ShowSegment[],
  hostId: string,
): CompiledSegments => {
  const usedIds = new Set<string>();

  const sections: AIRadioSection[] = [];
  const resolved = segments.map((segment) => {
    const rawId = segment.id || segment.name;
    const prefix = `${hostId}_`;
    const namespacedId = rawId.startsWith(prefix) ? rawId : `${prefix}${rawId}`;
    const id = dedupeId(slugify(namespacedId), usedIds);
    sections.push({
      id,
      name: segment.name,
      type: "ai_text",
      web_search: segment.webSearch,
      // a closing segment has nothing after it to talk over
      allow_post: segment.allowPost && segment.plays.kind !== "end",
      prompt: segment.prompt,
      constraints: { max_chars: segment.maxChars },
    });
    return { ...segment, id };
  });

  const startSegments = resolved.filter((s) => s.plays.kind === "start");
  const endSegments = resolved.filter((s) => s.plays.kind === "end");
  const betweenSegments = resolved.filter(
    (s) => s.plays.kind !== "start" && s.plays.kind !== "end",
  );

  const sectionOrder: AIRadioSectionOrderRule[] = [];
  if (startSegments.length) {
    sectionOrder.push({
      when: "start_of_playlist",
      flow: startSegments.map((s) => ({ MUST: s.id })),
    });
  }
  if (betweenSegments.length) {
    sectionOrder.push({
      when: "between_songs",
      flow: betweenSegments.map((s) =>
        s.plays.kind === "every_song"
          ? { MUST: s.id }
          : flowItemForBetweenSegment(s),
      ),
    });
  }
  if (endSegments.length) {
    sectionOrder.push({
      when: "end_of_playlist",
      flow: endSegments.map((s) => ({ MUST: s.id })),
    });
  }

  const mergeSectionId = dedupeId(`${hostId}_smoother`, usedIds);
  sections.push({
    id: mergeSectionId,
    name: "Between Songs Mix",
    type: "ai_meta",
    prompt: MERGE_SECTION_PROMPT,
  });

  return { sections, sectionOrder, mergeSectionId };
};

/** Compiles a show draft into the station payload the backend expects: a playlist reference plus its host. */
export const compileShow = (draft: ShowDraft): AIRadioStation => {
  const stationId = draft.basics.id?.trim() || slugify(draft.basics.name);

  return {
    id: stationId,
    name: draft.basics.name.trim(),
    source_playlist_id: draft.basics.sourcePlaylistId,
    source_playlist_provider: draft.basics.sourcePlaylistProvider || "library",
    default_player_id: draft.basics.defaultPlayerId || "",
    max_duration_minutes: draft.basics.maxDurationMinutes,
    shuffle_source_tracks: draft.basics.shuffleSourceTracks,
    host_id: draft.hostId,
  };
};

/** A host's persona/voice, edited in the Hosts UI and assignable to a queue's DJ. */
export interface HostDraft {
  id: string;
  name: string;
  instructions: string;
  // ttsEngine: "" = provider default
  ttsEngine: string;
  // language: "" = follow the server language
  language: string;
  // options: free-form key/value pairs passed straight through to the TTS engine
  options: Record<string, unknown>;
  segments: ShowSegment[];
  // Carried through unchanged; the server validates them on save
  presetId?: string;
  presetHash?: string;
}

export interface CompiledHost {
  host: AIRadioHost;
  sections: AIRadioSection[];
}

/**
 * Compiles a host draft into the AIRadioHost payload plus the AIRadioSection
 * content it references (see compileSegments). Sections are returned rather
 * than embedded. v3 hosts don't carry section content, so callers must
 * persist them (ai_radio/sections/save) before saving the host.
 */
export const compileHost = (draft: HostDraft): CompiledHost => {
  const hostId = draft.id.trim() || slugify(draft.name);
  const { sections, sectionOrder, mergeSectionId } = compileSegments(
    draft.segments,
    hostId,
  );

  return {
    host: {
      id: hostId,
      name: draft.name.trim(),
      instructions: draft.instructions,
      tts_engine: draft.ttsEngine,
      language: draft.language,
      options: draft.options,
      section_ids: sections.map((section) => section.id),
      section_order: sectionOrder,
      merge_section_id: mergeSectionId,
      ...(draft.presetId && draft.presetHash
        ? { preset_id: draft.presetId, preset_hash: draft.presetHash }
        : {}),
    },
    sections,
  };
};

export interface DecompiledShow {
  basics: ShowBasics;
  hostId: string;
}

/** Inverts section_order into segments via `toSegment`, mirroring compileSegments' chance/guard formulas where possible. */
const decompileSectionOrder = (
  sectionOrder: AIRadioSectionOrderRule[] | undefined,
  toSegment: (sectionId: string, plays: PlaysRule) => ShowSegment | null,
): { segments: ShowSegment[] } => {
  const decompileBetweenItem = (item: AIRadioFlowItem): ShowSegment[] => {
    if ("MUST" in item) {
      const segment = toSegment(item.MUST, { kind: "every_song" });
      return segment ? [segment] : [];
    }
    if ("ALTERNATIVE" in item) {
      const choices: AIRadioAlternativeChoice[] =
        item.ALTERNATIVE.choices || [];
      if (choices.length === 1) {
        const segment = toSegment(choices[0].section, { kind: "every_song" });
        return segment ? [segment] : [];
      }
      const total = choices.reduce((sum, c) => sum + (c.weight || 0), 0) || 1;
      return choices
        .map((choice) =>
          toSegment(choice.section, {
            kind: "occasionally",
            percent: Math.round((choice.weight / total) * 100),
          }),
        )
        .filter((s): s is ShowSegment => s !== null);
    }
    // OPTIONAL: invert compileSegments' exact chance/guard formulas where
    // possible, otherwise fall back to a plain "occasionally" percent.
    const { section: sectionId, chance = 0, guards } = item.OPTIONAL;
    const minGap = guards?.min_gap_songs || 0;
    const minGapMinutes = guards?.min_gap_minutes || 0;
    const maxPer60 = guards?.max_per_60min || 0;
    let plays: PlaysRule;
    if (minGapMinutes > 0 && Math.abs(chance - 1) < 1e-6) {
      plays = { kind: "every_n_min", n: minGapMinutes };
    } else if (maxPer60 > 0 && Math.abs(chance - 1) < 1e-6) {
      // Legacy shape: a host saved with max_per_60min instead of min_gap_minutes.
      plays = {
        kind: "every_n_min",
        n: Math.max(1, Math.round(60 / maxPer60)),
      };
    } else if (
      minGap > 1 &&
      Math.abs(chance - Math.min(1, 2 / minGap)) < 1e-6
    ) {
      plays = { kind: "every_n_songs", n: minGap };
    } else if (
      // Legacy min_gap_songs = n - 1 shape from the v2->v3 migration; minGap 1
      // excluded so old n=2 (min_gap 1/chance 1) still decompiles as "occasionally 100%".
      minGap >= 2 &&
      Math.abs(chance - Math.min(1, 2 / (minGap + 1))) < 1e-6
    ) {
      plays = { kind: "every_n_songs", n: minGap + 1 };
    } else {
      plays = { kind: "occasionally", percent: Math.round(chance * 100) };
    }
    const segment = toSegment(sectionId, plays);
    return segment ? [segment] : [];
  };

  const segments: ShowSegment[] = [];
  for (const rule of sectionOrder || []) {
    if (rule.when === "start_of_playlist" || rule.when === "end_of_playlist") {
      const kind: PlaysRule["kind"] =
        rule.when === "start_of_playlist" ? "start" : "end";
      for (const item of rule.flow) {
        if ("MUST" in item) {
          const segment = toSegment(item.MUST, { kind });
          if (segment) segments.push(segment);
        }
      }
      continue;
    }
    for (const item of rule.flow) {
      segments.push(...decompileBetweenItem(item));
    }
  }

  return { segments };
};

/** Inverse of compileShow, for opening an existing station in the Customize view. */
export const decompileStation = (station: AIRadioStation): DecompiledShow => {
  const basics: ShowBasics = {
    id: station.id,
    name: station.name,
    sourcePlaylistId: station.source_playlist_id,
    sourcePlaylistProvider: station.source_playlist_provider || "library",
    defaultPlayerId: station.default_player_id || "",
    maxDurationMinutes: station.max_duration_minutes || 0,
    shuffleSourceTracks: station.shuffle_source_tracks !== false,
  };

  return { basics, hostId: station.host_id };
};

/**
 * Best-effort inverse of compileHost, for opening an existing host in the
 * Hosts UI. `sections` is the section content library the host's
 * section_ids reference (e.g. loaded via ai_radio/sections/list).
 */
export const decompileHost = (
  host: AIRadioHost,
  sections: AIRadioSection[],
): HostDraft => {
  const sectionMap = new Map<string, AIRadioSection>();
  for (const section of sections) {
    sectionMap.set(section.id, section);
  }
  const mergeId = host.merge_section_id || "";

  const toSegment = (
    sectionId: string,
    plays: PlaysRule,
  ): ShowSegment | null => {
    const section = sectionMap.get(sectionId);
    if (!section || section.id === mergeId || section.type === "ai_meta") {
      return null;
    }
    return {
      id: section.id,
      name: section.name,
      prompt: section.prompt,
      webSearch: section.web_search || "disabled",
      allowPost: section.allow_post ?? false,
      maxChars: section.constraints?.max_chars || 0,
      plays,
    };
  };

  const { segments } = decompileSectionOrder(host.section_order, toSegment);

  return {
    id: host.id,
    name: host.name,
    instructions: host.instructions,
    ttsEngine: host.tts_engine,
    language: host.language,
    options: host.options,
    segments,
    presetId: host.preset_id,
    presetHash: host.preset_hash,
  };
};

const PLAYS_RULE_LABEL_KEYS: Record<PlaysRule["kind"], string> = {
  start: "providers.ai_radio.plays.start",
  end: "providers.ai_radio.plays.end",
  every_song: "providers.ai_radio.plays.every_song",
  every_n_songs: "providers.ai_radio.plays.every_n_songs",
  every_n_min: "providers.ai_radio.plays.every_n_min",
  occasionally: "providers.ai_radio.plays.occasionally",
};

/** Human-readable label for a plays rule, e.g. "Every ~4 songs". */
export const playsRuleLabel = (rule: PlaysRule): string => {
  const key = PLAYS_RULE_LABEL_KEYS[rule.kind];
  if (rule.kind === "every_n_songs" || rule.kind === "every_n_min") {
    return $t(key, [rule.n]);
  }
  if (rule.kind === "occasionally") {
    return $t(key, [rule.percent]);
  }
  return $t(key);
};

/**
 * The player a show starts on: its default playback device while that device is
 * known and available, otherwise the player the user has selected.
 *
 * @param findPlayer - Returns the player that goes by an id, also by one it had
 * before a merge, such as resolvePlayer.
 */
export const resolveShowPlayerId = (
  station: Pick<AIRadioStation, "default_player_id">,
  activePlayerId: string | undefined,
  findPlayer: (
    playerId: string,
  ) => Pick<Player, "player_id" | "available"> | undefined,
): string => {
  const preferred = station.default_player_id
    ? findPlayer(station.default_player_id)
    : undefined;
  if (preferred?.available) return preferred.player_id;
  return activePlayerId || "";
};

export const getQueryValue = (value: unknown) => {
  if (typeof value !== "string") return "";
  return value.trim();
};

/**
 * Appends " 2", " 3", ... until `name` doesn't collide with `existingNames`.
 * Compares on the slug `compileHost` derives the id from, so "A b" and "A-b" collide.
 */
export const uniqueHostName = (
  name: string,
  existingNames: string[],
): string => {
  const used = new Set(existingNames.map(slugify));
  if (!used.has(slugify(name))) return name;
  let suffix = 2;
  let candidate = `${name} ${suffix}`;
  while (used.has(slugify(candidate))) {
    suffix += 1;
    candidate = `${name} ${suffix}`;
  }
  return candidate;
};

// Plain integers/decimals only, so "007" and "1.2.3" stay strings.
const NUMERIC_OPTION_VALUE = /^-?(0|[1-9]\d*)(\.\d+)?$/;

/**
 * Coerces a raw TTS option input into the JSON value the engine expects:
 * "true"/"false" become booleans, a plain integer or decimal becomes a
 * number, everything else (including "" and version-like strings) stays a string.
 */
export const coerceOptionValue = (raw: string): unknown => {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw !== "" && NUMERIC_OPTION_VALUE.test(raw)) return Number(raw);
  return raw;
};

/** Inverse of coerceOptionValue, for showing a stored option value back in its text input. */
export const optionValueToText = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

/**
 * Builds a host's options Record from editable key/value rows: keys are
 * trimmed, rows with an empty (or whitespace-only) key are dropped, and a
 * duplicate key takes its last row's value.
 */
export const rowsToOptions = (
  rows: { key: string; value: string }[],
): Record<string, unknown> => {
  const options: Record<string, unknown> = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (!key) continue;
    options[key] = coerceOptionValue(row.value);
  }
  return options;
};
