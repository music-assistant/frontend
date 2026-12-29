<template>
  <v-main
    id="cont"
    :class="[
      'main-layout',
      { 'main-layout--mobile': store.mobileLayout },
      { 'main-layout--frameless': store.frameless },
    ]"
  >
    <SidebarProvider class="min-h-0">
      <AppSidebar v-if="!store.frameless" />
      <SidebarInset>
        <div
          :class="[
            'content-section',
            { 'content-section--mobile': store.mobileLayout },
            { 'content-section--frameless': store.frameless },
            { 'party-view-active': route.meta.partyView === true },
          ]"
        >
          <router-view v-slot="{ Component }">
            <component :is="Component" />
          </router-view>
          <add-to-playlist-dialog />
          <audio-overlay-dialog />
          <create-playlist-dialog />
          <create-smart-playlist-dialog />
          <import-playlist-dialog />
          <migrate-playlist-dialog />
          <playlist-access-dialog />
          <share-link-dialog />
          <play-announcement-dialog />
          <merge-genre-dialog />
          <delete-genre-dialog />
          <link-genre-dialog />
          <remove-genre-dialog />
          <genre-image-dialog />
          <setup-flow-dialog />
          <player-rename-dialog />
          <player-merge-dialog />
          <multi-channel-player-dialog />
          <multi-channel-add-dialog />
          <add-group-dialog />
          <seasonal-wrap-dialog />
          <passkey-offer-dialog />
          <item-context-menu />
          <command-center />
          <!-- kept last so they portal after the other dialogs, which share
               their z-index, and a confirmation asked from one of them (e.g.
               the search popup) appears on top -->
          <stream-held-dialog />
          <dialog-delete-confirmation />
          <AddManualLink
            v-model="showEditItemDialog"
            :type="editItemType"
            :edit-item="editItem"
          />
        </div>
      </SidebarInset>
      <PlayerSelect />
      <TourOverlay />
    </SidebarProvider>
  </v-main>
</template>

<script lang="ts" setup>
import AddGroupDialog from "@/components/AddGroupDialog.vue";
import AddManualLink from "@/components/AddManualLink.vue";
import CommandCenter from "@/components/CommandCenter.vue";
import DialogDeleteConfirmation from "@/components/DialogDeleteConfirmation.vue";
import DeleteGenreDialog from "@/components/genre/DeleteGenreDialog.vue";
import GenreImageDialog from "@/components/genre/GenreImageDialog.vue";
import LinkGenreDialog from "@/components/genre/LinkGenreDialog.vue";
import MergeGenreDialog from "@/components/genre/MergeGenreDialog.vue";
import RemoveGenreDialog from "@/components/genre/RemoveGenreDialog.vue";
import MultiChannelAddDialog from "@/components/MultiChannelAddDialog.vue";
import MultiChannelPlayerDialog from "@/components/MultiChannelPlayerDialog.vue";
import AppSidebar from "@/components/navigation/AppSidebar.vue";
import PasskeyOfferDialog from "@/components/PasskeyOfferDialog.vue";
import PlayerMergeDialog from "@/components/PlayerMergeDialog.vue";
import PlayerRenameDialog from "@/components/PlayerRenameDialog.vue";
import SetupFlowDialog from "@/components/SetupFlowDialog.vue";
import SeasonalWrapDialog from "@/components/statistics/wrap/SeasonalWrapDialog.vue";
import StreamHeldDialog from "@/components/StreamHeldDialog.vue";
import TourOverlay from "@/components/tour/TourOverlay.vue";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import {
  MediaType,
  type Playlist,
  type Radio,
  type Track,
} from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import AddToPlaylistDialog from "./AddToPlaylistDialog.vue";
import AudioOverlayDialog from "./AudioOverlayDialog.vue";
import CreatePlaylistDialog from "./CreatePlaylistDialog.vue";
import CreateSmartPlaylistDialog from "./CreateSmartPlaylistDialog.vue";
import ImportPlaylistDialog from "./ImportPlaylistDialog.vue";
import ItemContextMenu from "./ItemContextMenu.vue";
import MigratePlaylistDialog from "./MigratePlaylistDialog.vue";
import PlayAnnouncementDialog from "./PlayAnnouncementDialog.vue";
import PlayerSelect from "./PlayerSelect.vue";
import PlaylistAccessDialog from "./PlaylistAccessDialog.vue";
import ShareLinkDialog from "./ShareLinkDialog.vue";

const route = useRoute();

const showEditItemDialog = ref(false);
const editItem = ref<Radio | Track | Playlist | undefined>(undefined);
const editItemType = ref<MediaType>(MediaType.RADIO);

onMounted(() => {
  eventbus.on("editItemDialog", (item: Radio | Track | Playlist) => {
    editItem.value = item;
    editItemType.value = item.media_type as MediaType;
    showEditItemDialog.value = true;
  });
  onBeforeUnmount(() => {
    eventbus.off("editItemDialog");
  });
});
</script>

<style scoped>
.main-layout {
  box-sizing: border-box;
  display: flex;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  /* Reset Vuetify's automatic padding that accounts for drawers */
  padding-top: var(--device-inset-top) !important;
  padding-right: var(--device-inset-right) !important;
  /* Vuetify measures the fixed footer. Its manual safe-area offset is not part
     of that measurement, so reserve both before sizing the page scroller. */
  padding-bottom: calc(
    var(--v-layout-bottom, 0px) + var(--device-inset-bottom)
  ) !important;
  padding-left: var(--device-inset-left) !important;
}

.main-layout--mobile,
.main-layout--frameless {
  /* Mobile chrome intentionally overlays the page; frameless has no chrome. */
  padding-bottom: 0 !important;
}

.content-section {
  /* contains absolutely positioned content, so it scrolls with the page */
  position: relative;
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  min-height: 0;
}

.content-section:has(.detail-hero--phone) {
  --listing-inset: 3.5rem;
}

.content-section--mobile {
  /* clears the bottom navigation plus the floating player bar above it */
  padding-bottom: var(--mobile-page-clearance);
}

/* the last rows scroll clear of a banner floating above the bars as well */
:root[data-bottom-banner] .content-section {
  padding-bottom: var(--bottom-banner-height);
}

:root[data-bottom-banner] .content-section--mobile {
  padding-bottom: calc(
    var(--mobile-page-clearance) + var(--bottom-banner-height)
  );
}

.content-section--frameless {
  padding-bottom: 0;
}
</style>
