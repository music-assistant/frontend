<template>
  <div v-if="candidateSections.length > 0">
    <Separator v-if="showSeparator" class="my-2" />
    <section
      v-for="section in candidateSections"
      :key="section.type"
      class="player-group-section"
    >
      <p class="text-muted-foreground px-2 pt-1 pb-1 text-xs font-medium">
        {{ section.translateLabel ? $t(section.label) : section.label }}
      </p>
      <div class="space-y-1">
        <PlayerGroupMemberRow
          v-for="candidate in section.players"
          :key="candidate.player_id"
          :player="candidate"
          :checkbox-id="getCheckboxId(candidate)"
          :model-value="isGroupMember(candidate)"
          :disabled="isRequiredMember(candidate)"
          @update:model-value="updateGroupMember(candidate.player_id, $event)"
        />
      </div>
    </section>
  </div>
</template>

<script lang="ts">
// by group, and shared by every picker: one that opens again waits for what
// the picker before it sent
const memberUpdatesInFlight = new Map<string, Promise<void>>();
</script>

<script setup lang="ts">
import PlayerGroupMemberRow from "@/components/PlayerGroupMemberRow.vue";
import { Separator } from "@/components/ui/separator";
import {
  canAddGroupMember,
  type PlayerGroupFilter,
} from "@/helpers/player_group";
import { passSelectionToRemainingMembers } from "@/helpers/player_group_playback";
import { playerSectionOf, playerSections } from "@/helpers/player_sections";
import { getPlayerDisplayName } from "@/helpers/players";
import { api } from "@/plugins/api";
import {
  type Player,
  PlayerFeature,
  PlayerType,
} from "@/plugins/api/interfaces";
import { computed, onUnmounted, ref } from "vue";

interface CandidateSection {
  type: string;
  label: string;
  translateLabel: boolean;
  players: Player[];
}

const props = withDefaults(
  defineProps<{
    player: Player;
    members: Player[];
    filter?: PlayerGroupFilter;
    groupHeading?: string;
    showSeparator?: boolean;
  }>(),
  {
    filter: "all",
    groupHeading: undefined,
    showSeparator: true,
  },
);

const playersToAdd = ref<string[]>([]);
const playersToRemove = ref<string[]>([]);
let timeoutId: ReturnType<typeof setTimeout> | undefined;

onUnmounted(flushPendingMemberUpdate);

const candidates = computed(() => {
  const players = [...props.members];
  const playerIds = new Set(players.map((player) => player.player_id));
  if (!props.player.supported_features.includes(PlayerFeature.SET_MEMBERS)) {
    return sortPlayers(players);
  }

  for (const player of Object.values(api.players)) {
    if (
      playerIds.has(player.player_id) ||
      !canAddGroupMember(props.player, player)
    ) {
      continue;
    }
    players.push(player);
    playerIds.add(player.player_id);
  }

  return sortPlayers(players);
});

const candidateSections = computed(() => {
  const groupedPlayers = props.groupHeading
    ? candidates.value.filter(isGroupMember)
    : [];
  const filteredCandidates = candidates.value.filter(matchesFilter);
  const availableCandidates = props.groupHeading
    ? filteredCandidates.filter((player) => !isGroupMember(player))
    : filteredCandidates;
  const sections: CandidateSection[] = playerSections(
    availableCandidates,
    (player) => player.type,
  ).map(({ key, label, items }) => ({
    type: key,
    label,
    translateLabel: true,
    players: items,
  }));
  if (groupedPlayers.length > 0) {
    sections.unshift({
      type: "group",
      label: props.groupHeading ?? getPlayerDisplayName(props.player),
      translateLabel: false,
      players: groupedPlayers,
    });
  }
  return sections;
});

function getCheckboxId(player: Player) {
  return `group-member-${props.player.player_id}-${player.player_id}`;
}

function isGroupMember(player: Player) {
  return (
    player.player_id === props.player.player_id ||
    props.player.group_members.includes(player.player_id)
  );
}

function isRequiredMember(player: Player) {
  if (
    player.player_id === props.player.player_id &&
    props.members.length <= 1
  ) {
    return true;
  }
  return (
    props.player.static_group_members.includes(player.player_id) &&
    isGroupMember(player)
  );
}

function matchesFilter(player: Player) {
  return (
    props.filter === "all" || playerSectionOf(player.type) === props.filter
  );
}

function sortPlayers(players: Player[]) {
  return players.sort((left, right) =>
    getPlayerDisplayName(left).localeCompare(
      getPlayerDisplayName(right),
      undefined,
      {
        sensitivity: "base",
      },
    ),
  );
}

function updateGroupMember(playerId: string, selected: boolean) {
  if (!selected && playerId === props.player.player_id) {
    passSelectionToRemainingMembers(props.player);
    removeLeader();
    return;
  }
  applyGroupMemberUpdate(playerId, selected);
}

// sent at once, as a selected leader passes the selection on right away, and
// apart from what is pending: the server leaves out what the same command adds
function removeLeader() {
  flushPendingMemberUpdate();
  applyGroupMemberUpdate(props.player.player_id, false);
  flushPendingMemberUpdate();
}

function applyGroupMemberUpdate(playerId: string, selected: boolean) {
  const parentPlayerId = props.player.player_id;

  if (selected) {
    playersToRemove.value = playersToRemove.value.filter(
      (id) => id !== playerId,
    );
    if (!playersToAdd.value.includes(playerId)) {
      playersToAdd.value.push(playerId);
    }
    if (!api.players[parentPlayerId].group_members.includes(playerId)) {
      api.players[parentPlayerId].group_members.push(playerId);
    }
  } else {
    playersToAdd.value = playersToAdd.value.filter((id) => id !== playerId);
    if (!playersToRemove.value.includes(playerId)) {
      playersToRemove.value.push(playerId);
    }
    const remainingPlayerIds = api.players[parentPlayerId].group_members.filter(
      (id) => id !== playerId,
    );
    api.players[parentPlayerId].group_members =
      props.player.type !== PlayerType.GROUP &&
      remainingPlayerIds.length === 1 &&
      remainingPlayerIds[0] === parentPlayerId
        ? []
        : remainingPlayerIds;
  }

  scheduleMemberUpdate();
}

function scheduleMemberUpdate() {
  if (timeoutId) clearTimeout(timeoutId);
  if (playersToAdd.value.length === 0 && playersToRemove.value.length === 0) {
    return;
  }

  timeoutId = setTimeout(sendMemberUpdate, 500);
}

function sendMemberUpdate() {
  const targetPlayerId = props.player.player_id;
  const playerIdsToAdd = [...playersToAdd.value];
  const playerIdsToRemove = [...playersToRemove.value];
  playersToAdd.value = [];
  playersToRemove.value = [];
  timeoutId = undefined;

  const send = () =>
    api
      .playerCommandSetMembers(
        targetPlayerId,
        playerIdsToAdd.length ? playerIdsToAdd : undefined,
        playerIdsToRemove.length ? playerIdsToRemove : undefined,
      )
      .catch(restorePlayer);
  // one at a time: the server may apply two updates that overlap in either order
  const inFlight = memberUpdatesInFlight.get(targetPlayerId);
  const sent = inFlight ? inFlight.then(send, send) : send();
  memberUpdatesInFlight.set(targetPlayerId, sent);
  void sent.finally(() => {
    if (memberUpdatesInFlight.get(targetPlayerId) === sent) {
      memberUpdatesInFlight.delete(targetPlayerId);
    }
  });
}

function flushPendingMemberUpdate() {
  if (!timeoutId) return;
  clearTimeout(timeoutId);
  sendMemberUpdate();
}

async function restorePlayer() {
  const restoredPlayer = await api.getPlayer(props.player.player_id);
  for (const playerId of playersToAdd.value) {
    if (!restoredPlayer.group_members.includes(playerId)) {
      restoredPlayer.group_members.push(playerId);
    }
  }
  restoredPlayer.group_members = restoredPlayer.group_members.filter(
    (playerId) => !playersToRemove.value.includes(playerId),
  );
  api.players[props.player.player_id] = restoredPlayer;
}
</script>
