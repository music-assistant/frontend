<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-200"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-200"
      leave-to-class="opacity-0"
    >
      <button
        v-if="open"
        data-player-volume-backdrop
        type="button"
        class="modal-backdrop fixed inset-x-0 top-0 bottom-(--mobile-navigation-height) z-[997]"
        :aria-label="$t('close')"
        @click.stop.prevent="open = false"
      ></button>
    </Transition>
  </Teleport>

  <!-- not modal, so the player bar floating over it stays usable, as it does
       over the other player bar popouts -->
  <Sheet v-model:open="open" :modal="false">
    <SheetContent
      data-player-panel
      side="bottom"
      :show-close="false"
      class="player-bar-popout mobile-group-volume-sheet z-[998] gap-0 overflow-hidden rounded-xl p-0"
      @open-auto-focus="preventAutoFocus"
      @interact-outside="handleInteractOutside"
    >
      <PanelDragHandle @dismiss="open = false" />
      <SheetTitle class="sr-only">
        {{ $t("grouped_volume") }}
      </SheetTitle>
      <SheetDescription class="sr-only">
        {{ getPlayerDisplayName(player) }}
      </SheetDescription>
      <PlayerVolumePanel :player="player" />
    </SheetContent>
  </Sheet>
</template>

<script setup lang="ts">
import PanelDragHandle from "@/components/PanelDragHandle.vue";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { getPlayerDisplayName } from "@/helpers/players";
import type { Player } from "@/plugins/api/interfaces";
import PlayerVolumePanel from "./PlayerVolumePanel.vue";

defineProps<{
  player: Player;
}>();

const open = defineModel<boolean>("open", {
  default: false,
});

function preventAutoFocus(event: Event) {
  event.preventDefault();
}

// the bar's volume slider toggles this sheet itself and a drag on it moves the
// grouped volume the sheet shows; the backdrop closes it on its own click, so
// the press never falls through to the page below
function handleInteractOutside(event: Event) {
  const target = (event as CustomEvent<{ originalEvent?: Event }>).detail
    ?.originalEvent?.target;
  if (
    target instanceof Element &&
    target.closest(
      "[data-player-volume-trigger], [data-player-volume-backdrop]",
    )
  ) {
    event.preventDefault();
  }
}
</script>

<style>
/* the paired class outweighs the equally-!important inset utilities the sheet
   carries */
.player-bar-popout.mobile-group-volume-sheet {
  right: var(--player-bar-popout-inset-x) !important;
  bottom: calc(
    var(--mobile-navigation-height) + var(--player-bar-popout-gap)
  ) !important;
  left: var(--player-bar-popout-inset-x) !important;
  width: auto !important;
  /* a sheet has no popper measuring the free space for it, so it grows with the
     group it shows up to the room left above the navigation instead */
  max-height: calc(
    100dvh - var(--mobile-navigation-height) - var(--player-bar-popout-gap) -
      var(--player-bar-popout-top-gap) - var(--device-inset-top)
  );
}
</style>
