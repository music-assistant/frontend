<!--
  Global dialog to add item(s) to a playlist.
  Because this dialog can be called from various places throughout the app,
  we steer its visibility through the centralized eventbus.
-->
<template>
  <Sheet v-model:open="show">
    <SheetContent
      side="bottom"
      class="h-[85vh] flex flex-col p-0"
      @open-auto-focus="preventOnScreenKeyboardOnOpen"
    >
      <!-- right padding keeps the search box clear of the sheet's close button -->
      <SheetHeader
        class="flex-row items-center gap-3 border-b py-1.5 pl-4 pr-12"
      >
        <ListPlus class="size-5 shrink-0 opacity-80" />
        <SheetTitle class="truncate">{{ $t(title) }}</SheetTitle>
        <SearchInput
          v-model="search"
          clearable
          autocomplete="off"
          class="ml-auto max-w-40 min-w-24 flex-1 sm:max-w-64"
          :placeholder="$t('search')"
          :aria-label="$t('search')"
        />
      </SheetHeader>
      <SheetDescription class="sr-only">
        {{ $t(title) }}
      </SheetDescription>

      <ScrollArea class="h-full max-h-full overflow-hidden flex-1">
        <div class="playlist-list pt-2">
          <button
            v-for="playlist of filteredPlaylists"
            :key="playlist.item_id"
            type="button"
            class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent"
            @click="addToPlaylist(playlist)"
          >
            <div class="shrink-0">
              <MediaItemThumb :item="playlist" :size="50" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-medium">
                {{ playlist.name }}
              </div>
              <div class="truncate text-xs text-muted-foreground">
                {{ playlist.owner }}
              </div>
            </div>
            <provider-icon
              v-if="playlist.provider_mappings"
              :domain="playlist.provider_mappings[0].provider_domain"
              :size="20"
              class="shrink-0"
            />
          </button>
          <p
            v-if="search.trim() && !filteredPlaylists.length"
            class="px-4 py-2.5 text-sm text-muted-foreground"
          >
            {{ $t("no_content_filter") }}
          </p>

          <div class="py-4">
            <Separator />
          </div>

          <button
            v-for="providerId of createPlaylistProviders"
            :key="providerId"
            class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent"
            @click="newPlaylist(providerId)"
          >
            <div class="shrink-0">
              <provider-icon
                :domain="api.providers[providerId].domain"
                :size="50"
              />
            </div>
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-medium">
                {{ $t("new_playlist") }}
              </div>
              <div class="truncate text-xs text-muted-foreground">
                {{ $t("create_playlist_on", [api.providers[providerId].name]) }}
              </div>
            </div>
            <provider-icon
              :domain="api.providers[providerId].domain"
              :size="20"
              class="shrink-0"
            />
          </button>
        </div>
      </ScrollArea>
    </SheetContent>
  </Sheet>

  <Dialog v-model:open="showNameDialog">
    <!-- the sheet above sits at z-100000, so the name dialog has to clear it -->
    <DialogContent class="sm:max-w-[420px] z-[100001]">
      <DialogHeader>
        <DialogTitle>{{ $t("new_playlist") }}</DialogTitle>
      </DialogHeader>
      <form
        id="new-playlist-name-form"
        class="py-2"
        @submit.prevent="confirmNewPlaylist"
      >
        <label for="new-playlist-name" class="mb-2 block text-sm font-medium">{{
          $t("new_playlist_name")
        }}</label>
        <Input
          id="new-playlist-name"
          v-model="newPlaylistName"
          autocomplete="off"
          autofocus
        />
      </form>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          @click="showNameDialog = false"
          >{{ $t("cancel") }}</Button
        >
        <Button
          type="submit"
          form="new-playlist-name-form"
          :disabled="!newPlaylistName.trim()"
          >{{ $t("create") }}</Button
        >
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SearchInput } from "@/components/ui/search-input";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { preventOnScreenKeyboardOnOpen } from "@/helpers/dialog_focus";
import { canEditPlaylistItems } from "@/helpers/playlist_access";
import { mayWriteToSource } from "@/helpers/provider_access";
import api from "@/plugins/api";
import type {
  MediaItemType,
  MediaItemTypeOrItemMapping,
  Playlist,
  ProviderInstance,
} from "@/plugins/api/interfaces";
import { MediaType, ProviderFeature, Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { eventbus, PlaylistDialogEvent } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { ListPlus } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

const PLAYLIST_PAGE_SIZE = 500;

const show = ref<boolean>(false);
const playlists = ref<Playlist[]>([]);
const createPlaylistProviders = ref<string[]>([]);
const parentItem = ref<MediaItemType>();
const selectedItems = ref<MediaItemTypeOrItemMapping[]>([]);
const showNameDialog = ref(false);
const newPlaylistName = ref("");
const newPlaylistProvider = ref<ProviderInstance>();
const search = ref("");
const queueId = ref<string>();
const unavailableCount = ref(0);

const title = computed(() =>
  queueId.value ? "add_queue_to_playlist" : "add_playlist",
);

// the playlist the items were picked from, whose listing the server can reuse
const sourceUri = computed(() =>
  parentItem.value?.media_type === MediaType.PLAYLIST
    ? parentItem.value.uri
    : undefined,
);

const filteredPlaylists = computed(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return playlists.value;
  return playlists.value.filter((playlist) =>
    [playlist.name, playlist.owner].some((text) =>
      text.toLowerCase().includes(query),
    ),
  );
});

watch(show, (open) => {
  store.dialogActive = open;
});

onMounted(() => {
  eventbus.on("playlistdialog", async (evt: PlaylistDialogEvent) => {
    show.value = true;
    search.value = "";
    queueId.value = evt.queueId;
    parentItem.value = evt.parentItem;
    unavailableCount.value = evt.unavailableCount ?? 0;
    playlists.value = [];
    createPlaylistProviders.value = [];
    selectedItems.value = evt.queueId
      ? await fetchQueueReferenceItem(evt.queueId)
      : evt.items;
    await fetchPlaylists();
  });
  onBeforeUnmount(() => {
    eventbus.off("playlistdialog");
  });
});

/** The queue's first item, which decides what playlists it may go into. */
const fetchQueueReferenceItem = async function (id: string) {
  const [first] = await api.getPlayerQueueItems(id, 1, 0);
  return first?.media_item ? [first.media_item] : [];
};

const fetchPlaylists = async function () {
  // get all (editable) playlists that are suitable as target
  playlists.value = [];
  createPlaylistProviders.value = [];
  const playlistResults = await fetchAllLibraryPlaylists();
  const selected = selectedItems.value.length
    ? selectedItems.value[0]
    : undefined;

  if (!selected) return;
  // an itemmapping carries no provider mappings, resolve it to the full item
  const refItem =
    "provider_mappings" in selected
      ? selected
      : await api.getItem(
          selected.media_type,
          selected.item_id,
          selected.provider,
        );
  // a browse folder has no provider mappings and can not be added to a playlist
  if (!("provider_mappings" in refItem)) return;

  for (const playlist of playlistResults) {
    // skip unavailable playlists
    if (!playlist.provider_mappings.filter((x) => x.available).length) continue;
    // skip playlists the user may not add to
    if (
      !canEditPlaylistItems(
        playlist,
        store.currentUser,
        authManager.hasScope(Scope.LIBRARY_MANAGE),
        api.providers,
      )
    )
      continue;
    // skip playlist that is currently opened (=parentItem)
    if (
      parentItem.value &&
      parentItem.value.media_type === MediaType.PLAYLIST &&
      playlist.item_id === parentItem.value.item_id
    )
      continue;
    const _supported_mediatypes = playlist.supported_mediatypes;
    if (_supported_mediatypes.includes(MediaType.TRACK))
      // backend unwraps albums to individual tracks
      _supported_mediatypes.push(MediaType.ALBUM);
    if (!_supported_mediatypes.includes(refItem.media_type)) {
      // target playlist doesn't support media type
      continue;
    }

    const playListProvider =
      api.providers[playlist.provider_mappings[0].provider_instance];

    // either the refItem has a provider match or builtin provider or streaming provider
    if (
      playListProvider &&
      (playListProvider.domain == "builtin" ||
        playListProvider.is_streaming_provider ||
        refItem?.provider_mappings.filter(
          (x) => x.provider_instance == playListProvider.instance_id,
        ).length)
    ) {
      playlists.value.push(playlist);
    }
  }
  // determine which providers may be used to create a new playlist
  for (const provider of Object.values(api.providers)) {
    if (!mayWriteToSource(provider, store.currentUser)) continue;
    // filter suitable create provider base on media_type
    if (
      // album is unwrapped to individual tracks by backend
      (refItem.media_type == MediaType.TRACK ||
        refItem.media_type == MediaType.ALBUM) &&
      !provider.supported_features.includes(ProviderFeature.PLAYLIST_CREATE) &&
      !provider.supported_features.includes(
        ProviderFeature.PLAYLIST_CREATE_TRACKS,
      )
    )
      continue;
    if (
      refItem.media_type == MediaType.AUDIOBOOK &&
      !provider.supported_features.includes(
        ProviderFeature.PLAYLIST_CREATE_AUDIOBOOKS,
      )
    )
      continue;
    if (
      refItem.media_type == MediaType.PODCAST_EPISODE &&
      !provider.supported_features.includes(
        ProviderFeature.PLAYLIST_CREATE_PODCAST_EPISODES,
      )
    )
      continue;
    if (
      refItem.media_type == MediaType.RADIO &&
      !provider.supported_features.includes(
        ProviderFeature.PLAYLIST_CREATE_RADIOS,
      )
    )
      continue;
    if (
      !provider.supported_features.includes(
        ProviderFeature.PLAYLIST_TRACKS_EDIT,
      )
    )
      continue;
    // either the refItem has a provider match or builtin provider
    if (
      provider.domain == "builtin" ||
      provider.is_streaming_provider ||
      refItem?.provider_mappings.filter(
        (x) => x.provider_instance == provider.instance_id,
      ).length
    ) {
      createPlaylistProviders.value.push(provider.instance_id);
    }
  }
};
const addToPlaylist = async function (value: MediaItemType) {
  // add the queue or the selected item(s) to the playlist
  if (queueId.value) {
    api.queueCommandAddToPlaylist(queueId.value, value.item_id);
  } else {
    api.addPlaylistTracks(
      value.item_id,
      selectedItems.value.map((x) => x.uri),
      sourceUri.value,
      unavailableCount.value
        ? $t("playlist_unavailable_left_out", unavailableCount.value, {
            named: { count: unavailableCount.value },
          })
        : undefined,
    );
  }
  close();
};
const newPlaylist = function (provId: string) {
  const refItem = selectedItems.value.length
    ? selectedItems.value[0]
    : undefined;
  if (!refItem) return;
  const provider = api.getProvider(provId);
  if (!provider) return;
  newPlaylistProvider.value = provider;
  newPlaylistName.value = "";
  showNameDialog.value = true;
};

const confirmNewPlaylist = async function () {
  const name = newPlaylistName.value.trim();
  const provider = newPlaylistProvider.value;
  if (!name || !provider) return;
  showNameDialog.value = false;
  await createNamedPlaylist(name, provider);
};

const close = function () {
  show.value = false;
};

/** Creates the playlist on the provider and adds the selected item(s) to it. */
async function createNamedPlaylist(name: string, provider: ProviderInstance) {
  const refItem = selectedItems.value[0];
  let supportedMediaTypes: MediaType[] = [];
  if (
    provider.supported_features.includes(ProviderFeature.PLAYLIST_CREATE_MIXED)
  ) {
    // if the provider supports mixed playlists, we always create a playlist for all
    // supported media types
    if (
      provider.supported_features.includes(ProviderFeature.PLAYLIST_CREATE) ||
      provider.supported_features.includes(
        ProviderFeature.PLAYLIST_CREATE_TRACKS,
      )
    )
      supportedMediaTypes.push(MediaType.TRACK);
    if (
      provider.supported_features.includes(
        ProviderFeature.PLAYLIST_CREATE_AUDIOBOOKS,
      )
    )
      supportedMediaTypes.push(MediaType.AUDIOBOOK);
    if (
      provider.supported_features.includes(
        ProviderFeature.PLAYLIST_CREATE_PODCAST_EPISODES,
      )
    )
      supportedMediaTypes.push(MediaType.PODCAST_EPISODE);
    if (
      provider.supported_features.includes(
        ProviderFeature.PLAYLIST_CREATE_RADIOS,
      )
    )
      supportedMediaTypes.push(MediaType.RADIO);
  } else {
    // otherwise the playlist must support the mediatype of the selected item
    supportedMediaTypes = [refItem.media_type];
  }
  const playlist = await api.createPlaylist(
    name,
    provider.instance_id,
    supportedMediaTypes,
  );
  addToPlaylist(playlist);
}

/** Every library playlist, also beyond the one page a listing returns. */
async function fetchAllLibraryPlaylists(): Promise<Playlist[]> {
  const all: Playlist[] = [];
  let page: Playlist[];
  do {
    page = await api.getLibraryPlaylists(
      undefined,
      undefined,
      PLAYLIST_PAGE_SIZE,
      all.length,
    );
    all.push(...page);
  } while (page.length === PLAYLIST_PAGE_SIZE);
  return all;
}
</script>

<style scoped>
.playlist-list {
  padding-bottom: calc(2rem + var(--device-inset-bottom));
}
</style>
