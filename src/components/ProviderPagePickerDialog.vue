<template>
  <Dialog :open="open" @update:open="(value) => value || emit('done', [])">
    <DialogContent
      class="sm:max-w-[560px]"
      @open-auto-focus="preventOnScreenKeyboardOnOpen"
    >
      <DialogHeader>
        <DialogTitle
          class="flex min-w-0 items-center gap-2 max-sm:justify-center"
        >
          <ProviderIcon v-if="domain" :domain="domain" :size="24" hide-title />
          <span class="truncate">{{ label }}</span>
        </DialogTitle>
        <DialogDescription>
          {{ $t("provider_pages.pick_description") }}
        </DialogDescription>
      </DialogHeader>
      <MediaSearch
        :input-id="inputId"
        :allowed-media-types="mediaTypes"
        :exclude-uris="chosenUris"
        @select="choose"
      />
      <div
        v-if="chosen.length"
        class="flex max-h-52 flex-col gap-2 overflow-y-auto overscroll-contain"
      >
        <button
          v-for="item in chosen"
          :key="item.uri"
          type="button"
          class="bg-muted hover:bg-accent focus-visible:ring-ring grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none"
          :aria-label="$t('provider_pages.pick_remove', [item.name])"
          @click="remove(item.uri)"
        >
          <span class="flex min-w-0 flex-col">
            <strong class="truncate">{{ item.name }}</strong>
            <small class="text-muted-foreground truncate">
              {{ subtitle(item) }}
            </small>
          </span>
          <X class="text-muted-foreground size-4 shrink-0" />
        </button>
      </div>
      <p v-else class="text-muted-foreground text-sm">
        {{ $t("provider_pages.pick_nothing") }}
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" @click="emit('done', [])">
          {{ $t("cancel") }}
        </Button>
        <Button
          type="button"
          :disabled="!chosen.length"
          @click="emit('done', chosenUris)"
        >
          {{ $t("add") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import MediaSearch from "@/components/MediaSearch.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { preventOnScreenKeyboardOnOpen } from "@/helpers/dialog_focus";
import { getArtistsString } from "@/helpers/utils";
import type {
  MediaItemTypeOrItemMapping,
  MediaType,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { X } from "@lucide/vue";
import { computed, onBeforeUnmount, ref, useId, watch } from "vue";

const props = defineProps<{
  open: boolean;
  // the provider and the label of the page the user picks for
  domain?: string;
  label: string;
  mediaTypes: MediaType[];
  multiple: boolean;
}>();

const emit = defineEmits<{
  // the uris of the items the user added, none when they cancelled
  done: [uris: string[]];
}>();

const inputId = useId();
const chosen = ref<MediaItemTypeOrItemMapping[]>([]);
const chosenUris = computed(() => chosen.value.map((item) => item.uri));

watch(
  () => props.open,
  (open) => {
    store.dialogActive = open;
    if (open) chosen.value = [];
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (props.open) store.dialogActive = false;
});

function choose(item: MediaItemTypeOrItemMapping) {
  chosen.value = props.multiple ? [...chosen.value, item] : [item];
}

function remove(uri: string) {
  chosen.value = chosen.value.filter((item) => item.uri !== uri);
}

function subtitle(item: MediaItemTypeOrItemMapping) {
  const type = $t(item.media_type);
  return "artists" in item && item.artists.length
    ? `${type} • ${getArtistsString(item.artists)}`
    : type;
}
</script>
