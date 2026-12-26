<template>
  <SeasonalWrapScene
    :image="artwork[0]"
    :icon="Calendar"
    :eyebrow="title"
    backdrop="strong"
  >
    <div class="flex min-w-0 flex-col items-start">
      <p
        class="m-0 mb-1 text-xs leading-4 font-medium opacity-90 sm:text-[13px] sm:leading-[18px]"
      >
        {{ dateRange }}
      </p>
      <h2
        class="m-0 line-clamp-2 max-w-full text-[34px] leading-[1.05] font-black tracking-[-0.75px] wrap-anywhere [text-shadow:0_1px_6px_rgb(0_0_0/0.35)] sm:text-[44px] sm:tracking-[-1px]"
      >
        {{ $t("statistics_wrap_that_was", { months }) }}
      </h2>
    </div>

    <div class="flex min-w-0 items-center gap-3 sm:gap-4">
      <SeasonalWrapMosaic class="size-14 shrink-0 sm:size-24" />
      <div class="flex min-w-0 flex-col">
        <span
          class="truncate text-sm leading-5 font-medium sm:text-[15px] sm:leading-[22px]"
        >
          {{ $t("statistics_wrap_mix", { months }) }}
        </span>
        <span
          class="truncate text-xs leading-4 text-white/80 sm:text-[13px] sm:leading-[18px]"
        >
          {{ mixTracksLabel }}
        </span>
      </div>
    </div>

    <dl class="m-0 grid grid-cols-2 gap-5 sm:gap-x-5 sm:gap-y-3.5">
      <div v-for="stat in stats" :key="stat.label" class="min-w-0">
        <dt class="text-xs leading-4 text-white/80">{{ stat.label }}</dt>
        <dd
          class="m-0 mt-0.5 truncate text-lg leading-6 font-bold sm:text-xl sm:leading-[26px]"
        >
          {{ stat.value }}
        </dd>
      </div>
    </dl>

    <!-- stacked on a phone; on desktop the two buttons share a row above the link -->
    <div
      class="flex flex-col gap-2 sm:grid sm:grid-cols-2 sm:gap-x-2 sm:gap-y-3"
    >
      <Button
        size="lg"
        :class="BUTTON_CLASS"
        :disabled="!tracks.length"
        @click="play"
      >
        <Play class="fill-current" aria-hidden="true" />
        {{ $t("statistics_wrap_play_mix") }}
      </Button>
      <Button
        v-if="playlist"
        size="lg"
        :class="SECONDARY_BUTTON_CLASS"
        @click="openPlaylist(playlist)"
      >
        <ListMusic aria-hidden="true" />
        {{ $t("open_playlist") }}
      </Button>
      <Button
        v-else-if="canSave"
        size="lg"
        :class="SECONDARY_BUTTON_CLASS"
        :disabled="!tracks.length"
        :loading="saving"
        @click="save"
      >
        <ListPlus v-if="!saving" aria-hidden="true" />
        {{ $t("statistics_wrap_save_playlist") }}
      </Button>
      <Button
        variant="ghost-icon"
        class="gap-1 self-center px-2 text-white/85 hover:text-white focus-visible:ring-white/80 max-sm:h-11 sm:col-span-2 sm:justify-self-center"
        @click="showStatistics"
      >
        {{ $t("statistics_all") }}
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  </SeasonalWrapScene>
</template>

<script setup lang="ts">
import SeasonalWrapMosaic from "@/components/statistics/wrap/SeasonalWrapMosaic.vue";
import SeasonalWrapScene from "@/components/statistics/wrap/SeasonalWrapScene.vue";
import { Button } from "@/components/ui/button";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { useSeasonalWrapMix } from "@/composables/useSeasonalWrapMix";
import { formatCount } from "@/helpers/statistics_format";
import { wrapDateRange } from "@/helpers/statistics_wrap";
import { Scope, type StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { Calendar, ChevronRight, ListMusic, ListPlus, Play } from "@lucide/vue";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

const props = defineProps<{
  wrap: StatisticsSeasonalWrap;
  // the label above the slide, which also names it to a screen reader
  title: string;
}>();

// the ring is drawn inside, as the scrolling slide clips anything past its edges
const BUTTON_CLASS =
  "focus-visible:ring-inset focus-visible:ring-white/80 max-sm:h-11";
const SECONDARY_BUTTON_CLASS = [
  BUTTON_CLASS,
  "border-[1px] border-solid border-white/25 bg-black/40 text-white transition-colors hover:border-primary hover:bg-[color-mix(in_oklab,var(--primary)_30%,transparent)]",
];

const { open, months, hours, artwork } = useSeasonalWrap();
const { tracks, saving, playlist, play, save, openPlaylist } =
  useSeasonalWrapMix(() => props.wrap);
const locale = useCanonicalLocale();
const route = useRoute();
const router = useRouter();
// the scope the server asks for to create a playlist
const canSave = authManager.hasScope(Scope.LIBRARY_WRITE);

const dateRange = computed(() =>
  wrapDateRange(props.wrap.summary, locale.value),
);
// without the tracks that are unavailable, the mix no longer holds the most played ones
const mixTracksLabel = computed(() => {
  const count = tracks.value.length;
  const isComplete = count === props.wrap.top_tracks.length;
  return $t(isComplete ? "statistics_wrap_mix_tracks" : "n_tracks", count, {
    named: { count: formatCount(count, locale.value) },
  });
});
// a wrap can come without known hours and without top artists
const stats = computed(() => {
  const [topArtist] = props.wrap.top_artists;
  return [
    ...(hours.value
      ? [{ label: $t("statistics_wrap_listening"), value: hours.value }]
      : []),
    {
      label: $t("statistics_plays_label"),
      value: formatCount(props.wrap.summary.total_plays, locale.value),
    },
    ...(topArtist
      ? [
          {
            label: $t("statistics_highlight_artist"),
            value: topArtist.item.name,
          },
        ]
      : []),
    {
      label: $t("statistics_highlight_track"),
      value: props.wrap.top_tracks[0].item.name,
    },
  ];
});

// the Statistics page keeps the period chosen there when the wrap was opened from it
function showStatistics(): void {
  open.value = false;
  if (route.name !== "statistics") router.push({ name: "statistics" });
}
</script>
