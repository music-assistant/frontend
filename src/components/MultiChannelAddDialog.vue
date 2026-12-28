<template>
  <Dialog :open="open" @update:open="setOpen">
    <DialogContent class="sm:max-w-[480px]">
      <DialogHeader>
        <DialogTitle>
          {{ $t(`settings.multi_channel.add_${position}_title`) }}
        </DialogTitle>
        <DialogDescription>
          {{
            $t(`settings.multi_channel.add_${position}_description`, [
              playerName,
            ])
          }}
        </DialogDescription>
      </DialogHeader>
      <form id="multi-channel-add-form" class="space-y-4" @submit.prevent="add">
        <!-- a pair has a row for each channel; the title names a single one -->
        <div
          :class="{
            'grid grid-cols-[minmax(4rem,auto)_minmax(0,1fr)] items-center gap-x-3 gap-y-2':
              isPair,
          }"
        >
          <template v-for="channel in channels" :key="channel">
            <span v-if="isPair" class="text-sm font-medium">
              {{ getChannelsLabel([channel]) }}
            </span>
            <Select
              :model-value="speakers[channel]"
              :disabled="adding || candidates.length === 0"
              @update:model-value="pickSpeaker(channel, $event)"
            >
              <SelectTrigger
                class="w-full"
                data-testid="multi-channel-add-speaker"
                :aria-label="
                  isPair
                    ? getChannelsLabel([channel])
                    : $t('settings.multi_channel.pick_speaker')
                "
              >
                <SelectValue
                  :placeholder="$t('settings.multi_channel.pick_speaker')"
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="candidate in candidates"
                  :key="candidate.player_id"
                  :value="candidate.player_id"
                >
                  {{ candidate.name }}
                </SelectItem>
              </SelectContent>
            </Select>
          </template>
        </div>
        <p
          v-if="noSpeakers"
          data-testid="multi-channel-no-speakers"
          class="text-sm text-muted-foreground"
        >
          {{ $t("settings.multi_channel.no_speakers") }}
        </p>
        <p v-if="isPair" class="text-sm text-muted-foreground">
          {{ $t("settings.multi_channel.two_channels_note") }}
        </p>
        <p class="text-sm text-muted-foreground">
          {{ $t(noteKey, [outputName, playerName]) }}
        </p>
      </form>
      <DialogFooter>
        <Button variant="outline" :disabled="adding" @click="close">
          {{ $t("cancel") }}
        </Button>
        <Button
          type="submit"
          form="multi-channel-add-form"
          data-testid="multi-channel-add"
          :disabled="!canAdd"
          :loading="adding"
        >
          {{ $t("add") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCandidateSpeakers } from "@/composables/settings/players/useCandidateSpeakers";
import {
  assignChannelSpeaker,
  type ChannelSpeakers,
  getChannelsLabel,
  POSITION_CHANNELS,
  type SpeakerPosition,
} from "@/helpers/multi_channel";
import { addSpeakers, getOutputName } from "@/helpers/player_settings_actions";
import { api } from "@/plugins/api";
import type { SpeakerChannel } from "@/plugins/api/interfaces";
import { eventbus, type MultiChannelAddDialogEvent } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

const open = ref(false);
const adding = ref(false);
const playerId = ref("");
const playerName = ref("");
const provider = ref("");
const position = ref<SpeakerPosition>("subwoofer");
// the speaker picked for each channel of the position
const speakers = ref<ChannelSpeakers>({});
let onAdded: MultiChannelAddDialogEvent["onAdded"];

const { candidates, channelCounts, noSpeakers, load } =
  useCandidateSpeakers(playerId);

const outputName = computed(() =>
  getOutputName({
    domain: api.getProvider(provider.value)?.domain ?? provider.value,
  }),
);

const channels = computed(() => POSITION_CHANNELS[position.value]);

const isPair = computed(() => channels.value.length > 1);

const noteKey = computed(() =>
  position.value === "subwoofer"
    ? "settings.multi_channel.add_subwoofer_note"
    : "settings.multi_channel.add_speakers_note",
);

// false as well while a speaker picked went away meanwhile
const canAdd = computed(
  () =>
    !adding.value &&
    channels.value.every((channel) =>
      candidates.value.some(
        (candidate) => candidate.player_id === speakers.value[channel],
      ),
    ),
);

watch(open, (value) => {
  store.dialogActive = value;
});

const onDialogRequested = (evt: MultiChannelAddDialogEvent) => {
  position.value = evt.position;
  playerId.value = evt.playerId;
  playerName.value = evt.playerName;
  provider.value = evt.provider;
  onAdded = evt.onAdded;
  speakers.value = {};
  adding.value = false;
  open.value = true;
  void load(evt.provider);
};

onMounted(() => {
  eventbus.on("multiChannelAddDialog", onDialogRequested);
});

onBeforeUnmount(() => {
  // named so this drops only its own listener, not every listener for the event
  eventbus.off("multiChannelAddDialog", onDialogRequested);
  if (open.value) store.dialogActive = false;
});

function pickSpeaker(channel: SpeakerChannel, speaker: unknown) {
  if (typeof speaker !== "string") return;
  speakers.value = assignChannelSpeaker(
    speakers.value,
    channel,
    speaker,
    (id, shared) => !!channelCounts.value[id]?.includes(shared.length),
  );
}

async function add() {
  if (!canAdd.value) return;
  adding.value = true;
  try {
    const added = await addSpeakers(
      playerId.value,
      playerName.value,
      position.value,
      speakers.value,
    );
    // a speaker the server refuses keeps the dialog open to pick another one
    if (added) {
      close();
      onAdded?.();
    }
  } finally {
    adding.value = false;
  }
}

function setOpen(value: boolean) {
  if (!value && !adding.value) close();
}

function close() {
  open.value = false;
}
</script>
