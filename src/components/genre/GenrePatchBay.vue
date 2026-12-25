<template>
  <section @keydown.esc="clearSelection">
    <div :class="bodyPadding" class="space-y-4 pt-4">
      <DetailSectionTitle
        :title="$t('genre_manage.patchbay_title')"
        :meta="$t('genre_manage.patchbay_tag_count', { count: total }, total)"
      />

      <TooltipProvider :delay-duration="TOOLTIP_DELAY_MS">
        <!-- A column of subgenres would sit between the tags and the genre. -->
        <div
          ref="bay"
          class="group/bay relative isolate"
          :class="[
            vertical
              ? 'flex flex-col gap-y-12'
              : showInspector
                ? 'grid grid-cols-[minmax(0,1fr)_13rem_minmax(0,1fr)] gap-x-12'
                : 'grid grid-cols-[1fr_13rem_1fr] gap-x-16',
            { 'cursor-grabbing select-none': drag },
          ]"
          :data-dragging="!!drag"
        >
          <GenrePatchBayCables
            layer="back"
            :vertical="vertical"
            :cables="fanOutCables"
            @select="selectTag"
          />

          <div
            class="relative z-10 flex min-w-0 flex-col gap-2"
            :class="vertical ? 'order-3' : ''"
          >
            <h3 :class="labelClass">{{ $t("genre_manage.patchbay_tags") }}</h3>
            <GenrePlugInSearch
              :class="vertical ? 'order-1' : 'order-1 ml-auto w-full max-w-64'"
              :genre-id="genreId"
              :vertical="vertical"
              @pick="plugCandidate = $event"
              @press="pressCandidate"
            />
            <p
              v-if="!loading && !tags.length"
              class="m-0 text-sm text-muted-foreground"
              :class="vertical ? '' : 'text-right'"
            >
              {{ $t("genre_manage.patchbay_empty") }}
            </p>
            <ul
              class="m-0 list-none p-0"
              :class="
                vertical
                  ? 'flex flex-wrap items-start gap-x-2 gap-y-4'
                  : 'space-y-2.5'
              "
            >
              <li v-for="(tag, row) in tags" :key="tag.tag">
                <GenrePatchBayTag
                  :tag="tag"
                  :colour="tagColour(row)"
                  :selected="selection?.id === tag.tag"
                  :dim="isTagDim(tag)"
                  :tooltip="tagSummary(tag)"
                  :renamed-to="renamedTo(tag)"
                  :vertical="vertical"
                  @click="onTagClick(tag.tag)"
                  @press="press($event, tag.tag, false)"
                />
              </li>
            </ul>
            <Button
              v-if="tags.length < total"
              variant="ghost"
              size="sm"
              class="order-2 w-full"
              @click="limit += PAGE_SIZE"
            >
              {{ $t("genre_manage.patchbay_show_more") }}
            </Button>
            <GenrePatchBayUnused
              v-if="unusedAliases.length"
              class="order-3"
              :aliases="unusedAliases"
              @remove="aliasToRemove = $event"
            />
          </div>

          <GenrePatchBayNode
            :genre="genre"
            :vertical="vertical"
            :class="vertical ? 'order-2' : ''"
          />

          <!-- keeps the inspector next to the genres while the node stays centred -->
          <div
            :class="
              showInspector ? 'flex min-w-0 items-start gap-x-12' : 'contents'
            "
          >
            <GenrePatchBayFanOut
              v-if="!vertical || fanOut.length"
              :entries="fanOut"
              :genres="fanOutGenreObjects"
              :selected-key="selection?.kind === 'genre' ? selection.id : null"
              :hot-keys="hot?.genres ?? null"
              :vertical="vertical"
              :class="vertical ? 'order-1' : '-ml-3 max-w-72'"
              @pick="onGenreClick"
            />

            <!-- on a phone it is the last row, under the source genres -->
            <GenrePatchBayInspector
              v-if="showInspector || vertical"
              :class="
                vertical ? VERTICAL_INSPECTOR_CLASS : SIDE_INSPECTOR_CLASS
              "
              :mode="barMode"
              :text="barText"
              :can-keep-current="!!plugCandidate?.genres.length"
              :can-unplug="selectionCanUnplug"
              :genre-id="genreId"
              :genre-name="genre.name"
              :tags="tags"
              :fan-out="fanOut"
              :unused-count="unusedAliases.length"
              :selection="selection"
              @add="plugIn(true)"
              @move="plugIn(false)"
              @cancel="plugCandidate = null"
              @unplug="selection && openUnplug(selection.id)"
              @open="selection && openGenre(selection.id)"
              @open-genre="openGenre"
              @select-tag="selectTag"
            />
          </div>

          <GenrePatchBayCables
            layer="front"
            :vertical="vertical"
            :cables="mainCables"
            :drag="drag"
            @select="selectTag"
          />
        </div>
      </TooltipProvider>

      <GenrePatchBayActions
        v-if="!showInspector && !vertical"
        :text="barText"
        :mode="barMode"
        :can-keep-current="!!plugCandidate?.genres.length"
        :can-unplug="selectionCanUnplug"
        @add="plugIn(true)"
        @move="plugIn(false)"
        @cancel="plugCandidate = null"
        @unplug="selection && openUnplug(selection.id)"
        @open="selection && openGenre(selection.id)"
      />
      <GenrePatchBayLegend
        :genre-id="genre.item_id"
        :genre-name="genre.name"
        :tags="tags"
        :unused-aliases="unusedAliases"
        :vertical="vertical"
        class="border-t pt-4"
      />
    </div>

    <UnplugTagDialog
      v-model:open="unplugOpen"
      :tag="unplugTag"
      :genre-id="genre.item_id"
      :genre-name="genre.name"
      :initial-target-id="unplugTargetId"
      @done="refresh"
    />
    <RemoveAliasDialog
      :model-value="!!aliasToRemove"
      :alias="aliasToRemove"
      :genre-item-id="genre.item_id"
      :genre-name="genre.name"
      @update:model-value="aliasToRemove = null"
      @removed="refresh"
    />
  </section>
</template>

<script setup lang="ts">
import DetailSectionTitle from "@/components/details/DetailSectionTitle.vue";
import GenrePatchBayActions from "@/components/genre/GenrePatchBayActions.vue";
import GenrePatchBayCables from "@/components/genre/GenrePatchBayCables.vue";
import GenrePatchBayFanOut from "@/components/genre/GenrePatchBayFanOut.vue";
import GenrePatchBayInspector from "@/components/genre/GenrePatchBayInspector.vue";
import GenrePatchBayLegend from "@/components/genre/GenrePatchBayLegend.vue";
import GenrePatchBayNode from "@/components/genre/GenrePatchBayNode.vue";
import GenrePatchBayTag from "@/components/genre/GenrePatchBayTag.vue";
import GenrePatchBayUnused from "@/components/genre/GenrePatchBayUnused.vue";
import GenrePlugInSearch from "@/components/genre/GenrePlugInSearch.vue";
import RemoveAliasDialog from "@/components/genre/RemoveAliasDialog.vue";
import UnplugTagDialog from "@/components/genre/UnplugTagDialog.vue";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useCableDrag, type CableDrag } from "@/composables/useCableDrag";
import { useSectionBodyPadding } from "@/composables/useDetailAdminCard";
import {
  usePatchBayCables,
  type PatchBaySelection as Selection,
  type Point,
} from "@/composables/usePatchBayCables";
import { usePatchBayText } from "@/composables/usePatchBayText";
import { useGenreThumbs } from "@/composables/useGenreThumbs";
import {
  canUnplug,
  fanOutGenres,
  isAliasTag,
  tagColour,
  type FanOutGenre,
} from "@/helpers/genre_patchbay";
import { api } from "@/plugins/api";
import type { Genre, GenreTag } from "@/plugins/api/interfaces";
import { useMediaQuery, useResizeObserver } from "@vueuse/core";
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";

const PAGE_SIZE = 40;
const CENTER_TARGET = "center";
const TOOLTIP_DELAY_MS = 200;
const THUMB_GENRE_LIMIT = 8;
const LABEL_CLASS =
  "m-0 text-[13px] font-normal text-[rgba(var(--v-theme-on-surface),0.6)]";
// below md the bay turns upright: genres on top, the genre, then the tags
const VERTICAL_MAX_WIDTH_PX = 767;
// pulls up most of the row gap, and makes the buttons big enough to tap
const VERTICAL_INSPECTOR_CLASS =
  "order-4 -mt-8 border-t pt-4 [&_button]:min-h-10 [&_[data-row]]:min-h-10";
const SIDE_INSPECTOR_CLASS = "w-64 self-start border-l pl-6";
// from xl up the inspector sits right of the fan-out column
const INSPECTOR_MIN_WIDTH_PX = 1280;

const props = defineProps<{ genre: Genre }>();
const emit = defineEmits<{ reload: [] }>();

const { t } = useI18n();
const router = useRouter();
const bodyPadding = useSectionBodyPadding();
const bay = useTemplateRef<HTMLElement>("bay");
const vertical = useMediaQuery(`(max-width: ${VERTICAL_MAX_WIDTH_PX}px)`);
const wide = useMediaQuery(`(min-width: ${INSPECTOR_MIN_WIDTH_PX}px)`);
const showInspector = computed(() => wide.value && !vertical.value);
const labelClass = computed(() => [
  LABEL_CLASS,
  vertical.value ? "" : "text-right",
]);

const limit = ref(PAGE_SIZE);
const tags = ref<GenreTag[]>([]);
const total = ref(0);
const unusedAliases = ref<string[]>([]);
const loading = ref(true);
const selection = ref<Selection | null>(null);
const plugCandidate = ref<GenreTag | null>(null);
const aliasToRemove = ref<string | null>(null);
const unplugOpen = ref(false);
const unplugTag = ref<string | null>(null);
const unplugTargetId = ref<string | null>(null);
const jacks = ref<Record<string, Point>>({});
const { genres: fanOutGenreObjects, load: loadFanOutGenres } = useGenreThumbs(
  () => props.genre.provider,
);

const genreId = computed(() => Number(props.genre.item_id));
const fanOut = computed(() => fanOutGenres(tags.value, genreId.value));

const genreKey = (entry: FanOutGenre) => String(entry.genre.genre_id);

const { hot, mainCables, fanOutCables } = usePatchBayCables({
  tags,
  selection,
  jacks,
  genreId,
  vertical,
});
const isTagDim = (tag: GenreTag) => !!hot.value && !hot.value.tags.has(tag.tag);

const renamedTo = (tag: GenreTag) =>
  isAliasTag(tag, genreId.value, props.genre.name) ? props.genre.name : null;

const barMode = computed(() => {
  if (plugCandidate.value) return "plug";
  return selection.value?.kind ?? "idle";
});

const { tagSummary, barText } = usePatchBayText({
  genreName: () => props.genre.name,
  tags,
  fanOut,
  selection,
  plugCandidate,
});

const load = async function () {
  loading.value = true;
  try {
    const page = await api.getGenreTags({
      genre_id: genreId.value,
      order_by: "count",
      limit: limit.value,
    });
    tags.value = page.items;
    total.value = page.total;
    unusedAliases.value = page.unused_aliases;
  } catch {
    toast.error(t("genre_manage.patchbay_load_failed"));
  } finally {
    loading.value = false;
  }
};

const refresh = async function () {
  selection.value = null;
  plugCandidate.value = null;
  await load();
  emit("reload");
};

// one read pass over the jacks, so the cables never force a layout per cable
const measureJacks = function () {
  const box = bay.value?.getBoundingClientRect();
  if (!box) return;
  const next: Record<string, Point> = {};
  bay.value?.querySelectorAll<HTMLElement>("[data-jack]").forEach((jack) => {
    const rect = jack.getBoundingClientRect();
    // a hidden jack has no place
    if (!rect.width) return;
    next[jack.dataset.jack ?? ""] = {
      x: rect.left + rect.width / 2 - box.left,
      y: rect.top + rect.height / 2 - box.top,
    };
  });
  jacks.value = next;
};

const selectTag = (tag: string) => {
  plugCandidate.value = null;
  selection.value =
    selection.value?.id === tag ? null : { kind: "tag", id: tag };
};
const clearSelection = () => {
  selection.value = null;
  plugCandidate.value = null;
};

const canUnplugTag = (name: string | undefined) => {
  const tag = tags.value.find((row) => row.tag === name);
  return !!tag && canUnplug(tag, genreId.value);
};
const selectionCanUnplug = computed(() => canUnplugTag(selection.value?.id));

const openUnplug = function (tag: string, targetId: string | null = null) {
  if (!canUnplugTag(tag)) return;
  unplugTag.value = tag;
  unplugTargetId.value = targetId;
  unplugOpen.value = true;
};

const searchPressed = ref<GenreTag | null>(null);

const onDrop = function (dragged: CableDrag, target: string | null) {
  if (dragged.fromSearch) {
    if (target === CENTER_TARGET && searchPressed.value)
      plugCandidate.value = searchPressed.value;
    return;
  }
  if (target !== CENTER_TARGET) openUnplug(dragged.tag, target);
};
const { drag, press, consumeClick } = useCableDrag(bay, {
  onDrop,
  onLongPress: (tag) => openUnplug(tag),
});

const pressCandidate = function (event: PointerEvent, tag: GenreTag) {
  searchPressed.value = tag;
  press(event, tag.tag, true);
};

const onTagClick = function (tag: string) {
  if (!consumeClick()) selectTag(tag);
};

// with a tag picked, tapping a genre it does not feed moves the tag there
const onGenreClick = function (entry: FanOutGenre) {
  const picked = selection.value;
  const key = genreKey(entry);
  const tag = tags.value.find((row) => row.tag === picked?.id);
  if (
    picked?.kind === "tag" &&
    tag &&
    canUnplug(tag, genreId.value) &&
    !tag.genres.some((g) => String(g.genre_id) === key)
  ) {
    openUnplug(tag.tag, key);
    return;
  }
  plugCandidate.value = null;
  selection.value = picked?.id === key ? null : { kind: "genre", id: key };
};

const openGenre = (id: string) =>
  router.push({
    name: "genre",
    params: { provider: props.genre.provider, itemId: id },
  });

const plugIn = async function (keepCurrent: boolean) {
  const candidate = plugCandidate.value;
  if (!candidate) return;
  const ids = keepCurrent
    ? [...candidate.genres.map((g) => g.genre_id), genreId.value]
    : [genreId.value];
  try {
    await api.mapGenreTag(candidate.tag, ids);
    toast.success(t("genre_manage.patchbay_plugged", { tag: candidate.tag }));
    await refresh();
  } catch {
    toast.error(t("genre_manage.patchbay_plug_failed"));
  }
};

useResizeObserver(bay, measureJacks);
onMounted(measureJacks);
watch([tags, fanOutGenreObjects, vertical, showInspector], () =>
  nextTick(measureJacks),
);
watch(fanOut, (entries) =>
  loadFanOutGenres(
    entries.slice(0, THUMB_GENRE_LIMIT).map((entry) => entry.genre.genre_id),
  ),
);
watch(
  () => props.genre.item_id,
  () => {
    limit.value = PAGE_SIZE;
    return load();
  },
  { immediate: true },
);
watch(limit, load);
</script>
