<template>
  <Card
    v-hold="onHold"
    class="relative justify-center gap-0 rounded-lg p-2 shadow-none transition-colors"
    :class="{
      'border-primary bg-primary/15': player.player_id === store.activePlayerId,
      'ring-primary/50 ring-1':
        showSelectedIndicator && player.player_id === store.activePlayerId,
      'opacity-80':
        !stackMediaDetails &&
        !player.needs_setup &&
        player.playback_state === PlaybackState.IDLE,
      'opacity-60': !player.needs_setup && player.powered === false,
      'opacity-40': !player.available && !player.needs_setup,
    }"
    @click.capture="swallowClickAfterHold"
    @contextmenu.prevent.stop="openPlayerMenu"
    @touchstart.passive="onTouchStart"
  >
    <div class="flex min-w-0 items-center gap-1">
      <div class="relative flex min-w-0 flex-1">
        <button
          type="button"
          class="player-select-action focus-visible:ring-ring absolute inset-0 z-0 rounded-md text-left outline-none focus-visible:ring-2"
          :disabled="
            (!player.available && !player.needs_setup) || isInformationalSource
          "
          @click="emit('click', player)"
        >
          <span class="sr-only">
            {{
              player.needs_setup
                ? $t("configure_player")
                : isInformationalSource
                  ? $t("player_type.source")
                  : $t("tooltip.select_player")
            }}:
            {{ accessiblePlayerLabel }}
            <template v-if="player.needs_setup">
              . {{ setupReason ?? $t("settings.setup_required") }}
            </template>
            <template v-else-if="playerStatus">
              . {{ $t(playerStatus) }}
            </template>
          </span>
        </button>
        <div
          class="player-card-main pointer-events-none relative z-[1] flex min-w-0 flex-1 items-center gap-3"
        >
          <div
            class="bg-muted flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md"
          >
            <img
              v-if="artworkUrl"
              :src="artworkUrl"
              alt=""
              class="size-full object-cover"
              loading="lazy"
              @error="artworkFailed = true"
            />
            <PlayerIcon
              v-else
              :icon="player.icon"
              :grouped="
                isSpeakerPlayer(player) &&
                player.group_members.some(
                  (playerId) => playerId !== player.player_id,
                )
              "
              :size="24"
              class="opacity-80"
            />
          </div>

          <div class="min-w-0 flex-1 py-0.5">
            <PlayerCardTitle
              :player-name="getPlayerDisplayName(player)"
              :synced-count="cardSyncedCount"
              :selected="isSelectedPlayer"
            >
              <PlayerDeviceBadge v-if="isBuiltinPlayer(player)" />
            </PlayerCardTitle>
            <Badge
              v-if="player.needs_setup"
              variant="warning"
              class="mt-0.5 gap-1 text-[10px]"
            >
              <TriangleAlert class="size-3" />
              {{ setupReason ?? $t("settings.setup_required") }}
            </Badge>
            <p
              v-if="player.type === PlayerType.SOURCE"
              class="text-muted-foreground truncate text-xs"
            >
              {{ $t("player_type.source") }}
            </p>
            <p
              v-if="memberSummary"
              class="player-card-group-members text-muted-foreground truncate text-xs"
            >
              {{ memberSummary }}
            </p>
            <p
              v-if="groupedWithLabel"
              class="player-card-grouped-with text-muted-foreground truncate text-xs"
            >
              {{ groupedWithLabel }}
            </p>
            <div
              v-if="mediaSummary || (stackMediaDetails && isPlaying)"
              class="player-card-media-summary flex min-w-0 items-center gap-1.5 text-xs"
              :class="mediaSummaryClass"
            >
              <div
                v-if="isPlaying"
                class="player-playing-indicator shrink-0 [&_.bar]:h-3 [&_.bar]:w-0.5 [&_.now-playing-icon]:m-0 [&_.now-playing-icon]:h-3 [&_.now-playing-icon]:gap-0.5"
                role="img"
                :aria-label="$t('state.playing')"
              >
                <NowPlayingBadge
                  :show-badge="false"
                  :animated="stackMediaDetails"
                />
              </div>
              <span v-if="mediaSummary" class="truncate">
                {{ mediaSummary }}
              </span>
            </div>
            <p
              v-if="
                !stackMediaDetails && player.powered !== false && mediaByline
              "
              class="text-muted-foreground truncate text-xs"
            >
              {{ mediaByline }}
            </p>
          </div>
        </div>
      </div>

      <div class="player-card-actions flex shrink-0 items-center">
        <Button
          v-if="
            player.power_control !== PLAYER_CONTROL_NONE &&
            allowPowerControl &&
            !player.powered
          "
          variant="ghost"
          size="icon-sm"
          :disabled="!player.available"
          :aria-label="$t('tooltip.toggle_power')"
          @click.stop="api.playerCommandPowerToggle(player.player_id)"
        >
          <Power class="size-5" />
        </Button>

        <!-- a list may offer another action where play/pause sits -->
        <slot name="play-action" />
        <Button
          v-if="showPlayPause && !$slots['play-action']"
          variant="ghost"
          size="icon-sm"
          :disabled="
            !player.available || (playActionInProgress && !loadingShown)
          "
          :aria-label="$t(playButtonLabel)"
          @click.stop="playPause"
        >
          <template v-if="loadingShown">
            <CometSpinner class="absolute size-6" />
            <Square class="size-2.5" fill="currentColor" stroke-width="0" />
          </template>
          <Pause v-else-if="isPlaying" class="size-5" />
          <Play v-else class="size-5" />
        </Button>

        <Button
          v-if="showGroupControl"
          data-player-group-control
          variant="ghost"
          size="icon-sm"
          :disabled="!player.available || !canEditGroupMembers"
          :aria-label="`${$t('tooltip.group_members')}: ${groupMemberCount}`"
          :aria-controls="groupControlsExpanded ? groupControlsId : undefined"
          :aria-expanded="groupControlsExpanded"
          @click.stop="toggleMemberControls"
        >
          <PlayerGroupIcon
            :count="groupMemberCount"
            outset-count
            class="size-5"
          />
        </Button>

        <Button
          v-if="showMenuButton"
          variant="ghost"
          size="icon-sm"
          :class="{
            '-ml-1': showGroupControl || showPlayPause || $slots['play-action'],
          }"
          :disabled="menuDisabled"
          :aria-label="$t('tooltip.more_options')"
          @click.stop="openPlayerMenu"
        >
          <EllipsisVertical class="size-5" />
        </Button>
      </div>
    </div>

    <VolumeControl
      v-if="showVolumeControl || showMemberControls"
      :id="showMemberControls ? groupControlsId : undefined"
      :player="player"
      :show-member-controls="player.available && showMemberControls"
      :show-child-volumes="player.available && showChildVolumes"
      :show-volume-control="showVolumeControl && player.powered !== false"
      :allow-wheel="false"
      @toggle-child-volumes="emit('toggle-child-volumes', player)"
    />
  </Card>
</template>

<script setup lang="ts">
import NowPlayingBadge from "@/components/NowPlayingBadge.vue";
import PlayerCardTitle from "@/components/PlayerCardTitle.vue";
import PlayerDeviceBadge from "@/components/PlayerDeviceBadge.vue";
import PlayerGroupIcon from "@/components/PlayerGroupIcon.vue";
import PlayerIcon from "@/components/PlayerIcon.vue";
import VolumeControl from "@/components/VolumeControl.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CometSpinner } from "@/components/ui/spinner";
import { useActiveSource } from "@/composables/activeSource";
import {
  getEventPosition,
  useHoldToOpenMenu,
} from "@/composables/useHoldToOpenMenu";
import { useLoadingShown } from "@/composables/useLoadingShown";
import { usePlayActionInProgress } from "@/composables/usePlayActionInProgress";
import { getPlayerMenuItems } from "@/helpers/player_menu_items";
import { getSetupRequiredPlayerMenuItems } from "@/helpers/player_settings_actions";
import {
  canEditPlayerGroup,
  getGroupedWithLabel,
  getPlayerDisplayName,
  getPlayerGroupMemberCount,
  getPlayerSetupReason,
  getSyncedPlayerCount,
  isBuiltinPlayer,
  isSpeakerPlayer,
} from "@/helpers/players";
import { isQueueEnded } from "@/helpers/queue_position";
import { getMediaImageUrl } from "@/helpers/utils";
import api from "@/plugins/api";
import { resolvePlayerQueue } from "@/plugins/api/helpers";
import {
  PlaybackState,
  type Player,
  PLAYER_CONTROL_NONE,
  PlayerType,
  Scope,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { eventbus } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import {
  EllipsisVertical,
  Pause,
  Play,
  Power,
  Square,
  TriangleAlert,
} from "@lucide/vue";
import { computed, ref, toRef, watch } from "vue";

export interface Props {
  player: Player;
  showVolumeControl?: boolean;
  showMenuButton?: boolean;
  showChildVolumes?: boolean;
  showMemberControls?: boolean;
  showGroupControls?: boolean;
  showGroupMemberNames?: boolean;
  stackMediaDetails?: boolean;
  allowPowerControl?: boolean;
  showDisabledGroupControl?: boolean;
  groupControlExpanded?: boolean;
  groupControlsId?: string;
  showSelectedIndicator?: boolean;
}
const props = withDefaults(defineProps<Props>(), {
  groupControlsId: undefined,
});
const emit = defineEmits<{
  (event: "click", player: Player): void;
  (event: "toggle-child-volumes", player: Player): void;
  (event: "toggle-member-controls", player: Player, trigger: HTMLElement): void;
}>();

const artworkFailed = ref(false);
const { activeSource, canRestartSource } = useActiveSource(
  toRef(props, "player"),
);

const playerQueue = computed(() => resolvePlayerQueue(props.player));

const setupReason = computed(() => getPlayerSetupReason(props.player));

// a set-up audio input can't be selected for playback; its row only informs
const isInformationalSource = computed(
  () => props.player.type === PlayerType.SOURCE && !props.player.needs_setup,
);

// a player that still needs setup can't play yet, so its menu only sets it up
// and manages it, which takes a role that may change player settings
const menuDisabled = computed(() =>
  props.player.needs_setup
    ? !authManager.hasScope(Scope.CONFIG_PLAYERS_WRITE)
    : !props.player.available,
);

const artworkUrl = computed(() => {
  if (
    props.stackMediaDetails ||
    artworkFailed.value ||
    props.player.powered === false ||
    !props.player.current_media?.image_url ||
    (props.player.playback_state !== PlaybackState.PLAYING &&
      props.player.playback_state !== PlaybackState.PAUSED)
  ) {
    return undefined;
  }
  return getMediaImageUrl(props.player.current_media.image_url);
});

const mediaByline = computed(() =>
  [props.player.current_media?.artist, props.player.current_media?.album]
    .filter(Boolean)
    .join(" • "),
);

// panel cards show what is playing on one line under the player name, led by a
// moving icon; other cards show the title here and the byline below it
const mediaSummary = computed(() => {
  if (props.player.powered === false) return "";
  const title = props.player.current_media?.title;
  if (!props.stackMediaDetails) return title ?? "";
  return [title, mediaByline.value].filter(Boolean).join(" • ");
});

const isPlaying = computed(
  () =>
    props.player.powered !== false &&
    props.player.playback_state === PlaybackState.PLAYING,
);

const mediaSummaryClass = computed(() => {
  if (!props.stackMediaDetails) return "font-medium";
  return isPlaying.value ? "text-foreground" : "text-muted-foreground";
});

const isSelectedPlayer = computed(
  () =>
    props.showSelectedIndicator === true &&
    props.player.player_id === store.activePlayerId,
);

const canPlayPause = computed(
  () => activeSource.value?.can_play_pause === true || canRestartSource.value,
);

const playActionInProgress = usePlayActionInProgress(() => props.player);
const loadingShown = useLoadingShown(playActionInProgress);

// what still loads can be stopped, also while the source can't pause
const showPlayPause = computed(() => canPlayPause.value || loadingShown.value);

const playButtonLabel = computed(() => {
  if (loadingShown.value) return "stop_playback";
  return isPlaying.value ? "pause" : "play";
});

const playPause = () => {
  if (loadingShown.value) api.playerCommandStop(props.player.player_id);
  else api.playerCommandPlayPause(props.player.player_id);
};

const canEditGroupMembers = computed(
  () => props.showGroupControls && canEditPlayerGroup(props.player),
);
const showGroupControl = computed(
  () =>
    props.showGroupControls &&
    (canEditGroupMembers.value || props.showDisabledGroupControl === true),
);
const groupControlsExpanded = computed(
  () => props.groupControlExpanded ?? props.showMemberControls === true,
);

const groupMemberCount = computed(() =>
  getPlayerGroupMemberCount(props.player),
);

const groupMemberNames = computed(() => {
  if (!props.showGroupMemberNames) return [];

  return [...new Set(props.player.group_members)]
    .filter((playerId) => playerId !== props.player.player_id)
    .map((playerId) => api.players[playerId])
    .filter(
      (member): member is Player =>
        Boolean(member) &&
        (props.player.type === PlayerType.GROUP || member.available),
    )
    .map(getPlayerDisplayName);
});

const memberSummary = computed(() => groupMemberNames.value.join(" • "));

const groupedWithLabel = computed(() => getGroupedWithLabel(props.player));

const cardSyncedCount = computed(() => {
  const count = getSyncedPlayerCount(props.player);
  return count ? `+${count}` : "";
});

const accessiblePlayerLabel = computed(() =>
  [
    getPlayerDisplayName(props.player),
    groupedWithLabel.value,
    ...groupMemberNames.value,
    props.player.current_media?.title,
    mediaByline.value,
  ]
    .filter(Boolean)
    .join(". "),
);

const playerStatus = computed(() => {
  if (mediaByline.value) return undefined;
  if (isQueueEnded(playerQueue.value)) return "queue_ended";
  if (playerQueue.value?.items === 0) return "queue_empty";
  return undefined;
});

watch(
  () => props.player.current_media?.image_url,
  () => {
    artworkFailed.value = false;
  },
);

function openPlayerMenu(event: Event) {
  event.stopPropagation();
  if (menuDisabled.value) return;
  const position = getEventPosition(event);
  eventbus.emit("contextmenu", {
    items: props.player.needs_setup
      ? getSetupRequiredPlayerMenuItems(props.player)
      : getPlayerMenuItems(props.player, playerQueue.value, {
          context: "player",
        }),
    posX: position.x,
    posY: position.y,
  });
}

function toggleMemberControls(event: MouseEvent) {
  const trigger = event.currentTarget;
  if (trigger instanceof HTMLElement) {
    emit("toggle-member-controls", props.player, trigger);
  }
}

const { onHold, onTouchStart, swallowClickAfterHold } =
  useHoldToOpenMenu(openPlayerMenu);
</script>
