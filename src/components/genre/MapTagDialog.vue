<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[520px]">
      <DialogHeader>
        <DialogTitle>{{ $t("genre_manage.map_tag_title") }}</DialogTitle>
        <DialogDescription>
          {{
            $t(
              "genre_manage.map_tag_description",
              { tags: tags.join(TAG_SEPARATOR), count: tags.length },
              tags.length,
            )
          }}
        </DialogDescription>
      </DialogHeader>
      <Popover v-model:open="popoverOpen">
        <PopoverTrigger as-child>
          <Button
            variant="outline"
            role="combobox"
            :aria-expanded="popoverOpen"
            class="w-full justify-between"
          >
            {{ $t("genre_manage.select_genres") }}
            <ChevronsUpDown class="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          class="w-[--reka-popover-trigger-width] p-0"
          @open-auto-focus="preventOnScreenKeyboardOnOpen"
        >
          <Command>
            <CommandInput :placeholder="$t('search')" />
            <CommandList class="max-h-[250px] overflow-y-auto">
              <CommandEmpty>{{ $t("no_content") }}</CommandEmpty>
              <CommandGroup>
                <CommandItem
                  v-for="genre in genres"
                  :key="genre.item_id"
                  :value="genre.name"
                  @select.prevent="toggleGenre(genre.item_id)"
                >
                  {{ genre.name }}
                  <Check
                    v-if="selectedIds.includes(genre.item_id)"
                    class="ml-auto h-4 w-4"
                  />
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <div v-if="selectedGenres.length" class="flex flex-wrap gap-2">
        <Badge
          v-for="genre in selectedGenres"
          :key="genre.item_id"
          variant="secondary"
          class="gap-1"
        >
          {{ genre.name }}
          <button
            type="button"
            :aria-label="$t('remove')"
            @click="toggleGenre(genre.item_id)"
          >
            <X />
          </button>
        </Badge>
      </div>
      <p v-else class="text-sm text-muted-foreground">
        {{ $t("genre_manage.map_tag_none") }}
      </p>
      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t("cancel") }}
        </Button>
        <Button :disabled="loading" @click="emit('confirm', selectedIds)">
          {{ $t("genre_manage.map_tag_confirm") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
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
  DialogDescription,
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
import type { Genre } from "@/plugins/api/interfaces";
import { Check, ChevronsUpDown, X } from "@lucide/vue";
import { computed, ref, watch } from "vue";

const TAG_SEPARATOR = ", ";

const props = defineProps<{
  tags: string[];
  // genre ids the tag resolves to now, to start from
  initialGenreIds: string[];
  loading: boolean;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ confirm: [genreIds: string[]] }>();

const popoverOpen = ref(false);
const genres = ref<Genre[]>([]);
const selectedIds = ref<string[]>([]);

const selectedGenres = computed(() =>
  genres.value.filter((genre) => selectedIds.value.includes(genre.item_id)),
);

const toggleGenre = (id: string) => {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((selected) => selected !== id)
    : [...selectedIds.value, id];
};

watch(open, async (isOpen) => {
  if (!isOpen) return;
  selectedIds.value = [...props.initialGenreIds];
  popoverOpen.value = false;
  // tags come from music metadata, so only the music genres apply
  genres.value = (await api.getLibraryGenres({ hide_empty: false })).filter(
    (genre) => !genre.content_type,
  );
});
</script>
