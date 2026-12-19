<!--
  Dialog to edit the rules of an existing smart playlist.
-->
<template>
  <Dialog v-model:open="showDialog">
    <DialogContent
      class="sp-fluid max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-[560px]"
    >
      <DialogHeader>
        <DialogTitle class="mb-2">
          {{ $t("smart_playlist.edit_rules") }}
        </DialogTitle>
      </DialogHeader>

      <div
        v-if="loading"
        class="py-8 text-center text-muted-foreground text-sm"
      >
        {{ $t("loading") }}
      </div>

      <div v-else class="flex min-h-0 flex-col gap-3 py-2">
        <div class="flex flex-col gap-2">
          <Label for="sp-edit-name">{{
            $t("smart_playlist.name_label")
          }}</Label>
          <Input id="sp-edit-name" v-model="name" :disabled="!canRename" />
        </div>

        <div
          class="max-h-[60vh] min-h-0 overflow-x-hidden overflow-y-auto -mx-6 px-6"
        >
          <SmartPlaylistRulesForm
            ref="rulesForm"
            :initial-rules="loadedRules"
            :initial-source-mode="initialSourceMode"
            :initial-artist-items="loadedArtistItems"
            :initial-album-items="loadedAlbumItems"
            :initial-excluded-artist-items="loadedExcludedArtistItems"
            :initial-excluded-album-items="loadedExcludedAlbumItems"
            :initial-source-playlist-dynamics="loadedSourcePlaylistDynamics"
            lock-type
            @track-count-update="onTrackCountUpdate"
          />
        </div>

        <SmartPlaylistTrackCountDisplay
          :mode="rulesForm?.mode ?? 'library'"
          :is-counting-tracks="isCountingTracks"
          :matching-track-count="matchingTrackCount"
          :matching-duration="matchingDuration"
        />
        <div v-if="rulesForm?.mode === 'sources'" class="flex flex-col gap-2">
          <p class="text-xs text-muted-foreground">
            {{ $t("smart_playlist.cleanup_sources_hint") }}
          </p>
          <Button
            variant="outline"
            :disabled="isSaving"
            @click="cleanMissingSources"
          >
            {{ $t("smart_playlist.cleanup_sources") }}
          </Button>
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" @click="showDialog = false">
          {{ $t("close") }}
        </Button>
        <Button
          :disabled="
            loading || isSaving || (!rulesForm?.hasChanges && !nameDirty)
          "
          @click="doSave"
        >
          <span v-if="isSaving">{{ $t("smart_playlist.saving") }}</span>
          <span v-else>{{ $t("settings.save") }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { toast } from "vue-sonner";

import SmartPlaylistRulesForm from "@/components/smart_playlist/SmartPlaylistRulesForm.vue";
import SmartPlaylistTrackCountDisplay from "@/components/smart_playlist/SmartPlaylistTrackCountDisplay.vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { canManagePlaylist } from "@/helpers/playlist_access";
import api, { ApiCommandError } from "@/plugins/api";
import {
  type Playlist,
  Scope,
  type SmartPlaylistRules,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";

export interface Props {
  dbPlaylistId: string;
  playlist: Playlist;
}

const props = defineProps<Props>();
const emit = defineEmits<{ (e: "saved"): void }>();

const showDialog = defineModel<boolean>("open", { default: false });

const loading = ref(false);
const isSaving = ref(false);
const name = ref("");

// a collaborator may change the rules, the name stays with the owner
const canRename = computed(() =>
  canManagePlaylist(
    props.playlist,
    store.currentUser,
    authManager.hasScope(Scope.LIBRARY_MANAGE),
  ),
);
const nameDirty = computed(
  () =>
    canRename.value &&
    name.value.trim() !== "" &&
    name.value.trim() !== props.playlist.name,
);
const matchingTrackCount = ref<number | null>(null);
const matchingDuration = ref<number | null>(null);
const isCountingTracks = ref(false);
const rulesForm = ref<InstanceType<typeof SmartPlaylistRulesForm>>();

const loadedRules = ref<SmartPlaylistRules | null>(null);
const initialSourceMode = ref(false);
const loadedArtistItems = ref<{ id: number; name: string }[]>([]);
const loadedAlbumItems = ref<{ id: number; name: string }[]>([]);
const loadedExcludedArtistItems = ref<{ id: number; name: string }[]>([]);
const loadedExcludedAlbumItems = ref<{ id: number; name: string }[]>([]);
const loadedSourcePlaylistDynamics = ref<Record<string, boolean>>({});

function resetDialogState() {
  loading.value = false;
  isSaving.value = false;
  name.value = "";
  matchingTrackCount.value = null;
  matchingDuration.value = null;
  isCountingTracks.value = false;
  loadedRules.value = null;
  initialSourceMode.value = false;
  loadedArtistItems.value = [];
  loadedAlbumItems.value = [];
  loadedExcludedArtistItems.value = [];
  loadedExcludedAlbumItems.value = [];
  loadedSourcePlaylistDynamics.value = {};
}

async function loadSourcePlaylistDynamics(
  uris: string[],
): Promise<Record<string, boolean>> {
  const sources = uris.flatMap((uri) => {
    const match = /^([^:]+)(?::\/\/playlist\/|:playlist:)(.+)$/.exec(uri);
    return match ? [{ uri, provider: match[1], itemId: match[2] }] : [];
  });
  const result: Record<string, boolean> = {};
  const pageSize = 500;
  for (let offset = 0; sources.length; offset += pageSize) {
    const playlists = await api.getLibraryPlaylists(
      undefined,
      undefined,
      pageSize,
      offset,
    );
    for (const playlist of playlists) {
      for (let i = sources.length - 1; i >= 0; i--) {
        const source = sources[i];
        if (
          (source.provider === "library" &&
            source.itemId === playlist.item_id) ||
          playlist.provider_mappings.some(
            (mapping) =>
              mapping.item_id === source.itemId &&
              (mapping.provider_instance === source.provider ||
                mapping.provider_domain === source.provider),
          )
        ) {
          result[source.uri] = playlist.is_dynamic;
          sources.splice(i, 1);
        }
      }
    }
    if (playlists.length < pageSize) break;
  }
  return result;
}

let loadRequest = 0;
watch(showDialog, async (open) => {
  const request = ++loadRequest;
  if (open) {
    loading.value = true;
    name.value = props.playlist.name;
    loadedRules.value = null;
    initialSourceMode.value = false;
    loadedArtistItems.value = [];
    loadedAlbumItems.value = [];
    loadedExcludedArtistItems.value = [];
    loadedExcludedAlbumItems.value = [];
    loadedSourcePlaylistDynamics.value = {};

    try {
      let fetchedRules: SmartPlaylistRules | null;
      let sourceMode = false;
      try {
        fetchedRules = await api.getSmartPlaylistRules(props.dbPlaylistId);
      } catch (error) {
        if (!(error instanceof ApiCommandError) || error.error_code !== 22) {
          throw error;
        }
        fetchedRules = await api.getSmartPlaylistEditRules(props.dbPlaylistId);
        sourceMode = true;
      }
      if (request !== loadRequest) return;
      initialSourceMode.value = sourceMode;

      if (fetchedRules) {
        const dynamics = await loadSourcePlaylistDynamics(
          fetchedRules.source_uris ?? [],
        );
        if (request !== loadRequest) return;
        loadedSourcePlaylistDynamics.value = dynamics;
        await Promise.all([
          ...fetchedRules.artist_ids.map(async (id) => {
            const nameFromRules = fetchedRules.artist_names?.[id];
            if (nameFromRules) {
              loadedArtistItems.value.push({ id, name: nameFromRules });
              return;
            }
            try {
              const artist = await api.getArtist(String(id), "library");
              loadedArtistItems.value.push({ id, name: artist.name });
            } catch {
              loadedArtistItems.value.push({ id, name: String(id) });
            }
          }),
          ...fetchedRules.album_ids.map(async (id) => {
            const nameFromRules = fetchedRules.album_names?.[id];
            if (nameFromRules) {
              loadedAlbumItems.value.push({ id, name: nameFromRules });
              return;
            }
            try {
              const album = await api.getAlbum(String(id), "library");
              loadedAlbumItems.value.push({ id, name: album.name });
            } catch {
              loadedAlbumItems.value.push({ id, name: String(id) });
            }
          }),
          ...(fetchedRules.excluded_artist_ids ?? []).map(async (id) => {
            const nameFromRules = fetchedRules.excluded_artist_names?.[id];
            if (nameFromRules) {
              loadedExcludedArtistItems.value.push({ id, name: nameFromRules });
              return;
            }
            try {
              const artist = await api.getArtist(String(id), "library");
              loadedExcludedArtistItems.value.push({ id, name: artist.name });
            } catch {
              loadedExcludedArtistItems.value.push({ id, name: String(id) });
            }
          }),
          ...(fetchedRules.excluded_album_ids ?? []).map(async (id) => {
            const nameFromRules = fetchedRules.excluded_album_names?.[id];
            if (nameFromRules) {
              loadedExcludedAlbumItems.value.push({ id, name: nameFromRules });
              return;
            }
            try {
              const album = await api.getAlbum(String(id), "library");
              loadedExcludedAlbumItems.value.push({ id, name: album.name });
            } catch {
              loadedExcludedAlbumItems.value.push({ id, name: String(id) });
            }
          }),
        ]);
        if (request !== loadRequest) return;
        loadedRules.value = fetchedRules;
      }
    } catch (e) {
      if (request !== loadRequest) return;
      loadedRules.value = null;
      toast.error(String(e));
      showDialog.value = false;
    }
    loading.value = false;
  } else {
    resetDialogState();
  }
});

function onTrackCountUpdate(
  count: number | null,
  duration: number | null,
  counting: boolean,
) {
  matchingTrackCount.value = count;
  matchingDuration.value = duration;
  isCountingTracks.value = counting;
}

async function cleanMissingSources() {
  if (isSaving.value || !rulesForm.value) return;
  isSaving.value = true;
  try {
    await api.cleanSmartPlaylistMissingSources(
      props.dbPlaylistId,
      rulesForm.value.getFinalRules(),
    );
    toast.success($t("smart_playlist.cleanup_sources_done"));
    showDialog.value = false;
    emit("saved");
  } catch (error) {
    toast.error(String(error));
  } finally {
    isSaving.value = false;
  }
}

async function doSave() {
  if (isSaving.value) return;
  if (rulesForm.value!.hasChanges) {
    const errors = rulesForm.value!.validate();
    if (errors.length) {
      toast.error(errors[0]);
      return;
    }
  }
  const trimmedName = name.value.trim();
  if (!trimmedName) {
    toast.error($t("smart_playlist.name_required"));
    return;
  }
  isSaving.value = true;
  try {
    let updatedPlaylist = props.playlist;
    if (rulesForm.value!.hasChanges) {
      const finalRules = rulesForm.value!.getFinalRules();
      await api.updateSmartPlaylistRules(props.dbPlaylistId, finalRules);
      if (nameDirty.value) {
        updatedPlaylist = await api.getPlaylist(props.dbPlaylistId, "library");
      }
    }
    if (nameDirty.value) {
      await api.updatePlaylist(
        props.dbPlaylistId,
        { ...updatedPlaylist, name: trimmedName },
        true,
      );
    }
    toast.success($t("smart_playlist.edited", { name: trimmedName }));
    showDialog.value = false;
    emit("saved");
  } catch (e) {
    toast.error(String(e));
  } finally {
    isSaving.value = false;
  }
}
</script>
