<template>
  <!-- laid out as the rows of the detail pages: art, name, time and menu -->
  <Item
    class="h-14 flex-nowrap gap-3 rounded-lg border-0 p-0 px-2 hover:bg-foreground/[0.05]"
    data-testid="bookmark-row"
  >
    <button
      type="button"
      class="flex h-full min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-50"
      :disabled="disabled"
      data-testid="bookmark-play"
      @click="emit('play')"
    >
      <ItemMedia class="size-10 rounded-md bg-primary/12">
        <BookmarkIcon
          :size="18"
          class="fill-primary text-primary"
          aria-hidden="true"
        />
      </ItemMedia>
      <ItemContent class="min-w-0 gap-0">
        <ItemTitle
          class="block w-full truncate text-[15px] leading-5"
          data-testid="bookmark-name"
        >
          {{ bookmark.name }}
        </ItemTitle>
      </ItemContent>
    </button>
    <ItemActions class="shrink-0 gap-3">
      <span
        class="min-w-11 shrink-0 text-right text-[13px] text-muted-foreground tabular-nums"
        data-testid="bookmark-position"
      >
        {{ position }}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button
            variant="ghost"
            size="icon-sm"
            class="size-7 rounded-full text-muted-foreground"
            :aria-label="`${$t('more_options')}: ${bookmark.name}`"
            data-testid="bookmark-menu"
          >
            <EllipsisVertical :size="16" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem :disabled="disabled" @click="emit('play')">
            <Play />
            {{ $t("play_from_position", { time: position }) }}
          </DropdownMenuItem>
          <template v-if="editable">
            <DropdownMenuItem
              data-testid="bookmark-rename"
              @click="emit('rename')"
            >
              <Pencil />
              {{ $t("rename_bookmark") }}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              data-testid="bookmark-delete"
              @click="emit('remove')"
            >
              <Trash2 />
              {{ $t("delete_bookmark") }}
            </DropdownMenuItem>
          </template>
        </DropdownMenuContent>
      </DropdownMenu>
    </ItemActions>
  </Item>
</template>

<script setup lang="ts">
import {
  Bookmark as BookmarkIcon,
  EllipsisVertical,
  Pencil,
  Play,
  Trash2,
} from "@lucide/vue";
import { computed } from "vue";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDuration } from "@/helpers/utils";
import type { MediaItemBookmark } from "@/plugins/api/interfaces";

export interface Props {
  bookmark: MediaItemBookmark;
  editable: boolean;
  disabled?: boolean;
}
const props = defineProps<Props>();
const emit = defineEmits<{
  play: [];
  rename: [];
  remove: [];
}>();

// where it plays from, in the whole item
const position = computed(() => formatDuration(props.bookmark.start));
</script>
