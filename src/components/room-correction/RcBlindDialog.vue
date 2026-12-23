<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ $t("room_correction.result.compare") }}</DialogTitle>
        <DialogDescription>
          {{ $t("room_correction.advanced.compare_hint") }}
        </DialogDescription>
      </DialogHeader>
      <RcBlindCompare
        v-if="open"
        :session-id="session.session_id"
        :control="control"
        :alternatives="alternatives"
        :sound-name="soundName"
        :playing="playing"
        @use="use"
      />
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from "vue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  BlindSound,
  RoomCorrectionOptions,
  RoomCorrectionResult,
  RoomCorrectionSession,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { designOptionKeys, variantTitle } from "@/helpers/room_correction";
import { $t } from "@/plugins/i18n";
import RcBlindCompare from "./RcBlindCompare.vue";

const props = defineProps<{
  session: Pick<RoomCorrectionSession, "session_id"> & {
    result: RoomCorrectionResult;
  };
  variant: RoomCorrectionVariant;
  options: RoomCorrectionOptions;
  playing: boolean;
}>();
const emit = defineEmits<{ use: [BlindSound] }>();
const open = defineModel<boolean>("open", { required: true });

const VERSIONS: RoomCorrectionVariant[] = [
  "parametric",
  "detailed",
  "bass_timing",
  "full_timing",
];

const control = computed((): BlindSound => ({
  variant: props.variant,
  options: null,
}));

const alternatives = computed((): BlindSound[] => {
  const { result } = props.session;
  const versions = VERSIONS.filter(
    (item) =>
      item !== props.variant && result.variants[item]?.not_allowed === null,
  ).map((item): BlindSound => ({ variant: item, options: null }));
  const toggles = designOptionKeys(result).map((key): BlindSound => ({
    variant: props.variant,
    options: { [key]: !props.options[key] },
  }));
  return [...versions, ...toggles];
});

function soundName(sound: BlindSound): string {
  const name = variantTitle(sound.variant);
  const [key, on] = Object.entries(sound.options ?? {})[0] ?? [];
  if (!key) return name;
  return $t(`room_correction.blind.toggles.${key}_${on ? "on" : "off"}`, {
    variant: name,
  });
}

function use(choice: BlindSound) {
  open.value = false;
  emit("use", choice);
}
</script>
