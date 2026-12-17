<template>
  <ul class="grid gap-2 sm:grid-cols-2">
    <SendspinSyncSpeakerTile
      v-for="row in rows"
      :key="row.playerId"
      as="li"
      :player-id="row.playerId"
      :name="row.name"
    >
      <template #leading>
        <PlayerIcon
          :icon="api.players[row.playerId]?.icon"
          :size="18"
          class="shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </template>
      <template v-if="row.byHand" #status>
        <span class="inline-flex items-center gap-1">
          <Wrench class="size-3 shrink-0" aria-hidden="true" />
          {{ $t(`${KEYS}.manual.badge`) }}
        </span>
      </template>
      <template #trailing>
        <span
          v-if="row.figure === null"
          class="shrink-0 text-sm text-destructive"
        >
          {{ $t(`${KEYS}.results.unheard`) }}
        </span>
        <span v-else class="flex shrink-0 flex-col items-end text-right">
          <!-- The one number to act on leads. An amount to add to what the
               device already applies and a delay that is set outright mean
               opposite things, so each says which it is in words. -->
          <span class="text-base font-semibold whitespace-nowrap tabular-nums">
            {{ $t(row.figure.key, row.figure.values) }}
          </span>
          <span v-if="row.caption" class="text-xs text-muted-foreground">
            {{ $t(row.caption.key, row.caption.values) }}
          </span>
        </span>
      </template>
    </SendspinSyncSpeakerTile>
  </ul>
</template>

<script setup lang="ts">
import PlayerIcon from "@/components/PlayerIcon.vue";
import SendspinSyncSpeakerTile from "@/components/sendspin-sync/SendspinSyncSpeakerTile.vue";
import { api } from "@/plugins/api";
import { Wrench } from "@lucide/vue";

const KEYS = "providers.sendspin.calibration";

/** A string to translate, with what it has to fill in. */
interface Phrase {
  key: string;
  values: unknown[];
}

/** One speaker of the run, as the results list shows it. */
export interface ResultSpeakerRow {
  playerId: string;
  name: string;
  /** True when its delay has to be entered on the device by hand. */
  byHand: boolean;
  /** The number to act on, or null when the speaker was not heard. */
  figure: Phrase | null;
  /** What the number means, when it needs saying. */
  caption: Phrase | null;
}

defineProps<{ rows: ResultSpeakerRow[] }>();
</script>
