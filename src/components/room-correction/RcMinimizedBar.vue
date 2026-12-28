<template>
  <!-- z-index 996 keeps the banner below the player bar popouts (998) and their backdrops (997) -->
  <div
    v-if="shown"
    ref="banner"
    class="pointer-events-none fixed right-(--device-inset-right) bottom-(--bottom-bars-height) z-996 px-4 pb-4 max-sm:left-(--device-inset-left)"
  >
    <Alert
      role="group"
      :aria-label="title"
      class="pointer-events-auto flex max-w-lg items-center gap-3 py-3 pr-3 pl-4 shadow-lg max-sm:max-w-none max-sm:flex-wrap [&>svg]:translate-y-0"
      data-testid="room-correction-banner"
    >
      <Armchair class="size-5 shrink-0" />
      <div class="min-w-0 flex-1">
        <AlertTitle class="line-clamp-2">
          {{ title }}
        </AlertTitle>
        <!-- a phone held sideways has no room for the line, so only screen readers get it there -->
        <AlertDescription
          aria-live="polite"
          class="[@media(max-height:480px)]:sr-only"
        >
          {{ line }}
        </AlertDescription>
        <ButtonGroup
          v-if="session?.variant && preview !== 'unknown' && !unavailableReason"
          class="mt-2"
          :aria-label="$t('room_correction.result.listen.switch')"
        >
          <Button
            v-for="on in [false, true]"
            :key="String(on)"
            type="button"
            size="sm"
            :variant="correctionOn === on ? 'default' : 'outline'"
            :aria-pressed="correctionOn === on"
            :disabled="session.closing"
            @click="setMinimizedCorrection(on)"
          >
            {{ $t(on ? "on" : "off") }}
          </Button>
        </ButtonGroup>
      </div>
      <Button
        size="sm"
        class="shrink-0 max-sm:order-1 max-sm:w-full"
        :disabled="!!unavailableReason"
        @click="back"
      >
        {{ $t("room_correction.minimized.back") }}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        class="shrink-0 max-sm:self-start"
        :aria-label="
          $t(
            session?.joined
              ? 'room_correction.minimized.hide'
              : 'room_correction.minimized.stop',
          )
        "
        :loading="session?.closing"
        @click="closeMinimizedSession"
      >
        <X v-if="!session?.closing" class="size-4" />
      </Button>
    </Alert>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watchEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useElementSize } from "@vueuse/core";
import { Armchair, X } from "@lucide/vue";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  closeMinimizedSession,
  minimizedSession as session,
  setMinimizedCorrection,
} from "@/composables/room-correction/useMinimizedSession";
import { useRoomCorrectionProfiles } from "@/composables/room-correction/useRoomCorrectionProfiles";
import { errorMessage } from "@/helpers/room_correction";
import { api } from "@/plugins/api";
import { PlaybackState } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";

const ADJUST_ROUTE = "adjustplayersound";
const HEIGHT_PROPERTY = "--bottom-banner-height";
const MARKER_ATTRIBUTE = "data-bottom-banner";

const route = useRoute();
const router = useRouter();
const banner = ref<HTMLElement>();
const { height } = useElementSize(banner, undefined, { box: "border-box" });

const shown = computed(() => !!session.value && route.name !== ADJUST_ROUTE);
const player = computed(() => api.players[session.value?.playerId ?? ""]);
const playerName = computed(
  () => player.value?.name ?? session.value?.playerId ?? "",
);
const title = computed(() =>
  $t("room_correction.minimized.title", [playerName.value]),
);
const preview = computed(
  () => session.value?.picked ?? session.value?.preview ?? null,
);
const correctionOn = computed(() => {
  if (preview.value === null || preview.value === "unknown") return null;
  return preview.value !== "off";
});
// why the player cannot play a correction as it is set up now, which leaves nothing to compare
const { setting } = useRoomCorrectionProfiles(
  () => session.value?.playerId ?? null,
);
const unavailableReason = computed(
  () => setting.value?.unavailable_reason ?? null,
);
const line = computed(() => {
  if (unavailableReason.value) {
    return errorMessage(unavailableReason.value, {
      player_id: session.value?.playerId,
    });
  }
  // the server starts the comparison itself once music plays
  if (player.value?.playback_state !== PlaybackState.PLAYING) {
    return $t("room_correction.minimized.not_playing", [playerName.value]);
  }
  if (session.value?.switching) {
    return $t("room_correction.result.listen.switching");
  }
  if (correctionOn.value) return $t("room_correction.minimized.on");
  if (preview.value === "unknown") {
    return $t("room_correction.result.listen.preview_blind");
  }
  return preview.value === "off"
    ? $t("room_correction.result.listen.preview_off")
    : $t("room_correction.minimized.idle");
});

// the page and the selection bar read this marker and height to stay clear of the banner
watchEffect(() => {
  if (!shown.value) {
    clearMarker();
    return;
  }
  document.documentElement.style.setProperty(
    HEIGHT_PROPERTY,
    `${Math.ceil(height.value)}px`,
  );
  document.documentElement.setAttribute(MARKER_ATTRIBUTE, "");
});

onBeforeUnmount(clearMarker);

function clearMarker() {
  document.documentElement.style.removeProperty(HEIGHT_PROPERTY);
  document.documentElement.removeAttribute(MARKER_ATTRIBUTE);
}

// the page takes the session out of the bar, which stays when unsaved changes hold the way back
function back() {
  const current = session.value;
  if (!current) return;
  void router.push({
    name: ADJUST_ROUTE,
    params: { playerId: current.playerId },
    query: current.joined
      ? { session: current.sessionId }
      : {
          resume: current.sessionId,
          ...(current.profileId ? { edit: current.profileId } : {}),
        },
  });
}
</script>
