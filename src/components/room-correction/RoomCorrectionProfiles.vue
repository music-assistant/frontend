<template>
  <section class="p-4">
    <div class="mx-auto grid max-w-2xl gap-4">
      <Card class="gap-0 py-0">
        <CardHeader class="px-5 pt-5 max-sm:px-4 max-sm:pt-4">
          <RcScreenHeader
            :title="$t('room_correction.title')"
            :subtitle="playerName"
          />
        </CardHeader>
        <CardContent
          class="grid gap-2 px-5 pt-4 pb-5 text-muted-foreground max-sm:px-4 max-sm:pb-4"
        >
          <p class="text-sm">{{ $t("room_correction.profiles.about") }}</p>
          <p class="text-xs">
            {{ $t("room_correction.profiles.experimental") }}
          </p>
        </CardContent>
      </Card>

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
          @choose="choose"
          @rename="openRename"
          @download="downloadProfileFile"
          @delete="confirmDelete"
        />
      </Card>

      <Card v-if="loaded" class="gap-0 py-0">
        <CardHeader class="px-5 pt-5 pb-4 max-sm:px-4 max-sm:pt-4">
          <CardTitle>{{ measureTitle }}</CardTitle>
        </CardHeader>
        <RcAppHandover />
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { useRoomCorrectionProfiles } from "@/composables/room-correction/useRoomCorrectionProfiles";
import { useDSPApplying } from "@/composables/useDSPApplying";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import RcAppHandover from "./RcAppHandover.vue";
import RcProfileList from "./RcProfileList.vue";
import RcScreenHeader from "./RcScreenHeader.vue";

const props = defineProps<{
  playerId: string;
  playerName: string;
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
} = useRoomCorrectionProfiles(() => props.playerId);
// a change of what plays is heard as late as a DSP change of the owning player
const { applying } = useDSPApplying(() => setting.value?.player_id);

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

function confirmDelete(profile: RoomCorrectionProfile) {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.profiles.delete_title", [profile.name]),
    message: $t("room_correction.profiles.delete_text"),
    confirmLabel: $t("delete"),
    onConfirm: () => remove(profile.profile_id),
  });
}
</script>
