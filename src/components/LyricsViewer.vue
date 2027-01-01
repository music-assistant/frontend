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
      :class="{ 'synced-container--blur': blurEnabled }"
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
            <template v-if="line.words?.length && karaokeEnabled">
              <template
                v-for="(word, wordIndex) in line.words"
                :key="wordIndex"
              >
                <span
                  class="lyric-word"
                  :style="wordMotionStyle(index, wordIndex)"
                >
                  <span class="lyric-word-base" :style="wordBaseStyle(index)">
                    <template v-if="wordLetters(index, wordIndex).length">
                      <span
                        v-for="(letter, letterIndex) in wordLetters(
                          index,
                          wordIndex,
                        )"
                        :key="letterIndex"
                        class="lyric-letter"
                        :style="
                          letterMotionStyle(index, wordIndex, letterIndex)
                        "
                        >{{ letter }}</span
                      >
                    </template>
                    <template v-else>{{ word.text }}</template>
                  </span>
                  <span
                    v-if="activeLyricIndex === index"
                    class="lyric-word-highlight"
                    aria-hidden="true"
                    :style="[
                      wordGlowStyle(index, wordIndex),
                      wordLetters(index, wordIndex).length
                        ? null
                        : wordHighlightStyle(index, wordIndex),
                    ]"
                  >
                    <template v-if="wordLetters(index, wordIndex).length">
                      <span
                        v-for="(letter, letterIndex) in wordLetters(
                          index,
                          wordIndex,
                        )"
                        :key="letterIndex"
                        class="lyric-letter"
                        :style="[
                          letterMotionStyle(index, wordIndex, letterIndex),
                          letterHighlightStyle(index, wordIndex, letterIndex),
                        ]"
                        >{{ letter }}</span
                      >
                    </template>
                    <template v-else>{{ word.text }}</template>
                  </span>
                </span>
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
  buildKaraokeLines,
  wordMotions,
  wordRevealStyle,
  wordReveals,
  WORD_GLOW_BLUR,
  WORD_RISE,
  type KaraokeLine,
  type WordMotion,
  type WordReveal,
} from "@/helpers/lyricsKaraoke";
import {
  buildWordLyricsLines,
  findActiveLineIndex,
  findWordDocument,
  hasWordLineTimings,
  hasWordTimings,
  INTRO_BREAK_LEAD,
  MIN_BREAK_DURATION,
  type LyricsDisplayLine as DisplayLine,
} from "@/helpers/wordLyrics";
import {
  MediaItemLyrics,
  MediaType,
  PlayableMediaItemType,
  StreamDetails,
  Track,
} from "@/plugins/api/interfaces";
import { useLyricsElapsedTime } from "@/composables/lyrics/useLyricsElapsedTime";
import { useUserPreferences } from "@/composables/userPreferences";
import { $t } from "@/plugins/i18n";
import { useMediaQuery } from "@vueuse/core";
import Color from "color";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

interface Props {
  mediaItem?: PlayableMediaItemType | null;
  position?: number;
  streamDetails?: StreamDetails | null;
  textColor?: string;
  lyrics?: string | null;
  lrcLyrics?: string | null;
  wordLyrics?: MediaItemLyrics[] | null;
  accurateTime?: boolean;
  active?: boolean;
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
  active: true,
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
const withAlpha = (alpha: number) => {
  try {
    return Color(props.textColor).alpha(alpha).string();
  } catch {
    return `color-mix(in srgb, ${props.textColor} ${Math.round(alpha * 100)}%, transparent)`;
  }
};

const unsungNoteColor = computed(() => withAlpha(0.35));

// Core state
const displayLines = ref<DisplayLine[]>([]);
const loading = ref(false);
const activeLyricIndex = ref(-1);
const syncedContainerRef = ref<HTMLElement | null>(null);
const lineRefs = new Map<number, HTMLElement>();

// Transform-based positioning
const contentTranslateY = ref(0);
const contentTransitionEnabled = ref(false);

const wordDocument = computed(() => findWordDocument(props.wordLyrics));

// Word highlighting needs the player's precise clock and at least one word
// timing. Word-only documents still fall back to line-synced rows below.
const wordMode = computed(
  () => props.accurateTime && hasWordTimings(props.wordLyrics),
);

const { getPreference } = useUserPreferences();
const karaokeEnabled = getPreference<boolean>("lyrics_karaoke", true);
const blurEnabled = getPreference<boolean>("lyrics_blur", true);

const unsungWordColor = computed(() => withAlpha(0.45));
const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

// Keep the clock inside the viewer so its 60 fps updates do not re-render a
// parent or pass a changing prop through the component tree.
const runClock = computed(() => props.active && props.position === undefined);
const { elapsedTime: clockPosition } = useLyricsElapsedTime(runClock, wordMode);
const sourcePosition = computed(() => props.position ?? clockPosition.value);
const effectivePosition = computed(() => {
  const base = sourcePosition.value;
  return base === undefined ? undefined : base + props.offset;
});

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

const NOTE_COUNT = 7;

const fetchLyrics = () => {
  loading.value = true;
  try {
    const syncedLyrics = getSyncedLyrics() || "";
    const plainLyrics = getPlainLyrics() || "";
    const wordDoc = wordDocument.value;

    if (wordDoc) {
      if (wordMode.value) {
        displayLines.value = buildWordLyricsLines(
          wordDoc,
          true,
          isTranscript.value,
        );
        return;
      }
      const plainHasLrcTimestamps = /\[\d+:\d+[.:]?\d*\]/.test(plainLyrics);
      // Timed word-document lines beat untimed plain text; synced LRC still wins.
      if (
        !syncedLyrics &&
        !plainHasLrcTimestamps &&
        (hasWordLineTimings(props.wordLyrics) || !plainLyrics)
      ) {
        displayLines.value = buildWordLyricsLines(
          wordDoc,
          false,
          isTranscript.value,
        );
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
  const duration = line.breakEnd - highlightLead.value - line.time;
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

// Word mode switches lines at their own timestamp; the transition lead only
// applies to line-synced rows.
const highlightLead = computed(() =>
  wordMode.value ? 0 : highlightLeadTime.value,
);

const karaokeLines = computed(() =>
  wordMode.value
    ? buildKaraokeLines(displayLines.value)
    : new Map<number, KaraokeLine>(),
);

const activeKaraokeReveals = computed<WordReveal[] | null>(() => {
  if (!karaokeEnabled.value) return null;
  const position = effectivePosition.value;
  const line = karaokeLines.value.get(activeLyricIndex.value);
  if (position === undefined || !line) return null;
  return wordReveals(line.words, line.keys, position);
});

const activeWordMotions = computed<WordMotion[] | null>(() => {
  if (!karaokeEnabled.value) return null;
  const position = effectivePosition.value;
  const line = karaokeLines.value.get(activeLyricIndex.value);
  if (position === undefined || !line) return null;
  return wordMotions(line.words, line.spans, position, !reducedMotion.value);
});

const wordBaseStyle = (lineIndex: number) =>
  activeLyricIndex.value === lineIndex
    ? { color: unsungWordColor.value }
    : undefined;

const activeWordMotion = (lineIndex: number, wordIndex: number) =>
  activeLyricIndex.value === lineIndex
    ? activeWordMotions.value?.[wordIndex]
    : undefined;

const wordLetters = (lineIndex: number, wordIndex: number) =>
  activeWordMotion(lineIndex, wordIndex)?.letters ?? [];

const wordMotionStyle = (lineIndex: number, wordIndex: number) => {
  const motion = activeWordMotion(lineIndex, wordIndex);
  if (!motion) return undefined;
  const transforms: string[] = [];
  if (motion.rise > 0.001) {
    transforms.push(`translateY(${(-WORD_RISE * motion.rise).toFixed(4)}em)`);
  }
  if (motion.swell > 0.0005) {
    transforms.push(`scale(${(1 + motion.swell).toFixed(4)})`);
  }
  if (!transforms.length) return undefined;
  return { transform: transforms.join(" "), transformOrigin: "50% 100%" };
};

const letterMotionStyle = (
  lineIndex: number,
  wordIndex: number,
  letterIndex: number,
) => {
  const swell =
    activeWordMotion(lineIndex, wordIndex)?.swells?.[letterIndex] ?? 0;
  if (swell <= 0.0005) return undefined;
  return {
    transform: `scale(${(1 + swell).toFixed(4)})`,
    transformOrigin: "50% 100%",
  };
};

const wordGlowStyle = (lineIndex: number, wordIndex: number) => {
  const glow = activeWordMotion(lineIndex, wordIndex)?.glow ?? 0;
  if (glow <= 0.002) return undefined;
  return { textShadow: `0 0 ${WORD_GLOW_BLUR}em ${withAlpha(glow)}` };
};

const wordHighlightStyle = (lineIndex: number, wordIndex: number) => {
  if (activeLyricIndex.value !== lineIndex) return undefined;
  const reveal = activeKaraokeReveals.value?.[wordIndex] ?? null;
  return wordRevealStyle(reveal, props.textColor);
};

const letterHighlightStyle = (
  lineIndex: number,
  wordIndex: number,
  letterIndex: number,
) => {
  if (activeLyricIndex.value !== lineIndex) return undefined;
  const reveal = activeKaraokeReveals.value?.[wordIndex] ?? null;
  const count = wordLetters(lineIndex, wordIndex).length;
  if (!reveal || !count) return undefined;
  if (reveal === "solid") {
    return { color: props.textColor, WebkitTextFillColor: props.textColor };
  }
  const from = ((reveal.from / 100) * count - letterIndex) * 100;
  const to = ((reveal.to / 100) * count - letterIndex) * 100;
  if (to <= 0) return undefined;
  if (from >= 100) {
    return { color: props.textColor, WebkitTextFillColor: props.textColor };
  }
  return wordRevealStyle({ from, to }, props.textColor);
};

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

const sameWords = (left: DisplayLine["words"], right: DisplayLine["words"]) => {
  if ((left?.length ?? 0) !== (right?.length ?? 0)) return false;
  return (left ?? []).every((word, index) => {
    const other = right?.[index];
    return (
      !!other &&
      word.text === other.text &&
      word.start === other.start &&
      word.end === other.end
    );
  });
};

const sameDisplayLines = (left: DisplayLine[], right: DisplayLine[]) =>
  left.length === right.length &&
  left.every((line, index) => {
    const other = right[index];
    return (
      !!other &&
      line.time === other.time &&
      line.text === other.text &&
      line.isBreak === other.isBreak &&
      line.breakEnd === other.breakEnd &&
      line.end === other.end &&
      sameWords(line.words, other.words)
    );
  });

// At an item change the clock still reads the previous item's position, and it
// keeps doing so until its next tick, which waits for playback to run.
let itemId = props.mediaItem?.item_id;
const previousItemPosition = ref<number>();

const highlightPosition = computed(() => {
  const position = effectivePosition.value;
  if (
    position === undefined ||
    sourcePosition.value === previousItemPosition.value
  ) {
    return undefined;
  }
  return position + highlightLead.value;
});

const restoreActiveLine = () => {
  const position = highlightPosition.value;
  const active =
    position !== undefined &&
    !props.syncDisabled &&
    hasTimestamps.value &&
    displayLines.value.length
      ? findActiveLineIndex(displayLines.value, Math.round(position * 1000))
      : -1;
  activeLyricIndex.value = active;
  contentTransitionEnabled.value = false;
  nextTick(() => {
    if (active >= 0) {
      computeTranslateY(active);
      return;
    }
    const firstEl = lineRefs.get(0);
    const container = syncedContainerRef.value;
    if (firstEl && container) {
      contentTranslateY.value = container.clientHeight - firstEl.offsetTop + 40;
    }
  });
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
    if (props.mediaItem?.item_id !== itemId) {
      itemId = props.mediaItem?.item_id;
      previousItemPosition.value = sourcePosition.value;
    }
    const previousLines = displayLines.value;
    fetchLyrics();
    if (sameDisplayLines(previousLines, displayLines.value)) {
      displayLines.value = previousLines;
      return;
    }
    activeLyricIndex.value = -1;
    contentTranslateY.value = 99999;
    contentTransitionEnabled.value = false;
    lineRefs.clear();
    restoreActiveLine();
  },
  { immediate: true },
);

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
  const newActiveIndex = findActiveLineIndex(
    displayLines.value,
    highlightPositionMs,
  );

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
  will-change: opacity, filter;
  transition:
    opacity v-bind(transitionDuration) ease,
    filter v-bind(transitionDuration) ease;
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

.synced-container--blur .lyrics-line {
  filter: blur(1.6px);
}

.synced-container--blur .lyrics-line.lyrics-line--far {
  filter: blur(4px);
}

.synced-container--blur .lyrics-line.lyrics-line--hidden {
  filter: blur(5px);
}

.synced-container--blur .lyrics-line.active {
  filter: none;
}

.lyric-word {
  display: inline-grid;
  vertical-align: baseline;
  white-space: pre-wrap;
  max-width: 100%;
  overflow-wrap: break-word;
}

.lyric-word-base,
.lyric-word-highlight {
  grid-area: 1 / 1;
  white-space: pre-wrap;
}

.lyric-word-base {
  color: inherit;
}

.lyric-letter {
  display: inline-block;
  white-space: pre;
  transform-origin: 50% 100%;
}

.lyric-word-highlight {
  color: transparent;
  -webkit-text-fill-color: transparent;
  pointer-events: none;
  user-select: none;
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
