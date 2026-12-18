<template>
  <div class="lyrics-container">
    <div v-if="loading || externalLoading" class="lyrics-loading">
      <Spinner class="size-6" />
      <div>{{ $t("lyrics_loading") }}</div>
    </div>
    <div v-else-if="!displayLines.length" class="lyrics-empty">
      {{ $t("no_lyrics_available") }}
    </div>
    <!-- Synced lyrics: always mounted when timestamps exist so DOM is ready for transition -->
    <div
      v-else-if="hasTimestamps"
      ref="syncedContainerRef"
      class="synced-container"
    >
      <Transition name="intro-fade">
        <div v-if="beforeFirstLyric" class="lyrics-intro">
          <div class="song-title" :style="{ color: textColor }">
            {{ props.mediaItem?.name }}
          </div>
          <div class="artist-name">{{ artistName }}</div>
          <div class="lyrics-coming-soon">
            {{ $t("lyrics_will_appear_soon") }}
          </div>
        </div>
      </Transition>
      <div
        :class="['synced-content', { 'read-as-prose': isTranscript }]"
        :style="{
          transform: `translateY(${contentTranslateY}px)`,
          transition: contentTransitionEnabled ? undefined : 'none',
        }"
      >
        <div
          v-for="(line, index) in displayLines"
          :key="index"
          :ref="(el) => setLineRef(el as HTMLElement | null, index)"
          :class="[
            'lyrics-line',
            {
              active: activeLyricIndex === index,
              'lyrics-line--far':
                activeLyricIndex >= 0 &&
                (index === activeLyricIndex + 2 ||
                  index === activeLyricIndex - 1),
              'lyrics-line--hidden':
                activeLyricIndex >= 0
                  ? index < activeLyricIndex - 1 || index > activeLyricIndex + 2
                  : index > 2,
            },
          ]"
        >
          <!-- Lyric text -->
          <template v-if="!line.isBreak">
            <template v-if="line.words?.length">
              <template
                v-for="(word, wordIndex) in line.words"
                :key="wordIndex"
              >
                <span
                  class="lyric-word"
                  :class="{
                    'lyric-word--active':
                      activeWord?.lineIndex === index &&
                      activeWord?.wordIndex === wordIndex,
                  }"
                  >{{ word.text }}</span
                >
                <wbr v-if="wordIndex < line.words.length - 1" />
              </template>
            </template>
            <template v-else>{{ line.text }}</template>
          </template>
          <!-- Musical break notes -->
          <template v-else>
            <span
              v-for="n in NOTE_COUNT"
              :key="n"
              class="break-note"
              :class="{
                'break-note--filled':
                  activeLyricIndex === index && n <= filledNoteCount,
                'break-note--filling':
                  activeLyricIndex === index && n === filledNoteCount + 1,
              }"
              :style="
                activeLyricIndex === index && n === filledNoteCount + 1
                  ? {
                      backgroundImage: `linear-gradient(to right, ${textColor} ${currentNoteFillPercent}%, ${unsungNoteColor} ${currentNoteFillPercent}%)`,
                      backgroundClip: 'text',
                      '-webkit-background-clip': 'text',
                      '-webkit-text-fill-color': 'transparent',
                    }
                  : undefined
              "
              >&#9835;</span
            >
          </template>
        </div>
      </div>
    </div>
    <!-- Non-synced lyrics: simple scrollable list (hidden in karaoke mode) -->
    <ScrollArea
      v-else-if="!props.anticipation"
      class="h-full w-full static-lyrics"
    >
      <div :class="['lyrics-content', { 'read-as-prose': isTranscript }]">
        <div
          v-for="(line, index) in displayLines"
          :key="index"
          class="lyrics-line active"
        >
          {{ line.text }}
        </div>
      </div>
    </ScrollArea>
  </div>
</template>

<script setup lang="ts">
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { parseLrcLine } from "@/helpers/lrcParser";
import {
  findWordDocument,
  hasWordLineTimings,
  hasWordTimings,
} from "@/helpers/wordLyrics";
import {
  MediaItemLyrics,
  MediaItemLyricsWord,
  MediaType,
  PlayableMediaItemType,
  StreamDetails,
  Track,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import Color from "color";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

interface DisplayLine {
  time: number;
  text: string;
  isBreak: boolean;
  breakEnd?: number;
  end?: number | null;
  words?: MediaItemLyricsWord[] | null;
}

interface Props {
  mediaItem?: PlayableMediaItemType | null;
  position?: number;
  streamDetails?: StreamDetails | null;
  textColor?: string;
  lyrics?: string | null;
  lrcLyrics?: string | null;
  wordLyrics?: MediaItemLyrics[] | null;
  accurateTime?: boolean;
  anticipation?: number;
  externalLoading?: boolean;
  highlightAhead?: boolean;
  offset?: number;
  syncDisabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  mediaItem: undefined,
  position: undefined,
  streamDetails: undefined,
  textColor: "#FFFFFF",
  lyrics: undefined,
  lrcLyrics: undefined,
  wordLyrics: undefined,
  accurateTime: false,
  anticipation: 0,
  externalLoading: false,
  highlightAhead: true,
  offset: 0,
  syncDisabled: false,
});

// A podcast transcript is prose to read rather than lyrics to sing along to, so
// it is left aligned and spaced for full sentences.
const isTranscript = computed(
  () =>
    !!props.mediaItem &&
    "media_type" in props.mediaItem &&
    props.mediaItem.media_type === MediaType.PODCAST_EPISODE,
);

// Older Cast and Android TV runtimes have no color-mix(), and an unsupported
// stop invalidates the whole gradient, which would blank the note entirely.
// Keywords and var() references can only be resolved by the browser, so those
// keep the color-mix() form.
const unsungNoteColor = computed(() => {
  try {
    return Color(props.textColor).alpha(0.35).string();
  } catch {
    return `color-mix(in srgb, ${props.textColor} 35%, transparent)`;
  }
});

// Core state
const displayLines = ref<DisplayLine[]>([]);
const loading = ref(false);
const activeLyricIndex = ref(-1);
const syncedContainerRef = ref<HTMLElement | null>(null);
const lineRefs = new Map<number, HTMLElement>();

// Transform-based positioning
const contentTranslateY = ref(0);
const contentTransitionEnabled = ref(false);

const effectivePosition = computed(() =>
  props.position === undefined ? undefined : props.position + props.offset,
);

const wordDocument = computed(() => findWordDocument(props.wordLyrics));

// Word highlighting needs the player's precise clock and at least one word
// timing. Word-only documents still fall back to line-synced rows below.
const wordMode = computed(
  () => props.accurateTime && hasWordTimings(props.wordLyrics),
);

const setLineRef = (el: HTMLElement | null, index: number) => {
  if (el) {
    lineRefs.set(index, el);
  } else {
    lineRefs.delete(index);
  }
};

const beforeFirstLyric = computed(() => {
  // The intro card announces a song about to start, which a transcript is not.
  if (isTranscript.value) return false;
  if (!hasTimestamps.value || !displayLines.value.length) {
    return false;
  }
  const firstTime = displayLines.value[0].time;
  if (firstTime < 2) return false;
  const currentPosition = effectivePosition.value || 0;
  return currentPosition < firstTime - props.anticipation;
});

const artistName = computed(() => {
  if (!props.mediaItem) return "";
  if (
    "media_type" in props.mediaItem &&
    props.mediaItem.media_type === "track"
  ) {
    const track = props.mediaItem as Track;
    if (track.artists.length) {
      return track.artists.map((a) => a.name).join(", ");
    }
  }
  if (
    "media_type" in props.mediaItem &&
    props.mediaItem.media_type === "artist"
  ) {
    return props.mediaItem.name;
  }
  return "";
});

const getPlainLyrics = () => {
  return props.lyrics ?? props.mediaItem?.metadata?.lyrics ?? null;
};

const getSyncedLyrics = () => {
  return props.lrcLyrics ?? props.mediaItem?.metadata?.lrc_lyrics ?? null;
};

const hasTimestamps = computed(() => {
  if (wordMode.value) {
    return true;
  }
  if (displayLines.value.some((line) => line.time > 0)) {
    return true;
  }
  const syncedLyrics = getSyncedLyrics();
  const plainLyrics = getPlainLyrics();
  if (syncedLyrics && syncedLyrics.includes("[")) {
    return true;
  }
  if (plainLyrics && /\[\d+:\d+[.:]?\d*\]/.test(plainLyrics)) {
    return true;
  }
  return false;
});

// Constants
const INTRO_BREAK_LEAD = 5; // seconds before first lyric to insert intro break
const MIN_BREAK_DURATION = 5; // minimum gap (seconds) to show a musical break
const NOTE_COUNT = 7;

// Build the unified display array: lyric lines + break entries interleaved.
// Break entries are first-class items with their own timestamps. The DOM
// layout is completely stable — nothing is inserted or removed at runtime.
const buildWordLyricsLines = (
  document: MediaItemLyrics,
  includeWords: boolean,
): DisplayLine[] => {
  const sourceLines: DisplayLine[] = [];
  for (const line of document.lines) {
    const time = line.start ?? line.words?.[0]?.start;
    if (time == null) continue;
    const text =
      line.text || (line.words ?? []).map((word) => word.text).join("");
    if (!text.trim() && !line.words?.length) continue;
    sourceLines.push({
      time,
      end: line.end ?? null,
      text,
      words: includeWords && line.words?.length ? line.words : null,
      isBreak: false,
    });
  }
  sourceLines.sort((left, right) => left.time - right.time);
  if (!sourceLines.length) return [];

  const lines: DisplayLine[] = [];
  const first = sourceLines[0];
  // Same countdown break as the LRC path when the first line starts late.
  if (!isTranscript.value && first.time >= INTRO_BREAK_LEAD) {
    lines.push({
      time: first.time - INTRO_BREAK_LEAD,
      text: "",
      isBreak: true,
      breakEnd: first.time,
    });
  }
  sourceLines.forEach((line, index) => {
    lines.push(line);
    const next = sourceLines[index + 1];
    if (!next || line.isBreak) return;
    // Only a line that gives its own timing can reveal an instrumental gap.
    // Only a real end time can reveal an instrumental gap. A missing end
    // must not become the word or line start, or the last word gets cut off.
    const lastWord = line.words?.[line.words.length - 1];
    const end = line.end ?? lastWord?.end ?? null;
    if (end == null) return;
    if (next.time - end >= MIN_BREAK_DURATION) {
      lines.push({
        time: end,
        text: "",
        isBreak: true,
        breakEnd: next.time,
      });
    }
  });
  return lines;
};

const fetchLyrics = () => {
  loading.value = true;
  try {
    const syncedLyrics = getSyncedLyrics() || "";
    const plainLyrics = getPlainLyrics() || "";
    const wordDoc = wordDocument.value;

    if (wordDoc) {
      if (wordMode.value) {
        displayLines.value = buildWordLyricsLines(wordDoc, true);
        return;
      }
      const plainHasLrcTimestamps = /\[\d+:\d+[.:]?\d*\]/.test(plainLyrics);
      // Timed word-document lines beat untimed plain text; synced LRC still wins.
      if (
        !syncedLyrics &&
        !plainHasLrcTimestamps &&
        (hasWordLineTimings(props.wordLyrics) || !plainLyrics)
      ) {
        displayLines.value = buildWordLyricsLines(wordDoc, false);
        return;
      }
    }

    let lyricsToProcess = "";
    let isLrcFormat = false;

    if (syncedLyrics) {
      lyricsToProcess = syncedLyrics;
      isLrcFormat = true;
    } else if (plainLyrics && /\[\d+:\d+[.:]?\d*\]/.test(plainLyrics)) {
      lyricsToProcess = plainLyrics;
      isLrcFormat = true;
    } else if (plainLyrics) {
      lyricsToProcess = plainLyrics;
      isLrcFormat = false;
    }

    if (isLrcFormat) {
      const allParsed = lyricsToProcess
        .split("\n")
        .filter((line) => line.trim())
        .map((line) => parseLrcLine(line))
        .sort((a, b) => a.time - b.time);

      // Collect break markers (empty timestamped lines)
      const breakMarkers = new Set<number>();
      for (const line of allParsed) {
        if (!line.text.trim() && line.time > 0) {
          breakMarkers.add(line.time);
        }
      }

      // Keep only content lines
      const contentLines = allParsed.filter((line) => line.text.trim());

      // Build the unified display array with breaks interleaved
      const lines: DisplayLine[] = [];

      // Intro break: if the first lyric starts late enough, add a
      // countdown break so the singer knows lyrics are coming. A transcript is
      // read rather than sung, so it gets no musical notes.
      if (contentLines.length > 0 && !isTranscript.value) {
        const firstTime = contentLines[0].time;
        if (firstTime >= INTRO_BREAK_LEAD) {
          lines.push({
            time: firstTime - INTRO_BREAK_LEAD,
            text: "",
            isBreak: true,
            breakEnd: firstTime,
          });
        }
      }

      for (let i = 0; i < contentLines.length; i++) {
        // Add the lyric line
        lines.push({
          time: contentLines[i].time,
          text: contentLines[i].text,
          isBreak: false,
        });

        // Check for a break marker between this line and the next.
        // Use the marker's actual LRC timestamp as the break start so
        // the duration and activation align with the authored timing.
        if (i < contentLines.length - 1) {
          const gapStart = contentLines[i].time;
          const gapEnd = contentLines[i + 1].time;
          let markerTime: number | null = null;
          for (const t of breakMarkers) {
            if (t > gapStart && t < gapEnd) {
              markerTime = t;
              break;
            }
          }
          if (
            markerTime !== null &&
            gapEnd - markerTime >= MIN_BREAK_DURATION
          ) {
            lines.push({
              time: markerTime,
              text: "",
              isBreak: true,
              breakEnd: gapEnd,
            });
          }
        }
      }

      displayLines.value = lines;
    } else if (lyricsToProcess) {
      displayLines.value = lyricsToProcess
        .split("\n")
        .filter((line) => line.trim())
        .map((line) => ({
          time: 0,
          text: line.trim(),
          isBreak: false,
        }))
        .filter((line) => line.text);
    } else {
      displayLines.value = [];
    }
  } catch (error) {
    console.error(`[LyricsViewer] Error processing lyrics: ${error}`);
    displayLines.value = [];
  } finally {
    loading.value = false;
  }
};

// Note fill progress: derived from the active line's break timing.
// When the active line is a break, fill notes proportionally across the
// break duration. Otherwise return fully filled (irrelevant — not rendered).
const noteProgressState = computed(() => {
  const idx = activeLyricIndex.value;
  if (idx < 0) return { filled: NOTE_COUNT, percent: 100 };
  const line = displayLines.value[idx];
  if (!line?.isBreak || !line.breakEnd) {
    return { filled: NOTE_COUNT, percent: 100 };
  }
  const pos = effectivePosition.value || 0;
  const duration = line.breakEnd - highlightLeadTime.value - line.time;
  if (duration <= 0) return { filled: NOTE_COUNT, percent: 100 };
  const elapsed = Math.max(0, pos - line.time);
  const noteProgress = (elapsed / duration) * NOTE_COUNT;
  return {
    filled: Math.min(NOTE_COUNT, Math.floor(noteProgress)),
    percent: Math.round((noteProgress - Math.floor(noteProgress)) * 100),
  };
});
const filledNoteCount = computed(() => noteProgressState.value.filled);
const currentNoteFillPercent = computed(() => noteProgressState.value.percent);

const LINE_TRANSITION_DURATION = 0.5;
const transitionDuration = computed(() => `${LINE_TRANSITION_DURATION}s`);

// When highlightAhead is true, the transition finishes at the LRC timestamp.
// When false, the transition starts at the LRC timestamp.
const highlightLeadTime = computed(() =>
  props.highlightAhead ? LINE_TRANSITION_DURATION : 0,
);

const isWordActiveAt = (
  line: DisplayLine,
  lineIndex: number,
  wordIndex: number,
  position: number,
): boolean => {
  const word = line.words?.[wordIndex];
  if (!word || word.start == null || position < word.start) return false;
  // A word without an end lasts until the next word, the line end, or the
  // next line when the source does not provide one.
  const end =
    word.end ??
    line.words?.[wordIndex + 1]?.start ??
    line.end ??
    displayLines.value[lineIndex + 1]?.time ??
    Number.POSITIVE_INFINITY;
  return position < end;
};

const findActiveLineIndex = (positionMs: number): number => {
  let index = -1;
  for (let i = 0; i < displayLines.value.length; i++) {
    const lineTimeMs = Math.round(displayLines.value[i].time * 1000);
    if (lineTimeMs <= positionMs) {
      index = i;
    } else {
      break;
    }
  }
  return index;
};

const activeWord = computed<{
  lineIndex: number;
  wordIndex: number;
} | null>(() => {
  const position = effectivePosition.value;
  if (position === undefined || !wordMode.value) return null;
  const lineIndex = findActiveLineIndex(Math.round(position * 1000));
  const line = displayLines.value[lineIndex];
  if (!line?.words?.length) return null;
  for (let wordIndex = 0; wordIndex < line.words.length; wordIndex++) {
    if (isWordActiveAt(line, lineIndex, wordIndex, position)) {
      return { lineIndex, wordIndex };
    }
  }
  return null;
});

const computeTranslateY = (index: number) => {
  const el = lineRefs.get(index);
  const container = syncedContainerRef.value;
  if (!el || !container) return;

  const containerHeight = container.clientHeight;
  const anchorY = containerHeight * (props.anticipation > 0 ? 0.5 : 0.35);
  const lineTop = el.offsetTop;
  const lineHeight = el.offsetHeight;

  contentTranslateY.value = anchorY - lineTop - lineHeight / 2;
};

// Watch for lyrics data changes
watch(
  [
    () => props.mediaItem?.item_id,
    () => props.lyrics,
    () => props.lrcLyrics,
    () => props.wordLyrics,
    () => props.accurateTime,
  ],
  () => {
    activeLyricIndex.value = -1;
    contentTranslateY.value = 99999;
    contentTransitionEnabled.value = false;
    lineRefs.clear();
    fetchLyrics();
    nextTick(() => {
      const firstEl = lineRefs.get(0);
      const container = syncedContainerRef.value;
      if (firstEl && container) {
        contentTranslateY.value =
          container.clientHeight - firstEl.offsetTop + 40;
      }
    });
  },
  { immediate: true },
);

// In word mode the row and its words switch at the line's own timestamp;
// the CSS transition lead is only for line-synced rows.
const highlightPosition = computed(() => {
  const position = effectivePosition.value;
  if (position === undefined) return undefined;
  return position + (wordMode.value ? 0 : highlightLeadTime.value);
});

// Main sync: just find the active index and reposition.
watch(highlightPosition, (newPosition: number | undefined) => {
  if (
    newPosition === undefined ||
    !displayLines.value.length ||
    !hasTimestamps.value ||
    props.syncDisabled
  ) {
    return;
  }

  const highlightPositionMs = Math.round(newPosition * 1000);
  const newActiveIndex = findActiveLineIndex(highlightPositionMs);

  if (newActiveIndex !== activeLyricIndex.value) {
    if (newActiveIndex >= 0) {
      contentTransitionEnabled.value = true;
      activeLyricIndex.value = newActiveIndex;
      nextTick(() => computeTranslateY(newActiveIndex));
    } else {
      // Rewound before the first lyric — scroll content back out of view
      activeLyricIndex.value = -1;
      contentTransitionEnabled.value = true;
      const firstEl = lineRefs.get(0);
      const container = syncedContainerRef.value;
      if (firstEl && container) {
        contentTranslateY.value =
          container.clientHeight - firstEl.offsetTop + 40;
      }
    }
  }
});

// When the intro screen dismisses, slide content to the first line.
watch(beforeFirstLyric, (isBefore) => {
  if (!isBefore && displayLines.value.length) {
    contentTransitionEnabled.value = true;
    nextTick(() => computeTranslateY(0));
  }
});

onBeforeUnmount(() => {
  lineRefs.clear();
});
</script>

<style scoped>
.lyrics-container {
  height: 100%;
  width: 100%;
  display: flex;
  flex-direction: column;
}

.lyrics-loading,
.lyrics-empty {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  opacity: 0.7;
  gap: 20px;
}

.lyrics-intro {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.song-title {
  font-size: clamp(1.8rem, 3.5vw, 3.5rem);
  font-weight: bold;
  margin-bottom: 10px;
}

.artist-name {
  font-size: clamp(1.4rem, 2.5vw, 2.5rem);
  margin-bottom: 40px;
  opacity: 0.8;
}

.lyrics-coming-soon {
  font-size: clamp(1rem, 1.8vw, 1.8rem);
  opacity: 0.6;
  font-style: italic;
}

/* Synced lyrics: fixed anchor with transform-based positioning */
.synced-container {
  height: 100%;
  width: 100%;
  overflow: hidden;
  position: relative;
}

.synced-content {
  text-align: center;
  will-change: transform;
  transition: transform v-bind(transitionDuration) ease;
}

/* Non-synced static lyrics */
.static-lyrics {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}

.lyrics-content {
  text-align: center;
  padding: 10px 0;
}

.lyrics-line {
  padding: 10px 4px;
  font-size: clamp(2rem, 4vw, 4rem);
  font-weight: bold;
  opacity: 0.35;
  margin: 8px 0;
  will-change: opacity;
  transition: opacity v-bind(transitionDuration) ease;
}

.lyrics-line.lyrics-line--far {
  opacity: 0.15;
}

.lyrics-line.lyrics-line--hidden {
  opacity: 0;
}

.lyrics-line.active {
  opacity: 1;
  color: v-bind(textColor);
}

.lyric-word {
  opacity: 0.45;
  transition: opacity 0.15s linear;
}

.lyric-word--active {
  opacity: 1;
}

/* Transcript text: prose alignment and spacing instead of sing-along styling */
.read-as-prose {
  text-align: left;
  padding-left: 4%;
  padding-right: 4%;
}

.read-as-prose .lyrics-line {
  font-weight: 500;
  line-height: 1.5;
  padding: 4px;
  margin: 2px 0;
}

.break-note {
  display: inline-block;
  font-size: clamp(2rem, 4vw, 4rem);
  margin: 0 0.15em;
  color: v-bind(textColor);
  opacity: 0.35;
  background-image: none;
  -webkit-text-fill-color: initial;
}

.break-note--filled,
.break-note--filling {
  opacity: 1;
}

.intro-fade-leave-active {
  transition: opacity v-bind(transitionDuration) ease;
}
.intro-fade-leave-to {
  opacity: 0;
}
</style>
