<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[560px]">
      <DialogHeader>
        <DialogTitle>
          {{ $t("genre_manage.unplug_title", { tag, genre: genreName }) }}
        </DialogTitle>
        <DialogDescription>
          {{ $t("genre_manage.unplug_description") }}
        </DialogDescription>
      </DialogHeader>
      <div
        v-if="leavingText || stayingText"
        class="space-y-1 text-sm text-muted-foreground"
        role="status"
      >
        <p v-if="leavingText">
          {{
            $t("genre_manage.preview_leaving", {
              counts: leavingText,
              genre: genreName,
            })
          }}
        </p>
        <p v-if="stayingText">
          {{ $t("genre_manage.preview_staying", { counts: stayingText }) }}
        </p>
      </div>
      <RadioGroup v-model="choice" class="gap-2">
        <label
          v-for="option in options"
          :key="option.value"
          :for="`unplug-${option.value}`"
          class="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
        >
          <RadioGroupItem
            :id="`unplug-${option.value}`"
            :value="option.value"
            class="mt-1"
          />
          <span class="min-w-0 flex-1 space-y-1">
            <span class="block text-sm font-medium">{{ option.title }}</span>
            <span class="block text-sm text-muted-foreground">
              {{ option.consequence }}
            </span>
            <GenrePicker
              v-if="option.value === 'move' && choice === 'move'"
              v-model="targetId"
              :exclude-ids="[genreId]"
              class="mt-2"
            />
          </span>
        </label>
      </RadioGroup>
      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t("cancel") }}
        </Button>
        <Button :disabled="!canConfirm" @click="confirm">
          {{ $t("genre_manage.unplug_confirm") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import GenrePicker from "@/components/genre/GenrePicker.vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { formatMediaCounts } from "@/helpers/genre_sources";
import { api } from "@/plugins/api";
import type {
  GenreTagGenre,
  RemoveAliasPreview,
} from "@/plugins/api/interfaces";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

type UnplugChoice = "keep" | "own" | "move" | "ignore";

const GENRE_SEPARATOR = ", ";
const TAG_LOOKUP_LIMIT = 50;

const props = defineProps<{
  tag: string | null;
  genreId: string;
  genreName: string;
  // a genre to move the tag to, picked beforehand by dropping the cable on it
  initialTargetId?: string | null;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ done: [] }>();

const { t } = useI18n();
const resolvesTo = ref<GenreTagGenre[]>([]);
const preview = ref<RemoveAliasPreview | null>(null);
const choice = ref<UnplugChoice>("own");
const targetId = ref<string | null>(null);
const working = ref(false);

const otherGenres = computed(() =>
  resolvesTo.value.filter((genre) => String(genre.genre_id) !== props.genreId),
);
const otherNames = computed(() =>
  otherGenres.value.map((genre) => genre.name).join(GENRE_SEPARATOR),
);
const leavingText = computed(() =>
  preview.value ? formatMediaCounts(preview.value.leaving) : "",
);
const stayingText = computed(() =>
  preview.value ? formatMediaCounts(preview.value.staying) : "",
);

const options = computed(() => {
  const tag = props.tag ?? "";
  const list: { value: UnplugChoice; title: string; consequence: string }[] =
    [];
  if (otherGenres.value.length)
    list.push({
      value: "keep",
      title: t("genre_manage.unplug_keep", { genres: otherNames.value }),
      consequence: t("genre_manage.unplug_keep_effect", {
        tag,
        genre: props.genreName,
      }),
    });
  list.push(
    {
      value: "own",
      title: t("genre_manage.make_own_genre", { tag }),
      consequence: t("genre_manage.unplug_own_effect", { tag }),
    },
    {
      value: "move",
      title: t("genre_manage.unplug_move", { tag }),
      consequence: t("genre_manage.unplug_move_effect", { tag }),
    },
    {
      value: "ignore",
      title: t("genre_manage.unplug_ignore", { tag }),
      consequence: t("genre_manage.unplug_ignore_effect", { tag }),
    },
  );
  return list;
});

const canConfirm = computed(
  () => !working.value && (choice.value !== "move" || !!targetId.value),
);

const loadTag = async function (tag: string) {
  try {
    const page = await api.getGenreTags({
      search: tag,
      genre_id: Number(props.genreId),
      limit: TAG_LOOKUP_LIMIT,
    });
    resolvesTo.value = page.items.find((row) => row.tag === tag)?.genres ?? [];
  } catch {
    resolvesTo.value = [];
  }
  // the preview is a courtesy: the dialog still works without it
  try {
    const loaded = await api.previewRemoveGenreAlias(
      Number(props.genreId),
      tag,
    );
    if (props.tag === tag) preview.value = loaded;
  } catch {
    preview.value = null;
  }
};

watch(
  open,
  async (isOpen) => {
    resolvesTo.value = [];
    preview.value = null;
    targetId.value = props.initialTargetId ?? null;
    choice.value = props.initialTargetId ? "move" : "own";
    if (!isOpen || !props.tag) return;
    const tag = props.tag;
    await loadTag(tag);
    if (props.tag === tag && !props.initialTargetId && otherGenres.value.length)
      choice.value = "keep";
  },
  { immediate: true },
);

const unplug = async function (tag: string) {
  switch (choice.value) {
    case "keep":
      await api.mapGenreTag(
        tag,
        otherGenres.value.map((genre) => genre.genre_id),
      );
      break;
    case "own":
      await api.tagToOwnGenre(tag);
      break;
    case "move":
      await api.mapGenreTag(tag, [Number(targetId.value)]);
      break;
    case "ignore":
      await api.ignoreGenreTag(tag);
      break;
  }
};

const confirm = async function () {
  if (!props.tag || !canConfirm.value) return;
  working.value = true;
  try {
    await unplug(props.tag);
    open.value = false;
    toast.success(t("genre_manage.unplug_done", { tag: props.tag }));
    emit("done");
  } catch {
    toast.error(t("genre_manage.unplug_failed"));
  } finally {
    working.value = false;
  }
};
</script>
