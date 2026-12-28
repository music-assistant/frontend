<template>
  <!-- the same tags twice would be noise; the list stays for screen
       readers and for scanning a long alias set -->
  <div
    v-if="tagsAsIs === false"
    class="mx-7 mt-4 flex items-center justify-end gap-2 text-sm"
  >
    <label
      for="genre-tags-view"
      class="cursor-pointer"
      :class="isListView ? 'text-muted-foreground' : 'font-semibold'"
      @click.prevent="isListView = false"
    >
      {{ $t("genre_manage.view_patch_bay") }}
    </label>
    <Switch id="genre-tags-view" v-model="isListView" />
    <label
      for="genre-tags-view"
      class="cursor-pointer"
      :class="isListView ? 'font-semibold' : 'text-muted-foreground'"
      @click.prevent="isListView = true"
    >
      {{ $t("genre_manage.view_list") }}
    </label>
  </div>
  <!-- keyed so a pending plug or selection never carries over to another genre -->
  <GenrePatchBay
    v-if="tagsAsIs === false && !isListView"
    :key="genre.item_id"
    :genre="genre"
    @reload="emit('reload')"
    @open-list="isListView = true"
  />
  <GenreAliasManager
    v-else
    :genre="genre"
    :existing-genre-names="existingGenreNames"
    @reload="emit('reload')"
  />
</template>

<script setup lang="ts">
import GenreAliasManager from "@/components/genre/GenreAliasManager.vue";
import GenrePatchBay from "@/components/genre/GenrePatchBay.vue";
import { Switch } from "@/components/ui/switch";
import { useGenreTagsAsIs } from "@/composables/useGenreTagsAsIs";
import type { Genre } from "@/plugins/api/interfaces";
import { useStorage } from "@vueuse/core";
import { computed } from "vue";

const TAGS_VIEW_PATCH_BAY = "patch_bay";
const TAGS_VIEW_LIST = "list";

defineProps<{ genre: Genre; existingGenreNames: Set<string> }>();
const emit = defineEmits<{ reload: [] }>();

// the server refuses remapping while genre tags are kept as is
const tagsAsIs = useGenreTagsAsIs();

const tagsView = useStorage("genre_details_tags_view", TAGS_VIEW_PATCH_BAY);
const isListView = computed({
  get: () => tagsView.value === TAGS_VIEW_LIST,
  set: (list: boolean) => {
    tagsView.value = list ? TAGS_VIEW_LIST : TAGS_VIEW_PATCH_BAY;
  },
});
</script>
