<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[520px]">
      <DialogHeader>
        <DialogTitle>{{ $t("genre_manage.remove_genre") }}</DialogTitle>
      </DialogHeader>
      <div class="space-y-4">
        <p class="text-sm text-muted-foreground">
          {{ $t("genre_manage.remove_genre_description") }}
        </p>
        <p
          v-if="!loadingGenres && !genreOptions.length"
          role="status"
          class="text-sm text-muted-foreground"
        >
          {{ $t("no_content") }}
        </p>
        <Popover v-else v-model:open="popoverOpen">
          <PopoverTrigger as-child>
            <Button
              variant="outline"
              role="combobox"
              :aria-expanded="popoverOpen"
              :disabled="loadingGenres"
              class="w-full justify-between"
            >
              {{ selectedOption?.genre.name || t("genre_manage.select_genre") }}
              <ChevronsUpDown class="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            class="w-[--reka-popover-trigger-width] p-0"
            @open-auto-focus="preventOnScreenKeyboardOnOpen"
          >
            <Command>
              <CommandInput :placeholder="t('search')" />
              <CommandList class="max-h-[250px] overflow-y-auto">
                <CommandEmpty>{{ t("no_content") }}</CommandEmpty>
                <CommandGroup>
                  <CommandItem
                    v-for="option in genreOptions"
                    :key="option.genre.item_id"
                    :value="option.genre.name"
                    @select="selectGenre(option)"
                  >
                    {{ option.genre.name }}
                    <span class="ml-auto text-xs text-muted-foreground">
                      {{
                        $t("genre_manage.on_n_of_items", [
                          option.itemIds.length,
                          items.length,
                        ])
                      }}
                    </span>
                    <Check
                      v-if="selectedGenreId === option.genre.item_id"
                      class="ml-2 h-4 w-4"
                    />
                  </CommandItem>
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t("cancel") }}
        </Button>
        <Button
          variant="destructive"
          :disabled="!selectedOption || loading"
          @click="handleRemove"
        >
          {{ $t("remove") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { preventOnScreenKeyboardOnOpen } from "@/helpers/dialog_focus";
import { api } from "@/plugins/api";
import type { Genre, MediaItemType } from "@/plugins/api/interfaces";
import { eventbus, type RemoveGenreDialogEvent } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { Check, ChevronsUpDown } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

interface GenreOption {
  genre: Genre;
  // the selected items that carry the genre
  itemIds: string[];
}

const { t } = useI18n();

const open = ref(false);
const popoverOpen = ref(false);
const loading = ref(false);
const loadingGenres = ref(false);
const items = ref<MediaItemType[]>([]);
const genreOptions = ref<GenreOption[]>([]);
const selectedGenreId = ref<string | null>(null);

const selectedOption = computed(() =>
  genreOptions.value.find((o) => o.genre.item_id === selectedGenreId.value),
);

const selectGenre = (option: GenreOption) => {
  selectedGenreId.value = option.genre.item_id;
  popoverOpen.value = false;
};

// the union of the genres of the selected items, most shared first
const loadGenreOptions = async (selected: MediaItemType[]) => {
  const perItem = await Promise.all(
    selected.map((item) =>
      api.getGenresForMediaItem(item.media_type, item.item_id),
    ),
  );
  const byGenre = new Map<string, GenreOption>();
  perItem.forEach((genres, index) => {
    for (const genre of genres) {
      const option = byGenre.get(genre.item_id) ?? { genre, itemIds: [] };
      option.itemIds.push(selected[index].item_id);
      byGenre.set(genre.item_id, option);
    }
  });
  return [...byGenre.values()].sort(
    (a, b) =>
      b.itemIds.length - a.itemIds.length ||
      a.genre.name.localeCompare(b.genre.name),
  );
};

const handleRemove = async () => {
  const option = selectedOption.value;
  if (!option || loading.value) return;
  loading.value = true;
  try {
    const affected = items.value.filter((item) =>
      option.itemIds.includes(item.item_id),
    );
    for (const item of affected) {
      await api.excludeGenreFromItem(
        option.genre.item_id,
        item.media_type,
        item.item_id,
      );
    }
    open.value = false;
    toast.success(
      t("genre_manage.remove_genre_success", [
        option.genre.name,
        affected.length,
      ]),
    );
    eventbus.emit("genreExcluded");
  } catch {
    toast.error(t("genre_manage.remove_genre_failed"));
  } finally {
    loading.value = false;
  }
};

const reset = () => {
  items.value = [];
  genreOptions.value = [];
  selectedGenreId.value = null;
  loading.value = false;
  popoverOpen.value = false;
};

watch(open, (v) => {
  store.dialogActive = v;
});

onMounted(() => {
  eventbus.on("removeGenreDialog", async (evt: RemoveGenreDialogEvent) => {
    reset();
    items.value = evt.items;
    open.value = true;
    loadingGenres.value = true;
    try {
      genreOptions.value = await loadGenreOptions(evt.items);
    } catch {
      toast.error(t("genre_manage.remove_genre_failed"));
      open.value = false;
    } finally {
      loadingGenres.value = false;
    }
  });
});

onBeforeUnmount(() => {
  eventbus.off("removeGenreDialog");
});
</script>
