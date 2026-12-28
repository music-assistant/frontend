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
              canShareChannels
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
              v-if="isOnlyChannelOfPlayer(channel)"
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
              @update:model-value="pickOption(channel, $event)"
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
                <!-- with every speaker on as many rows as it takes, a mistake is only corrected
                     through an empty one -->
                <SelectItem
                  v-if="canShareChannels && speakers[channel]"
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
          v-if="canShareChannels"
          data-testid="multi-channel-share-note"
          class="text-sm text-muted-foreground"
        >
          {{
            $t(
              canShareMoreThanTwo
                ? "settings.multi_channel.more_channels_note"
                : "settings.multi_channel.two_channels_note",
            )
          }}
        </p>
        <p
          v-for="misfit in misfits"
          :key="misfit.player_id"
          data-testid="multi-channel-misfit"
          class="text-sm"
        >
          {{
            $t("settings.multi_channel.channel_count_misfit", [
              getSpeakerName(misfit.player_id),
              misfit.picked,
              playableCounts.format(misfit.playable.map(String)),
            ])
          }}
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
import { useChannelSpeakers } from "@/composables/settings/players/useChannelSpeakers";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import {
  getLayoutChannelLabelKey,
  getSpeakerMembers,
  suggestMultiChannelName,
} from "@/helpers/multi_channel";
import {
  createMultiChannelPlayer,
  getOutputName,
} from "@/helpers/player_settings_actions";
import {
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

// a select takes no empty value, so the option that clears a row has one of its own
const NO_SPEAKER = "__none__";

const open = ref(false);
const creating = ref(false);
const playerId = ref("");
const playerName = ref("");
const protocol = ref<PlayerProtocolInfo>();
const name = ref("");
// a name the user typed is theirs; until then it follows the speakers picked
const nameEdited = ref(false);
let onCreated: MultiChannelPlayerDialogEvent["onCreated"];

const locale = useCanonicalLocale();
const { candidates, channelCounts, noSpeakers, load } =
  useCandidateSpeakers(playerId);
const {
  layouts,
  layout,
  channels,
  speakers,
  canShareChannels,
  canShareMoreThanTwo,
  misfits,
  reset,
  setLayout,
  pickSpeaker,
  clearChannel,
  swapChannels,
  isOnlyChannelOfPlayer,
  isTaken,
} = useChannelSpeakers(playerId, channelCounts);

const playableCounts = computed(
  () => new Intl.ListFormat(locale.value, { type: "disjunction" }),
);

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
  () =>
    !!members.value &&
    misfits.value.length === 0 &&
    !!name.value.trim() &&
    !creating.value,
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
  reset(evt.layouts);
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

function pickOption(channel: SpeakerChannel, option: unknown) {
  if (option === NO_SPEAKER) clearChannel(channel);
  else if (typeof option === "string") pickSpeaker(channel, option);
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
