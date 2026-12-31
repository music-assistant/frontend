<template>
  <RadioGroup
    :model-value="selected"
    :aria-label="$t('room_correction.title')"
    class="gap-0"
    @update:model-value="
      (value) => emit('choose', value === OFF ? null : String(value))
    "
  >
    <div :class="rowClass(OFF)">
      <RadioGroupItem :id="`${formId}-off`" :value="OFF" />
      <Label
        :for="`${formId}-off`"
        class="grid min-w-0 flex-1 cursor-pointer gap-0 leading-5"
      >
        <span class="truncate">{{ $t("off") }}</span>
        <span class="truncate font-normal text-muted-foreground">
          {{ $t("room_correction.profiles.off_text") }}
        </span>
      </Label>
    </div>
    <div
      v-for="profile in profiles"
      :key="profile.profile_id"
      :class="rowClass(profile.profile_id)"
    >
      <RadioGroupItem
        :id="`${formId}-${profile.profile_id}`"
        :value="profile.profile_id"
      />
      <Label
        :for="`${formId}-${profile.profile_id}`"
        class="grid min-w-0 flex-1 cursor-pointer gap-0 leading-5"
      >
        <span class="truncate">{{ profile.name }}</span>
        <span class="font-normal text-muted-foreground">
          {{ profileDetails(profile) }}
        </span>
      </Label>
      <Badge
        v-if="unavailable && profile.profile_id === activeId"
        variant="outline"
        class="shrink-0"
      >
        {{ $t("room_correction.profiles.not_active") }}
      </Badge>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button
            variant="ghost"
            size="icon-sm"
            :aria-label="$t('room_correction.profiles.menu', [profile.name])"
          >
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            :disabled="unavailable"
            @click="emit('adjust', profile)"
          >
            <SlidersHorizontal />
            {{ $t("room_correction.profiles.adjust") }}
          </DropdownMenuItem>
          <DropdownMenuItem @click="emit('rename', profile)">
            <Pencil />
            {{ $t("room_correction.profiles.rename") }}
          </DropdownMenuItem>
          <template v-if="!remote">
            <DropdownMenuItem
              @click="emit('download', profile, 'correction.wav')"
            >
              <FileAudio />
              <span class="grid">
                {{ $t("room_correction.profiles.download_wav") }}
                <span
                  v-if="profile.options.virtual_bass"
                  class="text-xs text-muted-foreground"
                >
                  {{ $t("room_correction.profiles.download_no_virtual_bass") }}
                </span>
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem
              v-if="profile.equalizer_apo"
              @click="emit('download', profile, 'equalizer_apo.txt')"
            >
              <FileText />
              <span class="grid">
                {{ $t("room_correction.profiles.download_apo") }}
                <span
                  v-if="profile.options.virtual_bass"
                  class="text-xs text-muted-foreground"
                >
                  {{ $t("room_correction.profiles.download_no_virtual_bass") }}
                </span>
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem
              v-if="profile.recordings_kept"
              @click="emit('downloadRecordings', profile)"
            >
              <Download />
              {{ $t("room_correction.profiles.download_recordings") }}
            </DropdownMenuItem>
          </template>
          <DropdownMenuItem
            variant="destructive"
            @click="emit('delete', profile)"
          >
            <Trash2 />
            {{ $t("delete") }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </RadioGroup>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import {
  Download,
  FileAudio,
  FileText,
  MoreVertical,
  Pencil,
  SlidersHorizontal,
  Trash2,
} from "@lucide/vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type {
  ProfileFile,
  RoomCorrectionProfile,
} from "@/composables/room-correction/types";
import { profileDetails } from "@/helpers/room_correction";
import { cn } from "@/lib/utils";
import { api } from "@/plugins/api";

const props = defineProps<{
  profiles: RoomCorrectionProfile[];
  // the profile that plays, undefined while room correction is off
  activeId: string | undefined;
  // the player cannot play a correction as it is set up now: the selected one is not active
  // and none opens to adjust
  unavailable?: boolean;
}>();
const emit = defineEmits<{
  choose: [profileId: string | null];
  adjust: [profile: RoomCorrectionProfile];
  rename: [profile: RoomCorrectionProfile];
  download: [profile: RoomCorrectionProfile, file: ProfileFile];
  downloadRecordings: [profile: RoomCorrectionProfile];
  delete: [profile: RoomCorrectionProfile];
}>();

const OFF = "off";

const formId = useId();
const selected = computed(() => props.activeId ?? OFF);
// a remote connection reaches the server's own files only through its commands
const remote = computed(() => api.isRemoteConnection.value);

function rowClass(value: string) {
  return cn(
    "flex min-h-16 items-center gap-3 border-t py-3 pr-3 pl-5 max-sm:pr-2 max-sm:pl-4",
    value === selected.value && "bg-primary/5 dark:bg-primary/10",
  );
}
</script>
