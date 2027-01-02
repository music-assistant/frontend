<template>
  <div class="lyrics-line" :class="classes" :dir="rtl ? 'rtl' : 'auto'">
    <!-- Lyric text -->
    <template v-if="!line.isBreak">
      <template v-if="line.words?.length && karaokeEnabled">
        <template v-for="(word, wordIndex) in line.words" :key="wordIndex">
          <span
            class="lyric-word inline-grid max-w-full break-words whitespace-pre-wrap align-baseline"
            :style="wordMotionStyle(wordIndex)"
          >
            <span
              class="lyric-word-base col-start-1 row-start-1 whitespace-pre-wrap"
              :style="wordBaseStyle"
            >
              <template v-if="wordLetters(wordIndex).length">
                <span
                  v-for="(letter, letterIndex) in wordLetters(wordIndex)"
                  :key="letterIndex"
                  class="lyric-letter inline-block whitespace-pre"
                  :style="letterMotionStyle(wordIndex, letterIndex)"
                  >{{ letter }}</span
                >
              </template>
              <template v-else>{{ word.text }}</template>
            </span>
            <span
              v-if="active"
              class="lyric-word-highlight col-start-1 row-start-1 whitespace-pre-wrap"
              aria-hidden="true"
              :style="[
                wordGlowStyle(wordIndex),
                wordLetters(wordIndex).length
                  ? null
                  : wordHighlightStyle(wordIndex),
              ]"
            >
              <template v-if="wordLetters(wordIndex).length">
                <span
                  v-for="(letter, letterIndex) in wordLetters(wordIndex)"
                  :key="letterIndex"
                  class="lyric-letter inline-block whitespace-pre"
                  :style="[
                    letterMotionStyle(wordIndex, letterIndex),
                    letterHighlightStyle(wordIndex, letterIndex),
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
          'break-note--filled': active && n <= noteProgress.filled,
          'break-note--filling': active && n === noteProgress.filled + 1,
        }"
        :style="
          active && n === noteProgress.filled + 1
            ? {
                backgroundImage: `linear-gradient(to right, ${textColor} ${noteProgress.percent}%, ${unsungNoteColor} ${noteProgress.percent}%)`,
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
</template>

<script setup lang="ts">
import {
  isRightToLeft,
  wordMotions,
  wordRevealStyle,
  wordReveals,
  WORD_GLOW_BLUR,
  WORD_RISE,
  type KaraokeLine,
  type WordMotion,
  type WordReveal,
} from "@/helpers/lyricsKaraoke";
import { lyricsPositionKey } from "@/components/lyrics/lyricsPosition";
import type { LyricsDisplayLine as DisplayLine } from "@/helpers/wordLyrics";
import Color from "color";
import { computed, inject } from "vue";

interface Props {
  line: DisplayLine;
  index: number;
  activeIndex: number;
  karaokeLine?: KaraokeLine;
  textColor: string;
  karaokeEnabled: boolean;
  reducedMotion: boolean;
  prose: boolean;
  highlightLead: number;
  contextLines?: number;
}

const props = withDefaults(defineProps<Props>(), {
  karaokeLine: undefined,
  contextLines: 3,
});

const NOTE_COUNT = 7;

const position = inject(lyricsPositionKey, undefined);

const active = computed(() => props.index === props.activeIndex);
const rtl = computed(() => isRightToLeft(props.line.text));

const classes = computed(() => {
  const current = props.activeIndex;
  const context = props.contextLines;
  return {
    active: active.value,
    "read-as-prose": props.prose,
    "lyrics-line--rtl": rtl.value,
    "lyrics-line--far":
      current >= 0 &&
      (props.index === current - 1 || props.index === current + context - 1),
    "lyrics-line--hidden":
      current >= 0
        ? props.index < current - 1 || props.index > current + context - 1
        : props.index > context - 1,
  };
});

const withAlpha = (alpha: number) => {
  try {
    return Color(props.textColor).alpha(alpha).string();
  } catch {
    return `color-mix(in srgb, ${props.textColor} ${Math.round(alpha * 100)}%, transparent)`;
  }
};

const unsungWordColor = computed(() => withAlpha(0.45));
const unsungNoteColor = computed(() => withAlpha(0.35));

const activeKaraokeReveals = computed<WordReveal[] | null>(() => {
  if (!active.value || !props.karaokeEnabled || !props.karaokeLine) {
    return null;
  }
  const at = position?.value;
  if (at === undefined) return null;
  return wordReveals(
    props.karaokeLine.words,
    props.karaokeLine.keys,
    at,
    props.karaokeLine.spans,
  );
});

const activeWordMotions = computed<WordMotion[] | null>(() => {
  if (!active.value || !props.karaokeEnabled || !props.karaokeLine) {
    return null;
  }
  const at = position?.value;
  if (at === undefined) return null;
  return wordMotions(
    props.karaokeLine.words,
    props.karaokeLine.spans,
    at,
    !props.reducedMotion,
  );
});

const wordBaseStyle = computed(() =>
  active.value ? { color: unsungWordColor.value } : undefined,
);

const wordLetters = (wordIndex: number) =>
  activeWordMotions.value?.[wordIndex]?.letters ?? [];

const wordMotionStyle = (wordIndex: number) => {
  const motion = activeWordMotions.value?.[wordIndex];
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

const letterMotionStyle = (wordIndex: number, letterIndex: number) => {
  const swell =
    activeWordMotions.value?.[wordIndex]?.swells?.[letterIndex] ?? 0;
  if (swell <= 0.0005) return undefined;
  return {
    transform: `scale(${(1 + swell).toFixed(4)})`,
    transformOrigin: "50% 100%",
  };
};

const wordGlowStyle = (wordIndex: number) => {
  const glow = activeWordMotions.value?.[wordIndex]?.glow ?? 0;
  if (glow <= 0.002) return undefined;
  return { textShadow: `0 0 ${WORD_GLOW_BLUR}em ${withAlpha(glow)}` };
};

const wordHighlightStyle = (wordIndex: number) => {
  const reveal = activeKaraokeReveals.value?.[wordIndex] ?? null;
  return wordRevealStyle(reveal, props.textColor, rtl.value);
};

const letterHighlightStyle = (wordIndex: number, letterIndex: number) => {
  const reveal = activeKaraokeReveals.value?.[wordIndex] ?? null;
  const count = wordLetters(wordIndex).length;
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
  return wordRevealStyle({ from, to }, props.textColor, rtl.value);
};

const noteProgress = computed(() => {
  if (!active.value || !props.line.isBreak || !props.line.breakEnd) {
    return { filled: NOTE_COUNT, percent: 100 };
  }
  const at = position?.value ?? 0;
  const duration = props.line.breakEnd - props.highlightLead - props.line.time;
  if (duration <= 0) return { filled: NOTE_COUNT, percent: 100 };
  const elapsed = Math.max(0, at - props.line.time);
  const progress = (elapsed / duration) * NOTE_COUNT;
  return {
    filled: Math.min(NOTE_COUNT, Math.floor(progress)),
    percent: Math.round((progress - Math.floor(progress)) * 100),
  };
});
</script>

<style scoped>
.lyrics-line--rtl {
  direction: rtl;
}

.lyrics-line--rtl.read-as-prose {
  text-align: right;
}

.lyric-word-base {
  color: inherit;
}

.lyric-letter {
  transform-origin: 50% 100%;
}

.lyric-word-highlight {
  color: transparent;
  -webkit-text-fill-color: transparent;
  pointer-events: none;
  user-select: none;
}

.break-note {
  display: inline-block;
  font-size: clamp(2rem, 4vw, 4rem);
  margin: 0 0.15em;
  color: inherit;
  opacity: 0.35;
  background-image: none;
  -webkit-text-fill-color: initial;
}

.break-note--filled,
.break-note--filling {
  opacity: 1;
}
</style>
