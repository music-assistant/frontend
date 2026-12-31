<template>
  <div
    v-if="source"
    ref="offer"
    data-testid="move-or-join-offer"
    :class="
      cn(
        // positioned and opaque, so the artwork tint of the player bar stays
        // behind it
        'text-foreground/70 relative flex h-10 w-full shrink-0 items-center gap-2.5 border-b pr-2.5 pl-[15px] text-[13px]',
        // without a tint: the bar's own surface, a shade lighter or darker
        !tintBackground &&
          'bg-[color-mix(in_srgb,var(--foreground)_5%,var(--player-bar-background))]',
        floating && 'h-9 gap-2 pl-3 text-xs',
      )
    "
    :style="tintBackground"
  >
    <!-- keeps its box when the image fails, so the text does not jump -->
    <div
      v-if="artworkUrl"
      class="bg-foreground/10 size-6 shrink-0 overflow-hidden rounded-(--radius-sm)"
    >
      <img
        v-if="!artworkFailed"
        :src="artworkUrl"
        alt=""
        class="size-full object-cover"
        @error="artworkFailed = true"
      />
    </div>
    <div
      class="[&_.bar]:bg-foreground shrink-0 [&_.bar]:h-3 [&_.bar]:w-0.5 [&_.now-playing-icon]:m-0 [&_.now-playing-icon]:h-3 [&_.now-playing-icon]:gap-0.5"
      aria-hidden="true"
    >
      <NowPlayingBadge :show-badge="false" />
    </div>
    <!-- spans, not buttons, so the line truncates as text; padded for their
         focus ring, clipped so a focused one cannot scroll the line -->
    <i18n-t
      :keypath="textKey"
      tag="p"
      scope="global"
      class="-m-1 min-w-0 overflow-clip p-1 text-ellipsis whitespace-nowrap"
    >
      <template #player>
        <span
          role="button"
          tabindex="0"
          :class="cn(EMPHASIS_LINK_CLASSES, floating && FLOATING_LINK_CLASSES)"
          :aria-label="$t('move_or_join.select_player', { player: sourceName })"
          @click="selectSource"
          @keydown.enter.prevent="selectSource"
          @keydown.space.prevent
          @keyup.space.prevent="selectSource"
          >{{ sourceName }}</span
        >
      </template>
      <template #title>
        <span
          role="button"
          tabindex="0"
          :class="EMPHASIS_LINK_CLASSES"
          :aria-label="$t('move_or_join.show_details', { title })"
          @click="openSourceTrackDetails"
          @keydown.enter.prevent="openSourceTrackDetails"
          @keydown.space.prevent
          @keyup.space.prevent="openSourceTrackDetails"
          >{{ title }}</span
        >
      </template>
      <template #artist>
        <span
          role="button"
          tabindex="0"
          :class="LINK_CLASSES"
          :aria-label="$t('move_or_join.show_artist', { artist })"
          @click="openSourceArtistDetails"
          @keydown.enter.prevent="openSourceArtistDetails"
          @keydown.space.prevent
          @keyup.space.prevent="openSourceArtistDetails"
          >{{ artist }}</span
        >
      </template>
    </i18n-t>
    <!-- on top of the tap area of the player name, up to the edges of the row so
         a near miss of a button does nothing -->
    <div
      class="relative -mr-2.5 ml-auto flex shrink-0 items-center gap-1.5 self-stretch pr-2.5"
    >
      <Button
        v-if="canJoin"
        variant="outline"
        size="xs"
        :class="buttonClass"
        data-testid="move-or-join-offer-join"
        @click="join"
      >
        <Plus v-if="!floating" />
        {{ $t("move_or_join.join") }}
      </Button>
      <Button
        size="xs"
        :class="buttonClass"
        data-testid="move-or-join-offer-move-here"
        @click="moveHere"
      >
        <ArrowRightToLine v-if="!floating" />
        {{ $t("move_or_join.move_here") }}
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        :aria-label="$t('move_or_join.hide')"
        @click="dismiss"
      >
        <X class="size-3.5" />
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import NowPlayingBadge from "@/components/NowPlayingBadge.vue";
import { Button } from "@/components/ui/button";
import { useMoveOrJoinOffer } from "@/composables/useMoveOrJoinOffer";
import { isDark } from "@/composables/useThemePreference";
import { getPlayerName } from "@/helpers/players";
import { getMediaImageUrl, paletteFromServer } from "@/helpers/utils";
import { cn } from "@/lib/utils";
import { ArrowRightToLine, Plus, X } from "@lucide/vue";
import { useElementSize } from "@vueuse/core";
import {
  computed,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
  watchEffect,
} from "vue";

const props = withDefaults(
  defineProps<{
    /** the row inside the floating mobile player, which leaves out the track */
    floating?: boolean;
  }>(),
  {
    floating: false,
  },
);

const OFFER_HEIGHT_PROPERTY = "--player-bar-offer-height";
// how much of the tint the background keeps from left to right, over the bar
const TINT_START_PERCENT = 85;
const TINT_END_PERCENT = 35;
const LINK_CLASSES =
  "focus-visible:ring-ring/50 cursor-pointer rounded-sm outline-none hover:underline focus-visible:ring-[3px]";
const EMPHASIS_LINK_CLASSES = `${LINK_CLASSES} text-foreground font-medium`;
// touch has no hover to show the link, and the name is small or even cut off:
// it is always underlined and takes the taps on the row beside the buttons
const FLOATING_LINK_CLASSES =
  "decoration-foreground/50 underline underline-offset-2 after:absolute after:inset-0";

const {
  source,
  canJoin,
  join,
  moveHere,
  selectSource,
  openSourceTrackDetails,
  openSourceArtistDetails,
  dismiss,
} = useMoveOrJoinOffer();

const offer = useTemplateRef<HTMLElement>("offer");
const { height: offerHeight } = useElementSize(offer, undefined, {
  box: "border-box",
});

const sourceName = computed(() =>
  source.value ? getPlayerName(source.value, Infinity) : "",
);
const title = computed(() =>
  props.floating ? undefined : source.value?.current_media?.title,
);
const artist = computed(() => source.value?.current_media?.artist);

const artworkFailed = ref(false);
const artworkUrl = computed(() => {
  const imageUrl = source.value?.current_media?.image_url;
  if (props.floating || !imageUrl) return undefined;
  return getMediaImageUrl(imageUrl);
});
watch(
  () => source.value?.current_media?.image_url,
  () => {
    artworkFailed.value = false;
  },
);

// the colour of the source's artwork, picked the way the bar picks its own
const tint = computed(() => {
  const palette = paletteFromServer(source.value?.current_media?.palette);
  return isDark.value ? palette.darkColor : palette.lightColor;
});
const tintBackground = computed(() => {
  if (!tint.value) return undefined;
  const mix = (percent: number) =>
    `color-mix(in srgb, ${tint.value} ${percent}%, var(--player-bar-background))`;
  return {
    background: `linear-gradient(to right, ${mix(TINT_START_PERCENT)}, ${mix(TINT_END_PERCENT)})`,
  };
});

const textKey = computed(() => {
  if (!title.value) return "move_or_join.is_playing";
  return artist.value
    ? "move_or_join.is_playing_title_artist"
    : "move_or_join.is_playing_title";
});

// the floating row is narrow, so its buttons are smaller and have no icon
const buttonClass = computed(() => (props.floating ? "h-6 px-2" : undefined));

// the desktop bar grows by this row, which everything that floats clear of the
// bars reads from here; the floating player is measured as a whole instead
watchEffect(() => {
  if (props.floating) return;
  document.documentElement.style.setProperty(
    OFFER_HEIGHT_PROPERTY,
    `${Math.ceil(offerHeight.value)}px`,
  );
});

onBeforeUnmount(() => {
  if (!props.floating) {
    document.documentElement.style.removeProperty(OFFER_HEIGHT_PROPERTY);
  }
});
</script>
