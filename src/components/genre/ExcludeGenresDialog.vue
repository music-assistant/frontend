<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[520px]">
      <DialogHeader>
        <DialogTitle>
          {{
            $t(
              "genre_manage.exclude_genres_title",
              { count: rows.length },
              rows.length,
            )
          }}
        </DialogTitle>
        <DialogDescription>
          {{ $t("genre_manage.exclude_genres_description") }}
        </DialogDescription>
      </DialogHeader>
      <ul class="max-h-[40vh] space-y-1 overflow-y-auto text-sm">
        <li
          v-for="row in rows"
          :key="row.id"
          class="flex items-baseline justify-between gap-4"
        >
          <span class="font-medium [overflow-wrap:anywhere]">
            {{ row.displayName }}
          </span>
          <span class="shrink-0 text-muted-foreground">
            {{ countsText(row) }}
          </span>
        </li>
      </ul>
      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t("cancel") }}
        </Button>
        <Button
          variant="destructive"
          :disabled="loading"
          @click="emit('confirm')"
        >
          {{ $t("exclude_genre") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import type { GenreRow } from "@/components/genre/GenreDataTable.vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMediaCounts } from "@/helpers/genre_sources";

defineProps<{ rows: GenreRow[]; loading: boolean }>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ confirm: [] }>();

// counts arrive after the table does, so a row may not have them yet
const countsText = (row: GenreRow) =>
  row.trackCount === null
    ? ""
    : formatMediaCounts({
        track: row.trackCount,
        album: row.albumCount ?? 0,
        artist: row.artistCount ?? 0,
      });
</script>
