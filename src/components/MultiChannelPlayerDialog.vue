<template>
  <Dialog :open="open" @update:open="setOpen">
    <DialogContent
      class="flex max-h-[85dvh] flex-col gap-0 p-0 sm:max-w-[480px]"
    >
      <DialogHeader class="px-6 pt-6 pb-4">
        <DialogTitle>{{ $t("settings.multi_channel.make_title") }}</DialogTitle>
        <DialogDescription>
          {{
            $t(
              canShareRows
                ? "settings.multi_channel.make_description_shared"
                : "settings.multi_channel.make_description",
              [playerName],
            )
          }}
        </DialogDescription>
      </DialogHeader>
      <form
        id="multi-channel-player-form"
        class="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-1"
        @submit.prevent="create"
      >
        <MultiChannelLayoutChoice
          :model-value="layout"
          :layouts="layouts"
          :disabled="creating"
          @update:model-value="setLayout"
        />
        <!-- one row per channel; the swap button beside the first two swaps their speakers -->
        <div
          data-testid="multi-channel-channels"
          class="grid grid-cols-[minmax(4rem,auto)_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2"
        >
          <template v-for="(channel, index) in channels" :key="channel">
            <span class="col-start-1 text-sm font-medium">
              {{ $t(getLayoutChannelLabelKey(channels, channel)) }}
            </span>
            <div
              v-if="isOnlyRowOfThisSpeaker(channel)"
              data-testid="multi-channel-this-speaker"
              class="flex h-9 min-w-0 items-center rounded-md border bg-muted/40 px-3 text-sm"
            >
              <span class="truncate">
                {{ $t("settings.multi_channel.this_speaker", [playerName]) }}
              </span>
            </div>
            <Select
              v-else
              :model-value="speakers[channel]"
              :disabled="creating || candidates.length === 0"
              @update:model-value="pickSpeaker(channel, $event)"
            >
              <SelectTrigger
                class="w-full"
                data-testid="multi-channel-speaker"
                :aria-label="$t(getLayoutChannelLabelKey(channels, channel))"
              >
                <SelectValue
                  :placeholder="$t('settings.multi_channel.pick_speaker')"
                />
              </SelectTrigger>
              <SelectContent>
                <!-- with every speaker on two rows, a mistake is only corrected through an
                     empty one -->
                <SelectItem
                  v-if="canShareRows && speakers[channel]"
                  :value="NO_SPEAKER"
                  data-testid="multi-channel-clear-row"
                >
                  {{ $t("settings.multi_channel.no_speaker") }}
                </SelectItem>
                <!-- picking this speaker puts it on the row -->
                <SelectItem
                  :value="playerId"
                  :disabled="isTaken(playerId, channel)"
                >
                  {{ $t("settings.multi_channel.this_speaker", [playerName]) }}
                </SelectItem>
                <SelectItem
                  v-for="candidate in candidates"
                  :key="candidate.player_id"
                  :value="candidate.player_id"
                  :disabled="isTaken(candidate.player_id, channel)"
                >
                  {{ candidate.name }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Button
              v-if="index === 0"
              type="button"
              variant="ghost"
              size="icon"
              class="row-span-2"
              data-testid="multi-channel-swap"
              :disabled="creating"
              :aria-label="$t('settings.multi_channel.swap')"
              :title="$t('settings.multi_channel.swap')"
              @click="swapChannels"
            >
              <ArrowUpDown class="size-4" />
            </Button>
          </template>
        </div>
        <p
          v-if="noSpeakers"
          data-testid="multi-channel-no-speakers"
          class="text-sm text-muted-foreground"
        >
          {{ $t("settings.multi_channel.no_speakers") }}
        </p>
        <p
          v-if="canShareRows"
          data-testid="multi-channel-two-channels"
          class="text-sm text-muted-foreground"
        >
          {{ $t("settings.multi_channel.two_channels_note") }}
        </p>
        <div class="space-y-2">
          <Label for="multi-channel-name">
            {{ $t("settings.multi_channel.name") }}
          </Label>
          <Input
            id="multi-channel-name"
            :model-value="name"
            :disabled="creating"
            autocomplete="off"
            @update:model-value="setName"
          />
        </div>
        <p class="text-sm text-muted-foreground">
          {{ $t("settings.multi_channel.make_note", [outputName]) }}
        </p>
      </form>
      <DialogFooter class="px-6 pt-3 pb-6">
        <Button variant="outline" :disabled="creating" @click="close">
          {{ $t("cancel") }}
        </Button>
        <Button
          type="submit"
          form="multi-channel-player-form"
          data-testid="multi-channel-create"
          :disabled="!canCreate"
          :loading="creating"
        >
          {{ $t("create") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import MultiChannelLayoutChoice from "@/components/MultiChannelLayoutChoice.vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  canHoldChannels,
  changeChannelLayout,
  type ChannelSpeakers,
  getChannelsOf,
  getLayoutChannelLabelKey,
  getSpeakerMembers,
  hasWideLayout,
  isWideLayout,
  type MultiChannelLayouts,
  POSITION_CHANNELS,
  suggestMultiChannelName,
} from "@/helpers/multi_channel";
import {
  createMultiChannelPlayer,
  getOutputName,
} from "@/helpers/player_settings_actions";
import {
  type ChannelLayout,
  type PlayerProtocolInfo,
  SpeakerChannel,
} from "@/plugins/api/interfaces";
import {
  eventbus,
  type MultiChannelPlayerDialogEvent,
} from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { ArrowUpDown } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

// the server takes a speaker on more channels, but no device does yet
const MAX_SPEAKER_CHANNELS = 2;
// a select takes no empty value, so the option that clears a row has one of its own
const NO_SPEAKER = "__none__";

const open = ref(false);
const creating = ref(false);
const playerId = ref("");
const playerName = ref("");
const protocol = ref<PlayerProtocolInfo>();
// the layouts the server offers, in its order, and the one picked
const layouts = ref<MultiChannelLayouts>({});
const layout = ref<ChannelLayout>();
// the speaker on each channel; the one the dialog opened for always has one
const speakers = ref<ChannelSpeakers>({});
const name = ref("");
// a name the user typed is theirs; until then it follows the speakers picked
const nameEdited = ref(false);
let onCreated: MultiChannelPlayerDialogEvent["onCreated"];

const { candidates, noSpeakers, load } = useCandidateSpeakers(playerId);

const channels = computed(() =>
  layout.value ? (layouts.value[layout.value] ?? []) : [],
);

// whether a speaker can be on two rows of the layout picked
const canShareRows = computed(() => canPlayTogether(POSITION_CHANNELS.front));

// the channels of each speaker by the player id, once every channel has one that can join
const members = computed(() => {
  const complete =
    channels.value.length > 0 &&
    channels.value.every(
      (channel) => getSpeakerName(speakers.value[channel]) !== undefined,
    );
  return complete ? getSpeakerMembers(speakers.value) : undefined;
});

// the speakers that play the music name the player, once they are all picked
const suggestedName = computed(() => {
  const names = channels.value
    .filter((channel) => channel !== SpeakerChannel.LFE)
    .map((channel) => getSpeakerName(speakers.value[channel]));
  return names.every((value) => value !== undefined)
    ? suggestMultiChannelName(...(names as string[]))
    : undefined;
});

const outputName = computed(() =>
  protocol.value ? getOutputName(protocol.value) : "",
);

const canCreate = computed(
  () => !!members.value && !!name.value.trim() && !creating.value,
);

watch(open, (value) => {
  store.dialogActive = value;
});

watch(suggestedName, (value) => {
  if (value !== undefined && !nameEdited.value) name.value = value;
});

const onDialogRequested = (evt: MultiChannelPlayerDialogEvent) => {
  playerId.value = evt.playerId;
  playerName.value = evt.playerName;
  protocol.value = evt.protocol;
  onCreated = evt.onCreated;
  layouts.value = evt.layouts;
  // the dialog opens on the first layout, with this speaker on its first channel
  layout.value = Object.keys(evt.layouts)[0] as ChannelLayout | undefined;
  speakers.value = changeChannelLayout({}, channels.value, evt.playerId);
  name.value = "";
  nameEdited.value = false;
  creating.value = false;
  open.value = true;
  void load(evt.protocol.provider);
};

onMounted(() => {
  eventbus.on("multiChannelPlayerDialog", onDialogRequested);
});

onBeforeUnmount(() => {
  // named so this drops only its own listener, not every listener for the event
  eventbus.off("multiChannelPlayerDialog", onDialogRequested);
  if (open.value) store.dialogActive = false;
});

// undefined as well for a speaker that went away after it was picked
function getSpeakerName(speaker: string | undefined): string | undefined {
  if (speaker === playerId.value) return playerName.value;
  return candidates.value.find((candidate) => candidate.player_id === speaker)
    ?.name;
}

function setLayout(value: ChannelLayout | undefined) {
  layout.value = value;
  speakers.value = changeChannelLayout(
    speakers.value,
    channels.value,
    playerId.value,
    canPlayTogether,
  );
}

function pickSpeaker(channel: SpeakerChannel, speaker: unknown) {
  if (typeof speaker !== "string") return;
  if (speaker === NO_SPEAKER) {
    speakers.value = { ...speakers.value, [channel]: undefined };
    return;
  }
  speakers.value = assignChannelSpeaker(
    speakers.value,
    channel,
    speaker,
    canPlayTogether,
  );
}

function canPlayTogether(shared: readonly SpeakerChannel[]): boolean {
  return (
    // not offered by a server whose layouts end at 2.1
    hasWideLayout(layouts.value) &&
    !!layout.value &&
    shared.length <= MAX_SPEAKER_CHANNELS &&
    canHoldChannels(layout.value, shared)
  );
}

// this speaker always has a row: one that is its only one can not go to another speaker
function isOnlyRowOfThisSpeaker(channel: SpeakerChannel): boolean {
  return (
    speakers.value[channel] === playerId.value &&
    getChannelsOf(speakers.value, playerId.value).length === 1
  );
}

// whether a speaker of a wide layout plays as many other channels as it can
function isTaken(speaker: string, channel: SpeakerChannel): boolean {
  if (!layout.value || !isWideLayout(layout.value)) return false;
  const others = getChannelsOf(speakers.value, speaker).filter(
    (other) => other !== channel,
  );
  return others.length >= MAX_SPEAKER_CHANNELS;
}

function swapChannels() {
  const [first, second] = channels.value;
  speakers.value = {
    ...speakers.value,
    [first]: speakers.value[second],
    [second]: speakers.value[first],
  };
}

function setName(value: string | number) {
  name.value = String(value);
  nameEdited.value = true;
}

async function create() {
  if (!canCreate.value || !members.value || !protocol.value) return;
  creating.value = true;
  try {
    const player = await createMultiChannelPlayer(
      protocol.value.provider,
      name.value.trim(),
      members.value,
    );
    // a player the server refuses keeps the dialog open to change the choice
    if (player) {
      close();
      onCreated?.(player.player_id);
    }
  } finally {
    creating.value = false;
  }
}

function setOpen(value: boolean) {
  if (!value && !creating.value) close();
}

function close() {
  open.value = false;
}
</script>
