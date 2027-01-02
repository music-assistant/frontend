<template>
  <div class="lyrics-container" :style="{ '--lyrics-scale': lyricsScale }">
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
      :class="{
        'synced-container--blur': blurEnabled && !isTranscript,
        'synced-container--locked': !scrollAllowed,
      }"
      @wheel.passive="pauseScrollFollow"
      @touchstart.passive="pauseScrollFollow"
      @pointerdown="pauseScrollFollow"
      @scroll.passive="updateHaze"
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
        <LyricsLine
          v-for="(line, index) in displayLines"
          :key="index"
          :ref="(el) => setLineRef(el, index)"
          :line="line"
          :index="index"
          :active-index="activeLyricIndex"
          :karaoke-line="karaokeLines.get(index)"
          :text-color="textColor"
          :karaoke-enabled="karaokeEnabled"
          :reduced-motion="reducedMotion"
          :prose="isTranscript"
          :highlight-lead="highlightLead"
          :context-lines="contextLines"
          :accent-color="accentColor"
          :haze="hazeStyles[index]"
        />
      </div>
    </div>
    <!-- Non-synced lyrics: simple scrollable list (hidden in karaoke mode) -->
    <ScrollArea
      v-else-if="!props.anticipation"
      class="h-full w-full static-lyrics"
    >
      <div
        ref="plainContentRef"
        :class="['lyrics-content', { 'read-as-prose': isTranscript }]"
        @wheel.passive="pausePlainScroll"
        @touchstart.passive="pausePlainScroll"
      >
        <div
          v-for="(line, index) in displayLines"
          :key="index"
          :ref="(el) => setPlainLineRef(el, index)"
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
import LyricsLine from "@/components/lyrics/LyricsLine.vue";
import { lyricsPositionKey } from "@/components/lyrics/lyricsPosition";
import { Spinner } from "@/components/ui/spinner";
import { parseLrcLine } from "@/helpers/lrcParser";
import { buildKaraokeLines, type KaraokeLine } from "@/helpers/lyricsKaraoke";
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
  MediaItemPalette,
  MediaType,
  PlayableMediaItemType,
  StreamDetails,
  Track,
} from "@/plugins/api/interfaces";
import {
  extractParentheticalLanes,
  isRightToLeft,
} from "@/helpers/lyricsLanes";
import { useLyricsElapsedTime } from "@/composables/lyrics/useLyricsElapsedTime";
import { useUserPreferences } from "@/composables/userPreferences";
import { $t } from "@/plugins/i18n";
import { useMediaQuery } from "@vueuse/core";
import Color from "color";
import { computed, nextTick, onBeforeUnmount, provide, ref, watch } from "vue";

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
  mode?: "fullscreen" | "panel";
  palette?: MediaItemPalette | null;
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
  mode: "fullscreen",
  palette: null,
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

// Core state
const displayLines = ref<DisplayLine[]>([]);
const loading = ref(false);
const activeLyricIndex = ref(-1);
const syncedContainerRef = ref<HTMLElement | null>(null);
const lineRefs = new Map<number, HTMLElement>();
const plainContentRef = ref<HTMLElement | null>(null);
const plainLineRefs = new Map<number, HTMLElement>();
const plainFollow = ref(true);
let plainResume: ReturnType<typeof setTimeout> | null = null;
const PLAIN_FOLLOW_RESUME_MS = 8000;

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
const scrollAllowed = getPreference<boolean>("lyrics_scroll", true);
const scrollPlain = getPreference<boolean>("lyrics_scroll_plain", true);
const scrollFollow = ref(true);
let scrollResume: ReturnType<typeof setTimeout> | null = null;
const hazeStyles = ref<(HazeStyle | undefined)[]>([]);
const contextSetting = getPreference<string>("lyrics_context_lines", "3");
const contextLines = computed(() => Number(contextSetting.value) || 3);
const sizeSetting = getPreference<string>(
  props.mode === "panel" ? "lyrics_panel_scale" : "lyrics_fullscreen_scale",
  "normal",
);
const LYRICS_SCALES: Record<string, number> = {
  compact: 1.05,
  normal: 1.2,
  large: 1.4,
};
const lyricsScale = computed(
  () => LYRICS_SCALES[sizeSetting.value] ?? LYRICS_SCALES.normal,
);

const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
const accentColor = computed(() => {
  const rgb = props.palette?.primary ?? props.palette?.accent;
  if (!rgb) return props.textColor;
  try {
    const color = Color.rgb(...rgb);
    if (!color.isDark()) return color.string();
    const onDark = props.palette?.on_dark;
    return onDark ? Color.rgb(...onDark).string() : props.textColor;
  } catch {
    return props.textColor;
  }
});

// Keep the clock inside the viewer so its 60 fps updates do not re-render a
// parent or pass a changing prop through the component tree.
const runClock = computed(() => props.active && props.position === undefined);
const { elapsedTime: clockPosition } = useLyricsElapsedTime(runClock, wordMode);
const sourcePosition = computed(() => props.position ?? clockPosition.value);
const effectivePosition = computed(() => {
  const base = sourcePosition.value;
  return base === undefined ? undefined : base + props.offset;
});
provide(lyricsPositionKey, effectivePosition);

const setLineRef = (target: unknown, index: number) => {
  const el =
    target instanceof HTMLElement
      ? target
      : (target as { $el?: unknown } | null)?.$el instanceof HTMLElement
        ? (target as { $el: HTMLElement }).$el
        : null;
  if (el) {
    lineRefs.set(index, el);
  } else {
    lineRefs.delete(index);
  }
};

const setPlainLineRef = (target: unknown, index: number) => {
  const el =
    target instanceof HTMLElement
      ? target
      : (target as { $el?: unknown } | null)?.$el instanceof HTMLElement
        ? (target as { $el: HTMLElement }).$el
        : null;
  if (el) {
    plainLineRefs.set(index, el);
  } else {
    plainLineRefs.delete(index);
  }
};

const pausePlainScroll = () => {
  plainFollow.value = false;
  if (plainResume) clearTimeout(plainResume);
  plainResume = setTimeout(() => {
    plainFollow.value = true;
  }, PLAIN_FOLLOW_RESUME_MS);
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
        const extracted = !isTranscript.value
          ? extractParentheticalLanes(contentLines[i].text)
          : { text: contentLines[i].text, lanes: [] };
        // Add the lyric line
        lines.push({
          time: contentLines[i].time,
          text: extracted.text,
          lanes: extracted.lanes.length ? extracted.lanes : undefined,
          rtl: isRightToLeft(extracted.text),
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

const plainDuration = computed(() => {
  const stream = props.streamDetails?.duration;
  if (stream && stream > 0) return stream;
  const item = props.mediaItem;
  if (item && "duration" in item) {
    const duration = item.duration;
    if (typeof duration === "number" && duration > 0) return duration;
  }
  return null;
});

const followPlainLyrics = () => {
  if (hasTimestamps.value || !plainFollow.value || !scrollPlain.value) return;
  const position = effectivePosition.value;
  const duration = plainDuration.value;
  const content = plainContentRef.value;
  if (position === undefined || !duration || !content) return;
  const viewport = content.closest(
    '[data-slot="scroll-area-viewport"]',
  ) as HTMLElement | null;
  if (!viewport) return;
  const progress = Math.min(1, Math.max(0, position / duration));
  const index = Math.min(
    displayLines.value.length - 1,
    Math.floor(progress * displayLines.value.length),
  );
  const line = plainLineRefs.get(index);
  if (!line) return;
  viewport.scrollTop = Math.max(
    0,
    line.offsetTop - viewport.clientHeight * 0.35 + line.offsetHeight / 2,
  );
};

watch([effectivePosition, plainDuration, scrollPlain], followPlainLyrics);

const updateHaze = () => {
  const container = syncedContainerRef.value;
  if (
    !container ||
    !blurEnabled.value ||
    isTranscript.value ||
    props.syncDisabled ||
    container.clientHeight <= 0
  ) {
    hazeStyles.value = [];
    return;
  }
  const entries: { index: number; center: number }[] = [];
  displayLines.value.forEach((_line, index) => {
    const el = lineRefs.get(index);
    if (!el) return;
    entries.push({
      index,
      center: el.offsetTop + el.offsetHeight / 2 - container.scrollTop,
    });
  });
  const pitch = medianPitch(entries.map((entry) => entry.center));
  if (!pitch) {
    hazeStyles.value = [];
    return;
  }
  const reach = hazeReach(pitch, contextLines.value, container.clientHeight);
  const focus = container.clientHeight * (props.anticipation > 0 ? 0.5 : 0.35);
  const styles: (HazeStyle | undefined)[] = displayLines.value.map(
    () => undefined,
  );
  for (const entry of entries) {
    styles[entry.index] = hazeStyle(
      entry.center,
      focus,
      reach,
      blurEnabled.value,
    );
  }
  hazeStyles.value = styles;
};

const pauseScrollFollow = () => {
  if (!scrollAllowed.value) return;
  scrollFollow.value = false;
  if (scrollResume) clearTimeout(scrollResume);
  scrollResume = setTimeout(() => {
    scrollFollow.value = true;
    const index = activeLyricIndex.value;
    if (index >= 0) computeTranslateY(index);
  }, 8000);
};

const computeTranslateY = (index: number) => {
  const el = lineRefs.get(index);
  const container = syncedContainerRef.value;
  if (!el || !container) return;
  if (!scrollAllowed.value || !scrollFollow.value) return;
  const anchor = container.clientHeight * (props.anticipation > 0 ? 0.5 : 0.35);
  container.scrollTop = Math.max(
    0,
    el.offsetTop + el.offsetHeight / 2 - anchor,
  );
  updateHaze();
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
      container.scrollTop = 0;
      updateHaze();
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
    plainFollow.value = true;
    if (plainResume) {
      clearTimeout(plainResume);
      plainResume = null;
    }
    const previousLines = displayLines.value;
    fetchLyrics();
    if (sameDisplayLines(previousLines, displayLines.value)) {
      displayLines.value = previousLines;
      return;
    }
    activeLyricIndex.value = -1;
    contentTranslateY.value = 0;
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
      const container = syncedContainerRef.value;
      if (container) {
        container.scrollTop = 0;
        updateHaze();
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

watch(
  [activeLyricIndex, blurEnabled, contextLines],
  () => {
    nextTick(updateHaze);
  },
  { flush: "post" },
);
watch(scrollAllowed, (enabled) => {
  if (enabled) return;
  scrollFollow.value = true;
  const index = activeLyricIndex.value;
  if (index >= 0) nextTick(() => computeTranslateY(index));
});
const onResize = () => updateHaze();
window.addEventListener("resize", onResize);
onBeforeUnmount(() => {
  lineRefs.clear();
  plainLineRefs.clear();
  if (plainResume) clearTimeout(plainResume);
  if (scrollResume) clearTimeout(scrollResume);
  window.removeEventListener("resize", onResize);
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

/* Synced lyrics: native scroll sheet with a soft mask at the edges. */
.synced-container {
  height: 100%;
  width: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  position: relative;
  -webkit-mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    #000 14%,
    #000 78%,
    transparent 100%
  );
  mask-image: linear-gradient(
    to bottom,
    transparent 0%,
    #000 14%,
    #000 78%,
    transparent 100%
  );
}
.synced-container::-webkit-scrollbar {
  display: none;
}
.synced-container--locked {
  overflow: hidden;
}

.synced-content {
  text-align: center;
  padding: 20vh 0;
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
  font-size: calc(clamp(2rem, 4vw, 4rem) * var(--lyrics-scale, 1));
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

.intro-fade-leave-active {
  transition: opacity v-bind(transitionDuration) ease;
}
.intro-fade-leave-to {
  opacity: 0;
}
</style>
