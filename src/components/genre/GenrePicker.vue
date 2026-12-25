<template>
  <Popover v-model:open="popoverOpen">
    <PopoverTrigger as-child>
      <Button
        variant="outline"
        role="combobox"
        :aria-expanded="popoverOpen"
        class="w-full justify-between"
      >
        <span class="truncate">
          {{ selectedName || $t("genre_manage.select_genre") }}
        </span>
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
              v-for="genre in choices"
              :key="genre.item_id"
              :value="genre.name"
              @select="pick(genre.item_id)"
            >
              {{ genre.name }}
              <Check v-if="genre.item_id === model" class="ml-auto h-4 w-4" />
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { preventOnScreenKeyboardOnOpen } from "@/helpers/dialog_focus";
import { api } from "@/plugins/api";
import type { Genre } from "@/plugins/api/interfaces";
import { Check, ChevronsUpDown } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";

const props = withDefaults(defineProps<{ excludeIds?: string[] }>(), {
  excludeIds: () => [],
});
const model = defineModel<string | null>({ default: null });

const popoverOpen = ref(false);
const genres = ref<Genre[]>([]);

const choices = computed(() =>
  genres.value.filter((genre) => !props.excludeIds.includes(genre.item_id)),
);
const selectedName = computed(
  () => genres.value.find((genre) => genre.item_id === model.value)?.name,
);

const pick = function (id: string) {
  model.value = id;
  popoverOpen.value = false;
};

onMounted(async () => {
  // tags come from music metadata, so only the music genres apply
  genres.value = (await api.getLibraryGenres({ hide_empty: false })).filter(
    (genre) => !genre.content_type,
  );
});
</script>
