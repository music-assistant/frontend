<template>
  <section
    class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card"
    :aria-label="tonie?.name"
    @keydown="onKeydown"
  >
    <div class="flex flex-col gap-2 border-b p-3">
      <div class="flex items-baseline gap-3">
        <h2 class="truncate text-base font-semibold">{{ tonie?.name }}</h2>
        <span
          :class="
            cn(
              'ml-auto shrink-0 text-xs text-muted-foreground',
              !fits && 'text-destructive',
            )
          "
        >
          {{ capacityText }}
        </span>
      </div>
      <CapacityBar
        :done="seconds - convertingSeconds"
        :converting="convertingSeconds"
        :max="tonie?.seconds_max ?? 0"
        :over="!fits"
        :label="capacityText"
        :converting-label="$t('providers.creative_tonie.card.converting')"
      />
      <TempoControl
        v-if="draft"
        :tempo="tempo"
        :max-tempo="draft.max_tempo"
        :suggestion="suggestion"
        :disabled="busy || !hasNew"
        @change="(value) => emit('tempo', value)"
      />
    </div>
    <DraftSelectionBar
      :count="count"
      :total="entries.length"
      :all-selected="allSelected"
      :disabled="busy"
      @all="selectAll"
      @clear="clear"
      @up="moveSelection(-1)"
      @down="moveSelection(1)"
      @rename="renameSelection"
      @remove="removeSelection"
    />
    <ul
      ref="listRef"
      tabindex="0"
      role="listbox"
      aria-multiselectable="true"
      :aria-label="tonie?.name"
      class="min-h-0 flex-1 overflow-y-auto pb-2 outline-none"
    >
      <TonieDraftRow
        v-for="(entry, index) in entries"
        :key="entry.key"
        :entry="entry"
        :index="index"
        :selected="selected.has(entry.key)"
        @select="(event) => onRowClick(entry.key, event)"
        @toggle="(shiftKey) => toggle(entry.key, shiftKey)"
        @rename="startRename(entry)"
      />
      <li
        v-if="!entries.length"
        class="px-4 py-8 text-center text-sm text-muted-foreground"
      >
        {{ $t("providers.creative_tonie.draft.empty") }}
      </li>
    </ul>
    <div class="flex items-center gap-2 border-t p-2">
      <span
        :class="
          cn(
            'min-w-0 truncate px-1 text-xs text-muted-foreground',
            draft?.dirty && 'text-primary',
          )
        "
      >
        {{ statusText }}
      </span>
      <span class="flex-1"></span>
      <Button
        variant="outline"
        size="sm"
        :disabled="busy || !draft?.dirty"
        @click="emit('discard')"
      >
        {{ $t("providers.creative_tonie.draft.discard") }}
      </Button>
      <Button
        size="sm"
        :disabled="busy || !draft?.dirty || !fits"
        @click="emit('save')"
      >
        <Loader2 v-if="busy" class="size-4 animate-spin" />
        {{ $t("providers.creative_tonie.draft.save") }}
      </Button>
    </div>
    <RenameChapterDialog
      v-model:open="renameOpen"
      :current="renaming?.title ?? ''"
      @rename="rename"
    />
  </section>
</template>

<script setup lang="ts">
import CapacityBar from "@/components/creative-tonie/CapacityBar.vue";
import DraftSelectionBar from "@/components/creative-tonie/DraftSelectionBar.vue";
import RenameChapterDialog from "@/components/creative-tonie/RenameChapterDialog.vue";
import TempoControl from "@/components/creative-tonie/TempoControl.vue";
import TonieDraftRow from "@/components/creative-tonie/TonieDraftRow.vue";
import { Button } from "@/components/ui/button";
import { useDraftSelection } from "@/composables/creative-tonie/useDraftSelection";
import {
  draftFits,
  draftSeconds,
  fittingTempo,
  isSaving,
  moveKeys,
} from "@/helpers/creative_tonie";
import { cn } from "@/lib/utils";
import type {
  CreativeTonie,
  CreativeTonieDraft,
  CreativeTonieDraftEntry,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Loader2 } from "@lucide/vue";
import { computed, ref } from "vue";

const SECONDS_PER_MINUTE = 60;

const props = defineProps<{
  tonie: CreativeTonie | undefined;
  draft: CreativeTonieDraft | null;
  // a save or discard of this tonie is on its way to the server
  submitting: boolean;
}>();

const emit = defineEmits<{
  update: [entries: CreativeTonieDraftEntry[]];
  discard: [];
  save: [];
  tempo: [tempo: number];
}>();

const entries = computed(() => props.draft?.entries ?? []);
const tempo = computed(() => props.draft?.tempo ?? 1);
const hasNew = computed(() => entries.value.some((e) => e.type === "new"));
const seconds = computed(() => draftSeconds(entries.value, tempo.value));
const suggestion = computed(() =>
  props.tonie && props.draft
    ? fittingTempo(entries.value, props.tonie, props.draft.max_tempo)
    : null,
);
// chapters already on the tonie that the cloud is still converting
const convertingSeconds = computed(() =>
  entries.value
    .filter((e) => e.type === "chapter" && e.transcoding)
    .reduce((total, e) => total + e.seconds, 0),
);
const fits = computed(() =>
  props.tonie ? draftFits(entries.value, props.tonie, tempo.value) : true,
);
const busy = computed(
  () =>
    props.submitting ||
    isSaving(props.tonie) ||
    ["queued", "running"].includes(props.draft?.job?.state ?? ""),
);

const capacityText = computed(() =>
  $t("providers.creative_tonie.draft.capacity", [
    Math.round(seconds.value / SECONDS_PER_MINUTE),
    Math.round((props.tonie?.seconds_max ?? 0) / SECONDS_PER_MINUTE),
    entries.value.length,
    props.tonie?.chapters_max ?? 0,
  ]),
);

const statusText = computed(() => {
  const job = props.tonie?.job;
  if (job?.state === "queued")
    return $t("providers.creative_tonie.status.queued");
  if (job?.state === "running") {
    return job.step === "chapters"
      ? $t("providers.creative_tonie.status.chapters")
      : $t("providers.creative_tonie.status.uploading", [
          job.done + 1,
          job.total,
          job.step,
        ]);
  }
  if (job?.state === "failed" && !props.draft?.dirty) {
    return $t("providers.creative_tonie.status.failed", [job.error ?? ""]);
  }
  if (!props.draft?.dirty) return $t("providers.creative_tonie.status.saved");
  const added = entries.value.filter((e) => e.type === "new").length;
  return $t("providers.creative_tonie.status.changed", [added]);
});

const { selected, count, allSelected, click, toggle, selectAll, clear } =
  useDraftSelection(entries);
const listRef = ref<HTMLElement | null>(null);

function moveSelection(delta: -1 | 1): void {
  if (busy.value || !count.value) return;
  emit("update", moveKeys(entries.value, selected.value, delta));
}

function removeSelection(): void {
  if (busy.value || !count.value) return;
  emit(
    "update",
    entries.value.filter((e) => !selected.value.has(e.key)),
  );
}

function renameSelection(): void {
  const entry = entries.value.find((e) => selected.value.has(e.key));
  if (entry && count.value === 1) startRename(entry);
}

function onRowClick(key: string, event: MouseEvent): void {
  click(key, event);
  listRef.value?.focus({ preventScroll: true });
}

// keys inside the panel: delete, select all, clear, move with alt+arrow, rename
function onKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement;
  if (target.closest("input, textarea, select")) return;
  if (event.key === "Delete" || event.key === "Backspace") {
    removeSelection();
  } else if (event.key === "a" && (event.ctrlKey || event.metaKey)) {
    selectAll();
  } else if (event.key === "Escape") {
    clear();
  } else if (event.altKey && event.key === "ArrowUp") {
    moveSelection(-1);
  } else if (event.altKey && event.key === "ArrowDown") {
    moveSelection(1);
  } else if (event.key === "F2") {
    renameSelection();
  } else {
    return;
  }
  event.preventDefault();
}

const renaming = ref<CreativeTonieDraftEntry | null>(null);
const renameOpen = ref(false);

function startRename(entry: CreativeTonieDraftEntry): void {
  if (busy.value) return;
  renaming.value = entry;
  renameOpen.value = true;
}

function rename(title: string): void {
  const key = renaming.value?.key;
  emit(
    "update",
    entries.value.map((e) => (e.key === key ? { ...e, title } : e)),
  );
}
</script>
