<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-200"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-200"
      leave-to-class="opacity-0"
    >
      <button
        v-if="store.showPlayersMenu"
        type="button"
        :class="[
          'modal-backdrop player-select-backdrop fixed inset-x-0 top-0 z-[997]',
          popoutFromFullscreen
            ? 'player-select-fullscreen-backdrop'
            : store.mobileLayout
              ? 'player-select-mobile-offset'
              : 'player-select-desktop-offset',
        ]"
        :aria-label="$t('close')"
        @click="setMenuOpen(false)"
      ></button>
    </Transition>
  </Teleport>

  <Popover :open="store.showPlayersMenu" @update:open="setMenuOpen">
    <PopoverAnchor :reference="popoutAnchor" />
    <!-- reka-ui generates the panel id and only mounts the panel while it is
         open, so the buttons that open it announce it with
         aria-haspopup/aria-expanded rather than aria-controls. It also names the
         panel after a PopoverTrigger, which this popout has no use for, so the
         panel carries its own label. -->
    <PopoverContent
      data-player-panel
      data-testid="player-select-sheet"
      :aria-label="$t('players')"
      side="top"
      :align="popoutFromFullscreen ? 'center' : 'end'"
      :side-offset="PLAYER_BAR_POPOUT_GAP"
      :collision-padding="PLAYER_BAR_POPOUT_COLLISION_PADDING"
      :class="[
        'player-bar-popout player-select-popover flex flex-col gap-0 overflow-hidden p-0',
        popoutFromFullscreen && 'player-select-popover-fullscreen',
        store.mobileLayout
          ? 'w-[calc(100vw-2*var(--player-bar-popout-inset-x)-var(--device-inset-left)-var(--device-inset-right))]'
          : 'w-[400px] max-w-[calc(100vw-2*var(--player-bar-popout-inset-x)-var(--device-inset-left)-var(--device-inset-right))]',
      ]"
      @keydown="handleSheetKeydown"
      @close-auto-focus="preventAutoFocus"
      @open-auto-focus="preventOnScreenKeyboardOnOpen"
      @interact-outside="handleSheetInteractOutside"
    >
      <PanelDragHandle @dismiss="setMenuOpen(false)" />
      <div
        data-panel-drag-region
        class="flex items-center justify-between gap-3 border-b px-4 pt-1 pb-3"
      >
        <div class="flex min-w-0 items-center gap-2">
          <h2 class="truncate text-lg font-semibold">{{ $t("players") }}</h2>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              variant="ghost"
              size="icon-sm"
              :aria-label="$t('tooltip.more_options')"
            >
              <EllipsisVertical class="size-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="z-[100001] min-w-[280px]">
            <DropdownMenuLabel>
              {{ $t("player_select.display_options") }}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              :model-value="showSelectedPlayerFirst"
              @select.prevent
              @update:model-value="
                setBooleanPreference(
                  PLAYER_SELECT_PREFERENCES.showSelectedPlayerFirst,
                  $event,
                )
              "
            >
              {{ $t("player_select.show_selected_player_first") }}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              :model-value="showActivePlayersFirst"
              @select.prevent
              @update:model-value="
                setBooleanPreference(
                  PLAYER_SELECT_PREFERENCES.showActivePlayersFirst,
                  $event,
                )
              "
            >
              {{ $t("player_select.show_active_players_first") }}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              :model-value="showGroupedPlayers"
              @select.prevent
              @update:model-value="
                setBooleanPreference(
                  PLAYER_SELECT_PREFERENCES.showGroupedPlayers,
                  $event,
                )
              "
            >
              {{ $t("player_select.list_grouped_players") }}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              :model-value="showGroupMemberNames"
              @select.prevent
              @update:model-value="
                setBooleanPreference(
                  PLAYER_SELECT_PREFERENCES.showGroupMemberNames,
                  $event,
                )
              "
            >
              {{ $t("player_select.show_grouped_players") }}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              :model-value="showVolumeForActivePlayersOnly"
              @select.prevent
              @update:model-value="
                setBooleanPreference(
                  PLAYER_SELECT_PREFERENCES.showVolumeForActivePlayersOnly,
                  $event,
                )
              "
            >
              {{ $t("player_select.active_player_volume_only") }}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              :model-value="offerMoveOrJoin"
              @select.prevent
              @update:model-value="
                setBooleanPreference(
                  PLAYER_SELECT_PREFERENCES.offerMoveOrJoin,
                  $event,
                )
              "
            >
              {{ $t("move_or_join.offer") }}
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <p class="sr-only">{{ $t("tooltip.select_player") }}</p>
      </div>

      <div
        ref="playerList"
        class="player-volume-scroller min-h-0 flex-1 overflow-y-auto pb-3"
      >
        <!-- keeps search controls above the cards scrolling underneath -->
        <div
          v-if="showSearch"
          class="bg-background sticky top-0 z-20 px-3 pt-3 pb-2"
        >
          <SearchInput
            v-model="playerSearchQuery"
            :placeholder="$t('search')"
            clearable
          />
        </div>

        <div class="space-y-2 px-3 pt-3">
          <WebPlayerPrompt
            v-if="webPlayerPromptVisible"
            :enabling="enablingWebPlayer"
            @enable="enableWebPlayer"
            @decline="declineWebPlayer"
          />
          <p
            v-if="filteredPlayers.length === 0"
            class="text-muted-foreground px-3 py-8 text-center text-sm"
          >
            {{ playerSearchQuery ? $t("no_content_filter") : $t("no_content") }}
          </p>
          <template v-for="player in filteredPlayers" :key="player.player_id">
            <h3
              v-if="panelHeaders.has(player.player_id)"
              class="text-muted-foreground px-2 pt-1 text-xs font-medium"
            >
              {{ $t(SECTION_TITLE_KEYS[panelHeaders.get(player.player_id)!]) }}
            </h3>
            <PlayerCard
              :id="player.player_id"
              :data-player-id="player.player_id"
              :player="player"
              :show-volume-control="showVolumeControl(player)"
              :show-menu-button="true"
              :show-child-volumes="
                expandedVolumePlayerIds.has(player.player_id)
              "
              :show-member-controls="
                expandedMemberPlayerIds.has(player.player_id)
              "
              :show-group-controls="!showsMoveArrow(player)"
              :show-disabled-group-control="true"
              :show-group-member-names="showGroupMemberNames"
              :stack-media-details="true"
              :allow-power-control="true"
              :group-control-expanded="
                expandedMemberPlayerIds.has(player.player_id)
              "
              :group-controls-id="getGroupControlsId(player.player_id)"
              :show-selected-indicator="true"
              @click="selectPlayer"
              @toggle-child-volumes="toggleChildVolumes"
              @toggle-member-controls="toggleMemberControls"
            >
              <template v-if="showsMoveArrow(player)" #play-action>
                <MoveHereButton
                  :label="moveHereLabel"
                  :hint="player.player_id === moveHereHintPlayerId"
                  @click="moveMusicHere(player)"
                />
              </template>
            </PlayerCard>
          </template>
        </div>
      </div>
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
import MoveHereButton from "@/components/MoveHereButton.vue";
import PanelDragHandle from "@/components/PanelDragHandle.vue";
import PlayerCard from "@/components/PlayerCard.vue";
import WebPlayerPrompt from "@/components/WebPlayerPrompt.vue";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { SearchInput } from "@/components/ui/search-input";
import {
  OFFER_MOVE_OR_JOIN_PREFERENCE,
  useMoveMusicHere,
  useOfferMoveOrJoin,
} from "@/composables/useMoveOrJoinOffer";
import {
  getPlayerSection,
  type PlayerSection,
  SHOW_GROUPED_PLAYERS_PREFERENCE,
  useOrderedPlayers,
  useShowGroupedPlayers,
} from "@/composables/useOrderedPlayers";
import { useUserPreferences } from "@/composables/userPreferences";
import { useWebPlayerPrompt } from "@/composables/useWebPlayerPrompt";
import { preventOnScreenKeyboardOnOpen } from "@/helpers/dialog_focus";
import {
  PLAYER_BAR_POPOUT_COLLISION_PADDING,
  PLAYER_BAR_POPOUT_GAP,
  fullscreenPlayerSelectAnchor,
  playerBarEndAnchor,
} from "@/helpers/player_bar";
import { getSectionHeaders } from "@/helpers/player_list_sections";
import { keepPlayerOrder } from "@/helpers/player_order";
import {
  canEditPlayerGroup,
  getGroupedWithPlayerId,
  getPlayerDisplayName,
  isBuiltinPlayer,
  isPlayerActive,
  isSelectablePlayer,
  resolvePlayer,
} from "@/helpers/players";
import { api } from "@/plugins/api";
import { PlayerType, Scope, type Player } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { companionMode } from "@/plugins/companion";
import { eventbus } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { webPlayer } from "@/plugins/web_player";
import { EllipsisVertical } from "@lucide/vue";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";

const SEARCH_PLAYER_THRESHOLD = 10;
// Stored instead of a built-in player id: those are unique per browser/app
// session, so they are meaningless on the next visit or on another device.
const BUILTIN_PLAYER_PREFERENCE = "<builtinplayer>";
const PLAYER_SELECT_PREFERENCES = {
  showVolumeForActivePlayersOnly: "playerSelect.showVolumeForActivePlayersOnly",
  showSelectedPlayerFirst: "playerSelect.showSelectedPlayerFirst",
  showActivePlayersFirst: "playerSelect.showActivePlayersFirst",
  showGroupMemberNames: "playerSelect.showGroupMemberNames",
  showGroupedPlayers: SHOW_GROUPED_PLAYERS_PREFERENCE,
  offerMoveOrJoin: OFFER_MOVE_OR_JOIN_PREFERENCE,
} as const;
const SECTION_TITLE_KEYS: Record<PlayerSection, string> = {
  active: "player_select.active_players",
  idle: "player_select.idle_players",
};

const playerSearchQuery = ref("");
const expandedVolumePlayerIds = reactive(new Set<string>());
const expandedMemberPlayerIds = reactive(new Set<string>());
const playerList = ref<HTMLElement>();
const { getPreference, setPreference } = useUserPreferences();
const showVolumeForActivePlayersOnly = getPreference<boolean>(
  PLAYER_SELECT_PREFERENCES.showVolumeForActivePlayersOnly,
  true,
);
const showSelectedPlayerFirst = getPreference<boolean>(
  PLAYER_SELECT_PREFERENCES.showSelectedPlayerFirst,
  true,
);
const showActivePlayersFirst = getPreference<boolean>(
  PLAYER_SELECT_PREFERENCES.showActivePlayersFirst,
  true,
);
const showGroupMemberNames = getPreference<boolean>(
  PLAYER_SELECT_PREFERENCES.showGroupMemberNames,
  true,
);
const showGroupedPlayers = useShowGroupedPlayers();
const offerMoveOrJoin = useOfferMoveOrJoin();
let menuTrigger: HTMLElement | null = null;
let lastInteractionWasKeyboard = false;
let restoreFocusOnClose = false;
let autoSelectedPlayerId: string | undefined;

// PlayerSelect is the only surface that lists needs_setup players (a click here
// launches the setup flow, see selectPlayer), to a role that may set them up.
// It also lists capture-only audio inputs (informational rows, so the device
// stays discoverable).
const playerOrderOptions = {
  allowNeedsSetup: () => authManager.hasScope(Scope.CONFIG_PLAYERS_WRITE),
  allowSources: true,
  selectedPlayerFirst: showSelectedPlayerFirst,
  activePlayersFirst: showActivePlayersFirst,
  includePausedAsActive: true,
};
const orderedPlayers = useOrderedPlayers(playerOrderOptions);
// the order is taken when the panel opens, so cards stay under the finger
// while players start, stop or get selected
const panelOrder = ref<string[]>([]);
const panelPlayers = computed(() =>
  keepPlayerOrder(orderedPlayers.value, panelOrder.value),
);
// taken along with the order, so a player keeps its section as well
const panelSections = ref(new Map<string, PlayerSection | undefined>());
const panelHeaders = computed(() =>
  getSectionHeaders(filteredPlayers.value, (playerId) =>
    panelSections.value.get(playerId),
  ),
);

const {
  label: moveHereLabel,
  hintPlayerId: moveHereHintPlayerId,
  canMoveHere,
  moveHere,
  showHint: showMoveHereHint,
  hideHint: hideMoveHereHint,
} = useMoveMusicHere();

const showSearch = computed(
  () => orderedPlayers.value.length > SEARCH_PLAYER_THRESHOLD,
);

const {
  visible: webPlayerPromptVisible,
  enabling: enablingWebPlayer,
  enable: enableWebPlayer,
  decline: declineWebPlayer,
  cancelSelect: cancelWebPlayerSelect,
} = useWebPlayerPrompt(activatePlayer);

// the fullscreen player covers the player bar, so the panel pops out of the
// player select button in there and stays on top of it
const popoutFromFullscreen = computed(() => store.showFullscreenPlayer);

const popoutAnchor = computed(() =>
  popoutFromFullscreen.value
    ? fullscreenPlayerSelectAnchor
    : playerBarEndAnchor,
);

const filteredPlayers = computed(() => {
  if (!showSearch.value) return panelPlayers.value;
  const query = playerSearchQuery.value.trim().toLocaleLowerCase();
  if (!query) return panelPlayers.value;
  return panelPlayers.value.filter((player) =>
    getPlayerDisplayName(player).toLocaleLowerCase().includes(query),
  );
});

watch(
  () => store.showPlayersMenu,
  (isOpen) => {
    if (isOpen) {
      restoreFocusOnClose = lastInteractionWasKeyboard;
      const activeElement = document.activeElement;
      menuTrigger =
        activeElement instanceof HTMLElement && activeElement !== document.body
          ? activeElement
          : null;
      takePanelOrder();
      expandActivePlayerGroupControls();
      void scrollSelectedPlayerIntoView();
      showMoveHereHint(panelPlayers.value);
      return;
    }
    resetPanelState();
    nextTick(() => {
      const focusTarget = menuTrigger?.isConnected
        ? menuTrigger
        : document.getElementById("player-select-button");
      if (restoreFocusOnClose) {
        focusTarget?.focus();
      } else {
        focusTarget?.blur();
      }
      menuTrigger = null;
    });
  },
);

watch([showSelectedPlayerFirst, showActivePlayersFirst], takePanelOrder);

watch(showSelectedPlayerFirst, (showFirst) => {
  if (!showFirst && store.showPlayersMenu) {
    void scrollSelectedPlayerIntoView();
  }
});

watch(showSearch, (isVisible) => {
  if (!isVisible) playerSearchQuery.value = "";
});

watch(
  () => store.activePlayerId,
  (playerId) => {
    if (!playerId) return;
    // only a deliberate choice is remembered: persisting the automatic pick
    // would overwrite the player the user actually selected earlier
    if (playerId === autoSelectedPlayerId) return;
    autoSelectedPlayerId = undefined;
    rememberPlayer(playerId);
  },
);

watch(
  () => api.players,
  () => checkDefaultPlayer(),
  { deep: true },
);

watch([() => webPlayer.player_id, () => store.companionPlayerId], () => {
  checkDefaultPlayer();
  preferBuiltinPlayer();
});

onMounted(() => {
  document.addEventListener("keydown", markKeyboardInteraction, true);
  document.addEventListener("pointerdown", markPointerInteraction, true);
  checkDefaultPlayer();
  if (store.showPlayersMenu) {
    takePanelOrder();
    void scrollSelectedPlayerIntoView();
  }
});

onBeforeUnmount(() => {
  document.removeEventListener("keydown", markKeyboardInteraction, true);
  document.removeEventListener("pointerdown", markPointerInteraction, true);
});

function setMenuOpen(isOpen: boolean) {
  store.showPlayersMenu = isOpen;
}

function handleSheetKeydown(event: KeyboardEvent) {
  event.stopPropagation();
  if (event.key === "Escape") setMenuOpen(false);
}

function handleSheetInteractOutside(event: Event) {
  const originalEvent = (event as CustomEvent<{ originalEvent?: Event }>).detail
    ?.originalEvent;
  const target = originalEvent?.target;
  if (
    store.dialogActive ||
    (target instanceof Element &&
      target.closest(
        "#player-select-button, [data-slot='dropdown-menu-content']",
      ))
  ) {
    event.preventDefault();
  }
}

function preventAutoFocus(event: Event) {
  event.preventDefault();
}

function setBooleanPreference(
  key: (typeof PLAYER_SELECT_PREFERENCES)[keyof typeof PLAYER_SELECT_PREFERENCES],
  value: boolean | "indeterminate",
) {
  if (typeof value === "boolean") void setPreference(key, value);
}

function markKeyboardInteraction() {
  lastInteractionWasKeyboard = true;
}

function markPointerInteraction() {
  lastInteractionWasKeyboard = false;
}

function selectPlayer(player: Player) {
  if (player.needs_setup) {
    // a player that still needs setup can't be selected; launch its setup flow instead
    eventbus.emit("setupFlowDialog", {
      kind: "player",
      playerId: player.player_id,
      onFlowEnded: (finished) => {
        if (finished && player.type !== PlayerType.SOURCE) {
          activatePlayer(player.player_id);
        }
      },
    });
    store.showPlayersMenu = false;
    return;
  }
  // an audio input can't be a playback target; its row is informational
  if (player.type === PlayerType.SOURCE) return;
  // a pick made while this device's own player starts up wins over it
  cancelWebPlayerSelect();
  activatePlayer(player.player_id);
  store.showPlayersMenu = false;
}

// the arrow takes the place of the group button as well: on an idle row that
// would start a new group around that row rather than join the music. A row
// with its member controls open keeps them.
function showsMoveArrow(player: Player) {
  return !expandedMemberPlayerIds.has(player.player_id) && canMoveHere(player);
}

function moveMusicHere(player: Player) {
  // a pick made while this device's own player starts up wins over it
  cancelWebPlayerSelect();
  moveHere(player);
  store.showPlayersMenu = false;
}

function activatePlayer(playerId: string) {
  // remember it here as well: picking the player that was already selected
  // automatically leaves store.activePlayerId untouched
  autoSelectedPlayerId = undefined;
  rememberPlayer(playerId);
  store.activePlayerId = playerId;
}

function showVolumeControl(player: Player) {
  return !showVolumeForActivePlayersOnly.value || isPlayerActive(player);
}

function toggleChildVolumes(player: Player) {
  const playerId = player.player_id;
  expandedMemberPlayerIds.delete(playerId);
  toggleExpandedPlayer(expandedVolumePlayerIds, playerId);
}

function toggleMemberControls(player: Player) {
  const playerId = player.player_id;
  expandedVolumePlayerIds.delete(playerId);
  toggleExpandedPlayer(expandedMemberPlayerIds, playerId);
}

function toggleExpandedPlayer(playerIds: Set<string>, playerId: string) {
  if (playerIds.has(playerId)) {
    playerIds.delete(playerId);
  } else {
    playerIds.add(playerId);
  }
}

/**
 * Open the group controls of the active player when the panel is opened from
 * the fullscreen player, where changing the group is the only reason to open it.
 */
function expandActivePlayerGroupControls() {
  const player = store.activePlayer;
  if (!popoutFromFullscreen.value || !player || !canEditPlayerGroup(player))
    return;
  expandedMemberPlayerIds.add(player.player_id);
}

function getGroupControlsId(playerId: string) {
  return `player-select-group-${encodeURIComponent(playerId)}`;
}

function resetPanelState() {
  hideMoveHereHint();
  playerSearchQuery.value = "";
  expandedVolumePlayerIds.clear();
  expandedMemberPlayerIds.clear();
}

function checkDefaultPlayer() {
  // dashboard viewers never pick players themselves; the hosting view pins one.
  if (authManager.isDashboardViewer()) return;
  if (store.activePlayer) return;
  const defaultPlayerId = selectDefaultPlayer();
  if (!defaultPlayerId) return;
  autoSelectedPlayerId = defaultPlayerId;
  store.activePlayerId = defaultPlayerId;
  // a built-in player id remembered before the placeholder existed only
  // resolves in the browser session that created it: store the placeholder
  if (getPreference<string>("activePlayerId").value === defaultPlayerId) {
    rememberPlayer(defaultPlayerId);
  }
}

/**
 * Hand an automatically picked player over to the built-in player of this
 * device, which only registers a moment after the app has started.
 */
function preferBuiltinPlayer() {
  // a display must never end up showing its own built-in player
  if (authManager.isDashboardViewer()) return;
  if (store.activePlayerId !== autoSelectedPlayerId) return;
  if (getPreference<string>("activePlayerId").value) return;
  const builtinPlayerId = selectBuiltinPlayer();
  if (!builtinPlayerId) return;
  autoSelectedPlayerId = builtinPlayerId;
  store.activePlayerId = builtinPlayerId;
}

function rememberPlayer(playerId: string) {
  // dashboard viewer preferences are shared by every dashboard session
  if (authManager.isDashboardViewer()) return;
  const player = api.players[playerId];
  if (!player) return;
  const rememberedPlayer = isBuiltinPlayer(player)
    ? BUILTIN_PLAYER_PREFERENCE
    : playerId;
  if (getPreference<string>("activePlayerId").value === rememberedPlayer)
    return;
  void setPreference("activePlayerId", rememberedPlayer);
}

function selectDefaultPlayer() {
  const lastPlayerId = getPreference<string>("activePlayerId").value;
  // both a remembered built-in player and a remembered player that is not known
  // (yet) register a moment after startup, so leave the selection empty until
  // they show up instead of settling for another player
  if (lastPlayerId === BUILTIN_PLAYER_PREFERENCE) {
    // a device without a built-in player has nothing to wait for
    if (hasBuiltinPlayer()) return selectBuiltinPlayer();
  } else if (lastPlayerId) {
    const lastPlayer = resolvePlayer(lastPlayerId);
    if (!lastPlayer) return;
    if (isSelectablePlayer(lastPlayer)) return lastPlayer.player_id;
  }
  const builtinPlayerId = selectBuiltinPlayer();
  if (builtinPlayerId) return builtinPlayerId;
  // playing on a grouped player can take it out of its group, so only the
  // user picks one
  const selectablePlayers = orderedPlayers.value.filter(
    (player) =>
      isSelectablePlayerId(player.player_id) && !getGroupedWithPlayerId(player),
  );
  return (selectablePlayers.find(isPlayerActive) ?? selectablePlayers[0])
    ?.player_id;
}

function selectBuiltinPlayer() {
  if (isSelectablePlayerId(webPlayer.player_id)) {
    return webPlayer.player_id;
  }
  if (isSelectablePlayerId(store.companionPlayerId)) {
    return store.companionPlayerId;
  }
}

/**
 * Whether this device brings a player of its own.
 */
function hasBuiltinPlayer() {
  return companionMode.value || webPlayer.enabled === true;
}

function isSelectablePlayerId(playerId: string | null | undefined) {
  return !!playerId && isSelectablePlayer(api.players[playerId]);
}

function takePanelOrder() {
  panelOrder.value = orderedPlayers.value.map((player) => player.player_id);
  panelSections.value = new Map(
    orderedPlayers.value.map((player) => [
      player.player_id,
      getPlayerSection(player, playerOrderOptions),
    ]),
  );
}

async function scrollSelectedPlayerIntoView() {
  if (showSelectedPlayerFirst.value || !store.showPlayersMenu) {
    return;
  }

  await nextTick();
  const activePlayerId = store.activePlayerId;
  if (!activePlayerId) return;

  const activePlayerElement = Array.from(
    playerList.value?.querySelectorAll<HTMLElement>("[data-player-id]") ?? [],
  ).find((element) => element.dataset.playerId === activePlayerId);
  activePlayerElement?.scrollIntoView?.({ block: "nearest" });
}
</script>

<style>
.player-select-desktop-offset {
  bottom: var(--bottom-bars-height) !important;
}

.player-select-mobile-offset {
  bottom: var(--mobile-navigation-height) !important;
}

/* the paired class outweighs the equally-!important z-index utility the popover
   component carries */
.player-bar-popout.player-select-popover {
  z-index: 998 !important;
}

/* the fullscreen player is a dialog at z-index 9000, so both the panel and its
   backdrop have to clear it; each rule pairs up its class to outweigh the
   utility it overrides */
.player-select-backdrop.player-select-fullscreen-backdrop {
  bottom: 0 !important;
  z-index: 9001 !important;
}

.player-bar-popout.player-select-popover.player-select-popover-fullscreen {
  z-index: 9002 !important;
}

/* the fullscreen player covers the mobile player bar, so this popout has no
   floating bar to stay clear of */
:root[data-player-bar-overlay]
  .player-bar-popout.player-select-popover-fullscreen {
  padding-bottom: 0 !important;
}
</style>
