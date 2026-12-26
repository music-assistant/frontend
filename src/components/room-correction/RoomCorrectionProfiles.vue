<template>
  <section class="p-6 max-md:px-3 max-md:py-4">
    <SettingsHeaderCard
      :icon="Armchair"
      :title="$t('room_correction.title')"
      :description="playerName"
      :badge="$t('settings.stage.options.experimental')"
      hide-menu
    >
      <div class="grid gap-2 text-muted-foreground">
        <p class="text-sm">{{ $t("room_correction.profiles.about") }}</p>
        <p class="text-xs">
          {{ $t("room_correction.profiles.experimental") }}
        </p>
      </div>
    </SettingsHeaderCard>
    <div class="grid gap-4 md:gap-6">
      <Alert
        v-if="unavailableReason"
        variant="warning"
        data-testid="room-correction-unavailable"
      >
        <TriangleAlert />
        <AlertDescription>{{
          errorMessage(unavailableReason, { player_id: playerId })
        }}</AlertDescription>
      </Alert>
      <Card v-if="leftover" class="px-5 py-5 max-sm:px-4 max-sm:py-4">
        <RcUnsavedResult
          :session="leftover"
          :correction="leftoverCorrection"
          :continue-disabled="!!unavailableReason"
          @continue="
            (sessionId, profileId) => emit('continue', sessionId, profileId)
          "
        />
      </Card>
      <RcPhoneProgress
        v-else-if="running"
        :key="running.session_id"
        :session="running"
        :can-open="canMeasure"
        @open="(sessionId) => emit('join', sessionId)"
      />

      <Card class="gap-0 overflow-hidden py-0">
        <CardHeader
          class="flex items-center justify-between gap-3 px-5 pt-5 pb-4 max-sm:px-4 max-sm:pt-4"
        >
          <CardTitle>{{ $t("room_correction.profiles.saved") }}</CardTitle>
          <span
            data-testid="room-correction-applying"
            class="shrink-0 text-sm text-muted-foreground"
            :class="{ invisible: !applying }"
          >
            {{ $t("settings.dsp.applying") }}
          </span>
        </CardHeader>
        <div
          v-if="failed"
          class="grid place-items-center gap-3 px-5 pb-6 text-sm text-muted-foreground"
        >
          {{ $t("room_correction.profiles.load_failed") }}
          <Button variant="outline" size="sm" @click="load">
            {{ $t("settings.retry") }}
          </Button>
        </div>
        <div v-else-if="!loaded" class="grid place-items-center pb-6">
          <Spinner class="size-6" />
        </div>
        <p
          v-else-if="profiles.length === 0"
          class="px-5 pb-5 text-sm text-muted-foreground max-sm:px-4 max-sm:pb-4"
        >
          {{ $t("room_correction.profiles.empty") }}
        </p>
        <RcProfileList
          v-else
          :profiles="profiles"
          :active-id="activeProfile?.profile_id"
          :unavailable="!!unavailableReason"
          @choose="choose"
          @adjust="(profile) => adjust(profile.profile_id)"
          @rename="openRename"
          @download="downloadProfileFile"
          @download-recordings="downloadRecordings"
          @delete="confirmDelete"
        />
      </Card>

      <Card v-if="showMeasureCard" class="gap-0 py-0">
        <CardHeader class="px-5 pt-5 pb-4 max-sm:px-4 max-sm:pt-4">
          <CardTitle>{{ measureTitle }}</CardTitle>
        </CardHeader>
        <template v-if="canMeasure">
          <CardContent
            class="grid justify-items-start gap-4 px-5 pb-5 max-sm:px-4 max-sm:pb-4"
          >
            <Button
              :variant="profiles.length === 0 ? 'default' : 'outline'"
              class="max-sm:justify-self-stretch"
              @click="emit('measure')"
            >
              <AudioLines v-if="profiles.length === 0" />
              <RefreshCw v-else />
              {{ measureTitle }}
            </Button>
            <p class="text-sm text-muted-foreground">
              {{ $t("room_correction.profiles.time_note") }}
            </p>
          </CardContent>
          <CardFooter
            class="border-t px-5 py-3 text-sm text-muted-foreground max-sm:px-4 [.border-t]:pt-3"
          >
            {{ $t("room_correction.profiles.phone_hint") }}
          </CardFooter>
        </template>
        <RcAppHandover v-else-if="!running" :player-id="playerId">
          <p class="text-sm text-muted-foreground">
            {{ $t("room_correction.profiles.time_note") }}
          </p>
        </RcAppHandover>
        <CardContent
          v-else
          class="px-5 pb-5 text-sm text-muted-foreground max-sm:px-4 max-sm:pb-4"
        >
          {{ $t("room_correction.profiles.time_note") }}
        </CardContent>
      </Card>
    </div>

    <Dialog
      :open="renaming !== null"
      @update:open="(open) => open || closeRename()"
    >
      <DialogContent class="sm:max-w-[360px]">
        <DialogHeader>
          <DialogTitle>{{ $t("room_correction.profiles.rename") }}</DialogTitle>
        </DialogHeader>
        <form class="grid gap-4" @submit.prevent="saveRename">
          <Input
            v-model="newName"
            :readonly="saving"
            :aria-label="$t('room_correction.profiles.name')"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              :disabled="saving"
              @click="closeRename"
            >
              {{ $t("cancel") }}
            </Button>
            <Button type="submit" :disabled="!newName.trim()" :loading="saving">
              {{ $t("settings.save") }}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Armchair, AudioLines, RefreshCw, TriangleAlert } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { RoomCorrectionProfile } from "@/composables/room-correction/types";
import { useCanMeasure } from "@/composables/room-correction/useCanMeasure";
import { useRoomCorrectionProfiles } from "@/composables/room-correction/useRoomCorrectionProfiles";
import {
  confirmDiscard,
  useRunningSession,
} from "@/composables/room-correction/useRunningSession";
import { useDSPApplying } from "@/composables/useDSPApplying";
import { errorMessage } from "@/helpers/room_correction";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import SettingsHeaderCard from "@/views/settings/SettingsHeaderCard.vue";
import RcAppHandover from "./RcAppHandover.vue";
import RcPhoneProgress from "./RcPhoneProgress.vue";
import RcProfileList from "./RcProfileList.vue";
import RcUnsavedResult from "./RcUnsavedResult.vue";

const props = defineProps<{
  playerId: string;
  playerName: string;
}>();
const emit = defineEmits<{
  measure: [];
  join: [sessionId: string];
  adjust: [profileId: string];
  continue: [sessionId: string, profileId: string | null];
}>();

const {
  profiles,
  setting,
  loaded,
  failed,
  load,
  activeProfile,
  choose,
  rename,
  remove,
  downloadProfileFile,
  downloadRecordings,
} = useRoomCorrectionProfiles(() => props.playerId);
// a change of what plays is heard as late as a DSP change of the owning player
const { applying } = useDSPApplying(() => setting.value?.player_id);

const running = useRunningSession(() => props.playerId);
const canMeasure = useCanMeasure();
// a result nobody saved or discarded yet, as leaving its page leaves it
const leftover = computed(() =>
  running.value?.state === "result" ? running.value : null,
);
const leftoverCorrection = computed(
  () =>
    profiles.value.find(
      (profile) => profile.profile_id === leftover.value?.profile_id,
    )?.name,
);

// why the player cannot play a correction as it is set up now, which leaves nothing to measure
const unavailableReason = computed(
  () => setting.value?.unavailable_reason ?? null,
);

// where this client cannot measure, a running measurement or an unsaved result takes the place of the app hint, unless nothing is saved yet
const showMeasureCard = computed(
  () =>
    loaded.value &&
    !unavailableReason.value &&
    (canMeasure.value || !running.value || profiles.value.length === 0),
);

const measureTitle = computed(() =>
  profiles.value.length === 0
    ? $t("room_correction.profiles.measure")
    : $t("room_correction.profiles.measure_again"),
);

const renaming = ref<RoomCorrectionProfile | null>(null);
const saving = ref(false);
const newName = ref("");

function openRename(profile: RoomCorrectionProfile) {
  newName.value = profile.name;
  renaming.value = profile;
}

async function saveRename() {
  const profile = renaming.value;
  if (!profile || saving.value || !newName.value.trim()) return;
  saving.value = true;
  // a save that did not land keeps the dialog open to try again or cancel
  const renamed = await rename(profile.profile_id, newName.value.trim());
  saving.value = false;
  if (renamed) closeRename();
}

function closeRename() {
  if (!saving.value) renaming.value = null;
}

// the server replaces a pending adjust session without asking, so its changes would be lost unseen
function adjust(profileId: string) {
  const pending = leftover.value;
  if (!pending?.profile_id) emit("adjust", profileId);
  else if (pending.profile_id === profileId) {
    emit("continue", pending.session_id, profileId);
  } else confirmDiscard(pending, () => emit("adjust", profileId));
}

function confirmDelete(profile: RoomCorrectionProfile) {
  // the server keeps the recordings for as long as a saved correction of their measurement is left
  const lastOfMeasurement = !profiles.value.some(
    (other) =>
      other.profile_id !== profile.profile_id &&
      other.session_id === profile.session_id,
  );
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.profiles.delete_title", [profile.name]),
    message: $t(
      profile.recordings_kept && lastOfMeasurement
        ? "room_correction.profiles.delete_text_recordings"
        : "room_correction.profiles.delete_text",
    ),
    confirmLabel: $t("delete"),
    onConfirm: () => remove(profile.profile_id),
  });
}
</script>
