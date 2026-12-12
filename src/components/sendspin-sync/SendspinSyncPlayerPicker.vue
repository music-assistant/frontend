<template>
  <Card class="gap-4">
    <CardHeader>
      <CardTitle>{{ $t(`${KEYS}.pick.title`) }}</CardTitle>
      <CardDescription v-if="players.length">
        {{ $t(`${KEYS}.pick.intro`) }}
      </CardDescription>
      <CardAction v-if="pickable.length">
        <Button
          variant="ghost"
          size="sm"
          class="text-primary max-sm:h-11"
          :disabled="disabled || starting"
          @click="toggleAll"
        >
          {{ $t(`${KEYS}.pick.${allPicked ? "clear" : "select_all"}`) }}
        </Button>
      </CardAction>
    </CardHeader>

    <CardContent class="flex flex-col gap-4">
      <!-- Said before anything is touched: the house goes quiet, and whoever
           else is listening deserves to hear that from the person doing it. -->
      <ul v-if="players.length" class="grid list-none gap-2 sm:grid-cols-3">
        <li
          v-for="card in HOW_CARDS"
          :key="card.key"
          class="rounded-(--radius-xl) bg-muted/50 px-3 py-2.5"
          :data-testid="card.testId"
        >
          <span class="flex items-center gap-1.5 text-sm font-semibold">
            <component
              :is="card.icon"
              class="size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            {{ $t(`${KEYS}.pick.how.${card.key}.title`) }}
          </span>
          <span class="block text-xs text-muted-foreground">
            {{ $t(`${KEYS}.pick.how.${card.key}.description`) }}
          </span>
        </li>
      </ul>

      <Empty
        v-if="!players.length"
        class="rounded-(--radius-xl) border"
        data-testid="sendspin-sync-empty"
      >
        <EmptyMedia variant="icon">
          <Speaker />
        </EmptyMedia>
        <EmptyTitle>{{ $t(`${KEYS}.pick.none.title`) }}</EmptyTitle>
        <EmptyDescription>
          {{ $t(`${KEYS}.pick.none.description`) }}
        </EmptyDescription>
        <EmptyContent>
          <Button variant="outline" as-child>
            <RouterLink :to="{ name: 'playersettings' }">
              {{ $t(`${KEYS}.pick.none.action`) }}
            </RouterLink>
          </Button>
        </EmptyContent>
      </Empty>

      <FieldSet v-else>
        <FieldLegend variant="label" class="sr-only">
          {{ $t(`${KEYS}.pick.legend`) }}
        </FieldLegend>
        <div class="grid gap-2 sm:grid-cols-2">
          <!-- The for/id pair is what names the checkbox: it reads the text of
               the label pointing at it, so a busy speaker is announced with its
               status line. An aria-label here would replace that, not add to it. -->
          <SendspinSyncSpeakerTile
            v-for="player in players"
            :key="player.player_id"
            as="label"
            :for="`sendspin-sync-${player.player_id}`"
            :player-id="player.player_id"
            :name="player.name"
            :tone="selected.includes(player.player_id) ? 'active' : 'neutral'"
            :dimmed="player.silent"
            :class="
              disabled || player.silent
                ? 'cursor-not-allowed'
                : 'cursor-pointer hover:bg-accent/50'
            "
          >
            <template #leading>
              <Checkbox
                :id="`sendspin-sync-${player.player_id}`"
                :model-value="selected.includes(player.player_id)"
                :disabled="disabled || player.silent"
                class="size-5 border-2 border-muted-foreground/70 bg-background/70 shadow-sm"
                @update:model-value="toggle(player.player_id, $event)"
              />
              <PlayerIcon
                :icon="apiPlayer(player.player_id)?.icon"
                :size="18"
                class="shrink-0 text-muted-foreground"
              />
            </template>
            <template v-if="statusOf(player).length" #status>
              <template v-for="(item, index) in statusOf(player)" :key="item">
                <span v-if="index" aria-hidden="true">·</span>
                <span class="inline-flex items-center gap-1">
                  <span
                    v-if="item === 'busy'"
                    class="size-1.5 shrink-0 rounded-full bg-warning"
                    aria-hidden="true"
                  ></span>
                  <component
                    :is="STATUS_ICON[item]"
                    v-else
                    class="size-3 shrink-0"
                    aria-hidden="true"
                  />
                  {{ $t(STATUS_KEY[item]) }}
                </span>
              </template>
            </template>
          </SendspinSyncSpeakerTile>
        </div>
      </FieldSet>

      <!-- The status line on its own only names the case; this says why it is
           still worth ticking those speakers rather than skipping them. -->
      <p v-if="anyManual" class="text-xs text-muted-foreground">
        {{ $t(`${KEYS}.pick.manual`) }}
      </p>

      <!-- Taking a speaker off the user's own music is worth saying out loud
           before it happens, not after. -->
      <Alert v-if="busySelected.length" variant="warning">
        <TriangleAlert class="h-4 w-4" aria-hidden="true" />
        <AlertTitle>{{ $t(`${KEYS}.pick.takeover.title`) }}</AlertTitle>
        <AlertDescription>
          {{
            $t(`${KEYS}.pick.takeover.description`, [
              busySelected.map((player) => player.name).join(", "),
            ])
          }}
        </AlertDescription>
      </Alert>
    </CardContent>

    <CardFooter
      v-if="players.length"
      class="flex-col items-stretch gap-3 border-t sm:flex-row sm:items-center"
    >
      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium">
          {{
            selected.length < 2
              ? $t(`${KEYS}.pick.minimum`)
              : $t(`${KEYS}.pick.picked`, selected.length, {
                  named: { count: selected.length },
                })
          }}
        </p>
        <!-- How much of the result will have to be entered by hand, before the
             walk rather than after it. -->
        <p v-if="manualSelected.length" class="text-xs text-muted-foreground">
          {{
            manualSelected.length === selected.length
              ? $t(`${KEYS}.pick.all_manual`)
              : $t(`${KEYS}.pick.some_manual`, [
                  selected.length - manualSelected.length,
                  selected.length,
                ])
          }}
        </p>
        <p v-if="!blocked" class="text-xs text-muted-foreground">
          {{ $t(`${KEYS}.pick.microphone`) }}
        </p>
      </div>
      <Button
        class="w-full sm:w-auto"
        :disabled="disabled || blocked || starting || selected.length < 2"
        @click="emit('start', busySelected.length > 0)"
      >
        <Spinner v-if="starting" class="size-4" aria-hidden="true" />
        <Play v-else class="size-4" aria-hidden="true" />
        {{
          busySelected.length
            ? $t(`${KEYS}.pick.start_takeover`)
            : $t(`${KEYS}.pick.start`)
        }}
      </Button>
    </CardFooter>
  </Card>
</template>

<script setup lang="ts">
import PlayerIcon from "@/components/PlayerIcon.vue";
import SendspinSyncSpeakerTile from "@/components/sendspin-sync/SendspinSyncSpeakerTile.vue";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/plugins/api";
import type { CalibrationPlayer, Player } from "@/plugins/api/interfaces";
import {
  ListChecks,
  Play,
  Speaker,
  Timer,
  TriangleAlert,
  VolumeX,
  Wrench,
} from "@lucide/vue";
import { computed, type Component } from "vue";

const KEYS = "providers.sendspin.calibration";

/** What the user should know before picking, one card each. */
const HOW_CARDS: { key: string; icon: Component; testId?: string }[] = [
  // Delays are set against the earliest speaker of a run, so a later run over
  // only some of these moves them away from the rest.
  { key: "together", icon: ListChecks, testId: "sendspin-sync-one-run" },
  { key: "visit", icon: Timer },
  { key: "quiet", icon: VolumeX },
];

/** A fact about a speaker that its status line names. */
type Status = "busy" | "manual" | "silent";

const STATUS_KEY: Record<Status, string> = {
  busy: `${KEYS}.pick.busy`,
  manual: `${KEYS}.manual.badge`,
  silent: `${KEYS}.pick.silent_row`,
};

const STATUS_ICON: Record<Exclude<Status, "busy">, Component> = {
  manual: Wrench,
  silent: VolumeX,
};

function apiPlayer(playerId: string): Player | undefined {
  return api.players[playerId];
}

const {
  players,
  selected,
  disabled,
  blocked = false,
  starting = false,
} = defineProps<{
  players: CalibrationPlayer[];
  selected: string[];
  disabled: boolean;
  /** True when this browser cannot open a microphone at all, so nothing can start. */
  blocked?: boolean;
  /** True while a start is under way, the microphone prompt included. */
  starting?: boolean;
}>();

const emit = defineEmits<{
  "update:selected": [playerIds: string[]];
  /** The boolean says whether starting means taking a busy speaker over. */
  start: [force: boolean];
}>();

const busySelected = computed(() =>
  players.filter(
    (player) => player.busy && selected.includes(player.player_id),
  ),
);

const anyManual = computed(() => players.some((player) => !player.adjustable));

/** The speakers Select all picks: every one the server would accept. */
const pickable = computed(() =>
  players.filter((player) => !player.silent).map((player) => player.player_id),
);

const allPicked = computed(
  () =>
    pickable.value.length > 0 &&
    pickable.value.every((playerId) => selected.includes(playerId)),
);

/** The picked speakers whose result will come back as an amount to enter by hand. */
const manualSelected = computed(() =>
  players.filter(
    (player) => !player.adjustable && selected.includes(player.player_id),
  ),
);

/**
 * Add or remove one speaker, keeping the order the user picked them in.
 *
 * Ticking appends rather than re-sorting, so the walk lists the speakers in a
 * stable order the user chose. Which one is walked first is decided there, not
 * here.
 */
function toggle(playerId: string, checked: boolean | "indeterminate"): void {
  emit(
    "update:selected",
    checked === true
      ? [...selected, playerId]
      : selected.filter((id) => id !== playerId),
  );
}

/** Pick every pickable speaker after the ones already picked, or clear them all. */
function toggleAll(): void {
  emit(
    "update:selected",
    allPicked.value
      ? []
      : [
          ...selected,
          ...pickable.value.filter((playerId) => !selected.includes(playerId)),
        ],
  );
}

/** What the status line under a speaker's name says, in the order it says it. */
function statusOf(player: CalibrationPlayer): Status[] {
  const status: Status[] = [];
  // What the speaker is before what it happens to be doing, so the line does
  // not reorder as playback starts and stops.
  if (!player.adjustable) status.push("manual");
  if (player.busy) status.push("busy");
  // The server refuses a speaker nobody could hear, so it is said here, where
  // turning it up is one step away, and not after the start has failed.
  if (player.silent) status.push("silent");
  return status;
}
</script>
