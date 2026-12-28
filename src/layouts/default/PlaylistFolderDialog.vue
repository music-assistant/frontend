<!--
  Global dialog to file a Music Assistant playlist under a folder name.
  Steering through the centralized eventbus like the playlist access dialog,
  so it can be opened from the detail page and listings alike.
-->
<template>
  <Dialog :key="dialogKey" v-model:open="showDialog">
    <DialogContent class="sm:max-w-[480px]">
      <DialogHeader>
        <DialogTitle>
          {{ $t("playlist_folder.title", { name: playlist?.name ?? "" }) }}
        </DialogTitle>
        <DialogDescription>
          {{ $t("playlist_folder.description") }}
        </DialogDescription>
      </DialogHeader>
      <form id="form-playlist-folder" @submit.prevent="save">
        <FieldGroup>
          <Field>
            <FieldLabel for="playlist-folder-name">
              {{ $t("playlist_folder.name") }}
            </FieldLabel>
            <Combobox
              :model-value="folder"
              open-on-click
              ignore-filter
              @update:model-value="onPick"
            >
              <ComboboxAnchor class="w-full">
                <ComboboxInput
                  id="playlist-folder-name"
                  :placeholder="$t('playlist_folder.name_hint')"
                  @input="onInput"
                />
                <ComboboxTrigger />
              </ComboboxAnchor>
              <ComboboxList>
                <ComboboxItem
                  :value="UNFILED_FOLDER"
                  :text-value="$t('playlist_folder.none')"
                >
                  {{ $t("playlist_folder.none") }}
                  <ComboboxItemIndicator />
                </ComboboxItem>
                <ComboboxItem
                  v-for="name in filteredFolders"
                  :key="name"
                  :value="name"
                  :text-value="name"
                >
                  <Folder class="size-4" />
                  {{ name }}
                  <ComboboxItemIndicator />
                </ComboboxItem>
              </ComboboxList>
            </Combobox>
            <FieldDescription>
              {{ $t("playlist_folder.name_hint") }}
            </FieldDescription>
          </Field>
        </FieldGroup>
        <DialogFooter>
          <DialogClose as-child>
            <Button variant="outline">{{ $t("cancel") }}</Button>
          </DialogClose>
          <Button type="submit" form="form-playlist-folder" :disabled="saving">
            {{ $t("save") }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxAnchor,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { UNFILED_FOLDER } from "@/helpers/playlist_folders";
import { api } from "@/plugins/api";
import type { Playlist } from "@/plugins/api/interfaces";
import { type PlaylistFolderDialogEvent, eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { Folder } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { toast } from "vue-sonner";

const showDialog = ref(false);
// force Dialog remount via dynamic key (see PlaylistAccessDialog)
const dialogKey = ref(0);
const playlist = ref<Playlist>();
const folderNames = ref<string[]>([]);
const folder = ref<string>("");
const saving = ref(false);

const filteredFolders = computed(() => {
  const query = folder.value.trim().toLowerCase();
  if (!query) return folderNames.value;
  return folderNames.value.filter((name) => name.toLowerCase().includes(query));
});

watch(showDialog, (open) => {
  store.dialogActive = open;
});

onMounted(() => {
  eventbus.on("playlistFolderDialog", (evt: PlaylistFolderDialogEvent) => {
    playlist.value = evt.playlist;
    folder.value = evt.playlist.folder ?? UNFILED_FOLDER;
    dialogKey.value++;
    showDialog.value = true;
    loadFolders();
  });
});

onBeforeUnmount(() => {
  eventbus.off("playlistFolderDialog");
});

const onInput = (event: Event) => {
  folder.value = (event.target as HTMLInputElement).value;
};

const onPick = (value: unknown) => {
  folder.value = typeof value === "string" ? value : UNFILED_FOLDER;
};

const loadFolders = async () => {
  try {
    folderNames.value = await api.getPlaylistFolders();
  } catch {
    folderNames.value = [];
  }
};

const save = async () => {
  if (!playlist.value) return;
  saving.value = true;
  try {
    const updated = await api.setPlaylistFolder(
      playlist.value.item_id,
      folder.value.trim(),
    );
    playlist.value.folder = updated.folder;
    toast.success($t("playlist_folder.updated"));
    showDialog.value = false;
  } catch (err) {
    toast.error(String(err));
  } finally {
    saving.value = false;
  }
};
</script>
