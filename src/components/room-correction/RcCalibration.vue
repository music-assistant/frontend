<template>
  <section class="grid content-start gap-4 rounded-lg border p-4">
    <div class="flex items-start gap-3">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
      >
        <AudioLines class="size-5" />
      </span>
      <div class="grid gap-1">
        <h3 class="font-medium">
          {{ $t("room_correction.calibration.title") }}
        </h3>
        <p class="text-sm text-muted-foreground">
          {{ $t("room_correction.calibration.description") }}
        </p>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <NativeSelect
        v-model="selectId"
        class="w-64 max-w-full"
        :disabled="!loaded"
        :aria-disabled="adding || picking"
        :aria-label="$t('room_correction.calibration.label')"
      >
        <NativeSelectOption :value="NONE">
          {{ $t("room_correction.calibration.none") }}
        </NativeSelectOption>
        <NativeSelectOption
          v-for="item in options"
          :key="item.calibration_id"
          :value="item.calibration_id"
        >
          {{ item.name }}
        </NativeSelectOption>
      </NativeSelect>
      <Button
        v-if="deletable"
        variant="outline"
        size="sm"
        :disabled="adding || !loaded"
        @click="confirmDelete(deletable)"
      >
        <Trash2 />
        {{ $t("room_correction.calibration.delete") }}
      </Button>
      <Button
        ref="addButton"
        variant="secondary"
        size="sm"
        :loading="adding"
        @click="fileInput?.click()"
      >
        <Upload />
        {{ $t("room_correction.calibration.add") }}
      </Button>
      <input
        ref="fileInput"
        type="file"
        class="hidden"
        accept=".txt,.cal,.frd,.csv,text/plain"
        @change="onFile"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onScopeDispose,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import { until } from "@vueuse/core";
import { AudioLines, Trash2, Upload } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type {
  RoomCorrectionCalibration,
  RoomCorrectionSession,
} from "@/composables/room-correction/types";
import { serverClient } from "@/composables/room-correction/serverClient";
import { useCalibrations } from "@/composables/room-correction/useCalibrations";
import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import { api, ConnectionState } from "@/plugins/api";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";

const props = defineProps<{
  session: RoomCorrectionSession;
  run: SessionRun;
}>();

const NONE = "";

const { calibrations, loaded, adding, picking, load, pick, add, remove } =
  useCalibrations(() => props.session, props.run);
// another device can add or delete a file
onScopeDispose(
  serverClient.subscribeCalibrations((list) => (calibrations.value = list)),
);
void load();
// files added or deleted while the connection was down are missing
watch(
  () => api.state.value === ConnectionState.INITIALIZED,
  (connected) => {
    if (connected) void load();
  },
);

const fileInput = useTemplateRef("fileInput");
const addButton = useTemplateRef("addButton");
const picked = computed(() => props.session.calibration);
const listedPick = computed(() =>
  calibrations.value.find(
    (item) => item.calibration_id === picked.value?.calibration_id,
  ),
);
// most likely a file of the list, so its button keeps its place while that loads
const deletable = computed(
  () => listedPick.value ?? (loaded.value ? null : picked.value),
);
// the session keeps its own copy of a calibration missing from the list
const options = computed(() =>
  picked.value && !listedPick.value
    ? [picked.value, ...calibrations.value]
    : calibrations.value,
);

const pickedId = computed(() => picked.value?.calibration_id ?? NONE);
// what the select shows, which is ahead of the session while a pick is sent
const shownId = ref(pickedId.value);
watch(pickedId, (id) => (shownId.value = id));
const selectId = computed({
  get: () => shownId.value,
  set: (id) => void choose(id),
});

async function choose(id: string) {
  const before = shownId.value;
  shownId.value = id;
  if (adding.value || picking.value) {
    // the select stays enabled to keep the keyboard focus, so a pick that comes too early is taken back
    await nextTick();
    shownId.value = before;
  } else if (!(await pick(id || null))) shownId.value = pickedId.value;
}

function confirmDelete(calibration: RoomCorrectionCalibration) {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.calibration.delete_title", [calibration.name]),
    message: $t("room_correction.calibration.delete_text"),
    confirmLabel: $t("delete"),
    onConfirm: async () => {
      // the delete button goes with its file, so the keyboard continues at the next one
      if (await remove(calibration.calibration_id)) void focusAdd();
    },
  });
}

async function focusAdd() {
  // an open dialog keeps the focus to itself
  await until(() => store.dialogActive).toBe(false);
  await nextTick();
  addButton.value?.$el.focus();
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // the same file can be picked again after a refusal
  input.value = "";
  if (!file) return;
  await add(file);
  // the button drops the focus while it is disabled
  if (document.activeElement === document.body) void focusAdd();
}
</script>
