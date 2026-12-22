<template>
  <div class="lyrics-container">
    <div v-if="loading || externalLoading" class="lyrics-loading">
      <Spinner class="size-6" />
      <div>{{ $t("lyrics_loading") }}</div>
    </div>
    <div v-else-if="!displayLines.length" class="lyrics-empty">
      {{ $t("no_lyrics_available") }}
    </div>
    <div v-else-if="hasTimestamps" class="relative h-full min-h-0">
      <Transition name="intro-fade">
        <div v-if="showIntro" class="lyrics-intro pointer-events-none">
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
        ref="viewport"
        :key="props.mediaItem?.item_id"
        data-no-panel-drag
        class="h-full scroll-pt-[10%] scroll-pb-[calc(10%+3.25rem)] overscroll-contain [scrollbar-width:none]"
        :tabindex="interactive && !canSeek ? 0 : -1"
        :class="[
          interactive ? 'overflow-y-auto lyrics-fade' : 'overflow-y-hidden',
          {
            '[--lyrics-footer:3.25rem] [clip-path:inset(0_0_var(--lyrics-footer))]':
              browsing && !isTranscript,
          },
        ]"
        @wheel.passive="interactive && browse()"
        @touchstart.passive="interactive && onTouchStart()"
        @touchmove.passive="interactive && browse()"
        @touchend.passive="interactive && onTouchEnd($event)"
        @touchcancel.passive="interactive && onTouchEnd($event)"
        @scroll="interactive && onScroll()"
        @scrollend="onScrollEnd"
        @keydown="interactive && onKeydown($event)"
      >
        <div :style="{ height: `${anchor * 100}%` }"></div>
        <div
          ref="content"
          class="synced-content flow-root"
          :class="isTranscript ? 'read-as-prose' : 'text-center'"
        >
          <div
            v-for="(line, index) in displayLines"
            :key="index"
            class="lyrics-line has-[:focus-visible]:opacity-100"
            :class="lineClass(index)"
          >
            <!-- Lyric text -->
            <button
              v-if="!line.isBreak && canSeek"
              type="button"
              class="w-full cursor-pointer [text-align:inherit]"
              :tabindex="index === tabStop ? 0 : -1"
              @focus="onLineFocus($event, index)"
              @blur="onLineBlur"
              @click="seek(index)"
            >
              {{ line.text }}
            </button>
            <template v-else-if="!line.isBreak">
              {{ line.text }}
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
        <div :style="{ height: `${(1 - anchor) * 100}%` }"></div>
      </div>
      <Button
        v-if="browsing && !isTranscript"
        variant="overlay"
        class="absolute bottom-2 left-1/2 h-11 -translate-x-1/2 rounded-full bg-black/75 px-4 text-white shadow-md backdrop-blur-md hover:bg-black/90"
        data-no-panel-drag
        @click="resumeFollowing"
      >
        <LocateFixed aria-hidden="true" />
        {{ $t("back_to_current_lyric") }}
      </Button>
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
import { LocateFixed } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { useLyricsScroll } from "@/composables/lyrics/useLyricsScroll";
import { parseLrcLine } from "@/helpers/lrcParser";
import {
  MediaType,
  PlayableMediaItemType,
  StreamDetails,
  Track,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import Color from "color";
import { computed, ref, toRef, watch } from "vue";

interface DisplayLine {
  time: number;
  text: string;
  isBreak: boolean;
  breakEnd?: number;
}

interface Props {
  mediaItem?: PlayableMediaItemType | null;
  position?: number;
  streamDetails?: StreamDetails | null;
  textColor?: string;
  lyrics?: string | null;
  lrcLyrics?: string | null;
  anticipation?: number;
  externalLoading?: boolean;
  highlightAhead?: boolean;
  offset?: number;
  syncDisabled?: boolean;
  interactive?: boolean;
  canSeek?: boolean;
}

const emit = defineEmits<{ seek: [position: number] }>();

const props = withDefaults(defineProps<Props>(), {
  mediaItem: undefined,
  position: undefined,
  streamDetails: undefined,
  textColor: "#FFFFFF",
  lyrics: undefined,
  lrcLyrics: undefined,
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

const effectivePosition = computed(() =>
  props.position === undefined ? undefined : props.position + props.offset,
);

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
const fetchLyrics = () => {
  loading.value = true;
  try {
    const syncedLyrics = getSyncedLyrics() || "";
    const plainLyrics = getPlainLyrics() || "";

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

interface SelectedCue {
  index: number;
  start: number;
  end: number;
}

const selectedCue = ref<SelectedCue>();
const selectedIndex = computed(() => {
  const cue = selectedCue.value;
  const position = effectivePosition.value;
  if (
    cue &&
    position !== undefined &&
    position >= cue.start &&
    position < cue.end
  )
    return cue.index;
  return undefined;
});

const activeLyricIndex = computed(() => {
  if (
    props.syncDisabled ||
    effectivePosition.value === undefined ||
    !hasTimestamps.value
  )
    return -1;
  if (selectedIndex.value !== undefined) return selectedIndex.value;
  return findActiveLineIndex(
    Math.round((effectivePosition.value + highlightLeadTime.value) * 1000),
  );
});

const anchor = computed(() => (props.anticipation > 0 ? 0.5 : 0.35));
const {
  viewport,
  content,
  browsing,
  browse,
  resumeFollowing,
  resetScroll,
  onKeydown,
  onLineFocus,
  onLineBlur,
  focusedLine,
  onScroll,
  onScrollEnd,
  onTouchStart,
  onTouchEnd,
  seekTarget,
  seekTo,
} = useLyricsScroll(activeLyricIndex, anchor, toRef(props, "syncDisabled"));
watch([seekTarget, selectedIndex], ([pending, selected]) => {
  if (pending === undefined && selected === undefined)
    selectedCue.value = undefined;
});
const showIntro = computed(
  () => beforeFirstLyric.value && !browsing.value && activeLyricIndex.value < 0,
);

const hiddenLine = "pointer-events-none opacity-0";

function lineClass(index: number) {
  if (showIntro.value) return hiddenLine;
  if (index === activeLyricIndex.value) return "active";
  if (browsing.value || props.syncDisabled || index === seekTarget.value) {
    return "opacity-70 duration-150 [@media(hover:hover)]:has-[button:hover]:opacity-85";
  }
  const distance = index - Math.max(0, activeLyricIndex.value);
  if (distance < -1 || distance > 2) return hiddenLine;
  return [
    "[@media(hover:hover)]:has-[button:hover]:opacity-100",
    { "opacity-15": distance === -1 || distance === 2 },
  ];
}

const tabStop = computed(() => {
  if (focusedLine.value !== undefined) return focusedLine.value;
  // A musical break is always followed by a lyric.
  const index = Math.max(0, activeLyricIndex.value);
  return displayLines.value[index]?.isBreak ? index + 1 : index;
});

function seek(index: number) {
  const time = displayLines.value[index].time;
  const next =
    displayLines.value.find((line) => line.time > time)?.time ?? Infinity;
  // The player seeks in whole seconds. Never round into the next cue.
  const requested = time - props.offset;
  const rounded = Math.round(requested);
  const position = Math.max(
    0,
    rounded + props.offset >= next ? Math.floor(requested) : rounded,
  );
  // Prefer the clicked line over simultaneous lyrics and early highlighting.
  const landing = position + props.offset;
  const transition = next - highlightLeadTime.value;
  selectedCue.value = {
    index,
    start: Math.min(time, landing),
    end: transition > Math.max(time, landing) ? transition : next,
  };
  // The player may already be a little further when it reports back.
  const latest = (landing + highlightLeadTime.value + 1) * 1000;
  seekTo(index, Math.max(index, findActiveLineIndex(Math.round(latest))));
  emit("seek", position);
}

// Watch for lyrics data changes
watch(
  [() => props.mediaItem?.item_id, () => props.lyrics, () => props.lrcLyrics],
  () => {
    selectedCue.value = undefined;
    resetScroll();
    fetchLyrics();
  },
  { immediate: true },
);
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

.lyrics-fade {
  mask-image: linear-gradient(
    to bottom,
    transparent,
    black 8%,
    black calc(90% - var(--lyrics-footer, 0px)),
    transparent calc(100% - var(--lyrics-footer, 0px))
  );
}

.lyrics-line.active {
  opacity: 1;
  color: v-bind(textColor);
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
