import type { InterfaceSettingsPage } from "@/composables/useInterfaceSettings";
import {
  AUDIOBOOK_ARTIST_LISTING_ROUTE,
  AUDIOBOOK_ARTIST_ROUTE,
  PLAYLIST_FOLDER_ROUTE,
} from "@/helpers/author_narrator";
import { getDashboardViewerNavigationRedirect } from "@/helpers/dashboard_viewer_access";
import { getGuestNavigationRedirect } from "@/helpers/guest_access";
import { DASHBOARD_VIEWER_PATH_STORAGE_KEY } from "@/helpers/guest_session";
import { returnedByHistory } from "@/helpers/navigation";
import { AI_DOMAIN, type SettingsPageId } from "@/helpers/settings_pages";
import { providerListRoute } from "@/helpers/settings_sections";
import { parseStatisticsPeriod } from "@/helpers/statistics_period";
import { $t } from "@/plugins/i18n";
import { nextTick, watch } from "vue";
import {
  createRouter,
  createWebHashHistory,
  type RouteLocationNormalized,
  type RouteRecordRaw,
} from "vue-router";
import { toast } from "vue-sonner";
import { api, ConnectionState } from "./api";
import { ProviderType, Scope } from "./api/interfaces";
import { authManager } from "./auth";
import { createHAHistory, isInHAAppPanel } from "./homeassistant_history";
import { store } from "./store";

declare module "vue-router" {
  interface RouteMeta {
    // only a role granting this scope may open the route
    requiresScope?: Scope;
  }
}

// the url's params and query together as the view's props, e.g. the album a
// track was opened from
const paramsAndQueryProps = (route: {
  params: Record<string, string | string[]>;
  query: Record<string, string | (string | null)[] | null | undefined>;
}) => ({ ...route.params, ...route.query });

// the earlier addresses of the settings pages, which links and bookmarks may
// still use, with the routes of the pages
const MOVED_SETTINGS_PAGES: Readonly<Record<string, string>> = {
  library: "librarysettings",
  genremanagement: "genremanagement",
  metadata: "metadataproviders",
  "music/metadata/settings": "metadataproviders",
  "audio-analysis": "audioanalysisproviders",
  "music/audio-analysis/status": "audioanalysisproviders",
  playback: "playbacksettings",
  network: "networksettings",
  "remote-access": "remoteaccesssettings",
  storage: "storagesettings",
  "home-assistant": "homeassistantsettings",
  tasks: "backgroundtasks",
  "tasks/settings": "backgroundtasks",
  "system/tasks/settings": "backgroundtasks",
  diagnostics: "diagnostics",
  [`editcore/${AI_DOMAIN}`]: "aisettings",
};

export const routes: RouteRecordRaw[] = [
  {
    path: "/guest",
    component: () => import("@/layouts/GuestLayout.vue"),
    children: [
      {
        path: "",
        name: "guest",
        component: () =>
          import(/* webpackChunkName: "guest" */ "@/views/GuestEntryView.vue"),
      },
      {
        path: "party",
        name: "guest-party",
        meta: { disableMediaSession: true },
        component: () =>
          import(/* webpackChunkName: "guest" */ "@/views/PartyGuestView.vue"),
      },
      {
        path: "quiz",
        name: "guest-quiz",
        meta: { disableMediaSession: true },
        component: () =>
          import(
            /* webpackChunkName: "music-quiz" */ "@/views/MusicQuizPlayerView.vue"
          ),
      },
    ],
  },
  {
    path: "/music-quiz/play",
    redirect: "/guest",
  },
  // Party display uses minimal layout (fullscreen for wall-mounted tablets)
  // Placed at top level so it renders without navigation/player controls
  {
    path: "/party",
    component: () => import("@/layouts/default/Default.vue"),
    children: [
      {
        path: "",
        name: "party",
        // the dashboard fills its container and scrolls internally, so the
        // layout drops the content section's padding and outer scrolling
        meta: { partyView: true },
        component: () =>
          import(
            /* webpackChunkName: "party" */ "@/views/PartyDashboardView.vue"
          ),
        props: (route: { query: Record<string, string> }) => ({
          ...route.query,
        }),
        beforeEnter: async (
          _to: RouteLocationNormalized,
          _from: RouteLocationNormalized,
        ) => {
          // Wait for API initialization before checking plugin status
          if (api.state.value !== ConnectionState.INITIALIZED) {
            await new Promise<void>((resolve) => {
              const unwatch = watch(
                () => api.state.value,
                (newState) => {
                  if (newState === ConnectionState.INITIALIZED) {
                    unwatch();
                    resolve();
                  }
                },
                { immediate: true },
              );
            });
          }
          // A redirect would loop with the global guard, which sends a
          // dashboard viewer back to its pinned route; trust the server, since
          // the session only exists via an already-enabled dashboard.
          if (authManager.isDashboardViewer()) return;

          // Only allow access if party plugin is enabled
          if (!store.enabledPlugins.has("party")) {
            return { name: "discover" };
          }
        },
      },
    ],
  },
  // Now-playing kiosk route for casting a player's fullscreen view; top-level like /party so it renders without nav/player chrome.
  {
    path: "/now-playing",
    component: () => import("@/layouts/default/Default.vue"),
    children: [
      {
        path: "",
        name: "now-playing",
        component: () =>
          import(
            /* webpackChunkName: "now-playing" */ "@/views/DashboardNowPlayingView.vue"
          ),
      },
    ],
  },
  // Viewer-only Music Quiz kiosk route; top-level like /now-playing so it renders without nav/player chrome, and unlike /music-quiz it needs no host scope.
  {
    path: "/music-quiz/dashboard",
    component: () => import("@/layouts/default/Default.vue"),
    children: [
      {
        path: "",
        name: "music-quiz-dashboard",
        component: () =>
          import(
            /* webpackChunkName: "music-quiz" */ "@/views/MusicQuizDashboardStageView.vue"
          ),
      },
    ],
  },
  // All other routes go through default layout with navigation/player controls
  {
    path: "/",
    component: () => import("@/layouts/default/Default.vue"),
    children: [
      {
        path: "",
        redirect: "/discover",
      },
      {
        // "/home" has now been renamed to "/discover". This
        // redirect is to help avoid blank page loads for anyone who
        // has bookmarked the old /home url.
        path: "/home",
        redirect: "/discover",
      },
      {
        path: "/search",
        redirect: "/discover",
      },
      {
        path: "/discover",
        name: "discover",
        component: () =>
          import(/* webpackChunkName: "discover" */ "@/views/HomeView.vue"),
      },
      {
        path: "/statistics",
        name: "statistics",
        component: () =>
          import(
            /* webpackChunkName: "statistics" */ "@/views/StatisticsView.vue"
          ),
        props: (route: { query: Record<string, unknown> }) => ({
          period: parseStatisticsPeriod(route.query.period),
          users:
            route.query.all_users === "true"
              ? { all_users: true }
              : typeof route.query.users === "string" && route.query.users
                ? { users: route.query.users.split(",") }
                : {},
        }),
      },
      {
        path: "/statistics/hidden-tracks",
        name: "statistics-hidden-tracks",
        component: () =>
          import(
            /* webpackChunkName: "statistics" */ "@/views/StatisticsHiddenTracksView.vue"
          ),
        meta: { requiresScope: Scope.LIBRARY_WRITE },
      },
      {
        path: "/share",
        name: "share",
        component: () =>
          import(/* webpackChunkName: "share" */ "@/views/ShareView.vue"),
        props: (route) => ({
          payload:
            typeof route.query.payload === "string" ? route.query.payload : "",
        }),
        meta: { requiresScope: Scope.LIBRARY_READ },
      },
      {
        path: "/ai-radio",
        name: "ai-radio",
        component: () =>
          import(/* webpackChunkName: "ai-radio" */ "@/views/AIRadioView.vue"),
        beforeEnter: async () => {
          if (api.state.value !== ConnectionState.INITIALIZED) {
            // Wait for the connection, but never block navigation forever.
            await new Promise<void>((resolve) => {
              const timeout = setTimeout(() => {
                unwatch();
                resolve();
              }, 10000);
              const unwatch = watch(
                () => api.state.value,
                (newState) => {
                  if (newState === ConnectionState.INITIALIZED) {
                    clearTimeout(timeout);
                    unwatch();
                    resolve();
                  }
                },
                { immediate: true },
              );
            });
          }
          if (!store.enabledPlugins.has("ai_radio")) {
            toast.error($t("providers.ai_radio.toast.unavailable"));
            return { name: "discover" };
          }
        },
      },
      {
        path: "/visualizer",
        name: "visualizer",
        component: () =>
          import(
            /* webpackChunkName: "visualizersettings" */ "@/views/settings/VisualizerConfig.vue"
          ),
        beforeEnter: async () => {
          if (api.state.value !== ConnectionState.INITIALIZED) {
            await new Promise<void>((resolve) => {
              const timeout = setTimeout(() => {
                unwatch();
                resolve();
              }, 10000);
              const unwatch = watch(
                () => api.state.value,
                (newState) => {
                  if (newState === ConnectionState.INITIALIZED) {
                    clearTimeout(timeout);
                    unwatch();
                    resolve();
                  }
                },
                { immediate: true },
              );
            });
          }
          if (!store.enabledPlugins.has("milkdrop_visualizer")) {
            return { name: "discover" };
          }
        },
      },
      {
        path: "/browse",
        name: "browse",
        component: () =>
          import(/* webpackChunkName: "browse" */ "@/views/BrowseView.vue"),
        props: (route: {
          query: Record<string, string | (string | null)[] | null | undefined>;
        }) => ({ ...route.query }),
      },
      {
        path: "/artists",
        children: [
          {
            path: "",
            name: "artists",
            component: () =>
              import(
                /* webpackChunkName: "artists" */ "@/views/LibraryArtists.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId",
            name: "artist",
            component: () =>
              import(
                /* webpackChunkName: "artist" */ "@/views/ArtistDetails.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId/:listing",
            name: "artistlisting",
            component: () =>
              import(
                /* webpackChunkName: "artistlisting" */ "@/views/ArtistListing.vue"
              ),
            props: true,
          },
        ],
      },
      {
        path: "/albums",
        children: [
          {
            path: "",
            name: "albums",
            component: () =>
              import(
                /* webpackChunkName: "albums" */ "@/views/LibraryAlbums.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId",
            name: "album",
            component: () =>
              import(
                /* webpackChunkName: "album" */ "@/views/AlbumDetails.vue"
              ),
            props: true,
          },
        ],
      },
      {
        path: "/tracks",
        children: [
          {
            path: "",
            name: "tracks",
            component: () =>
              import(
                /* webpackChunkName: "tracks" */ "@/views/LibraryTracks.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId",
            name: "track",
            component: () =>
              import(
                /* webpackChunkName: "track" */ "@/views/TrackDetails.vue"
              ),
            props: paramsAndQueryProps,
          },
          {
            path: ":provider/:itemId/:listing",
            name: "tracklisting",
            component: () =>
              import(
                /* webpackChunkName: "tracklisting" */ "@/views/TrackListing.vue"
              ),
            props: paramsAndQueryProps,
          },
        ],
      },
      {
        path: "/playlists",
        children: [
          {
            path: "",
            name: "playlists",
            component: () =>
              import(
                /* webpackChunkName: "playlists" */ "@/views/LibraryPlaylists.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId",
            name: "playlist",
            component: () =>
              import(
                /* webpackChunkName: "playlist" */ "@/views/PlaylistDetails.vue"
              ),
            props: true,
          },
          {
            path: ":provider/collection/:itemId",
            name: PLAYLIST_FOLDER_ROUTE,
            component: () =>
              import(
                /* webpackChunkName: "collection" */ "@/views/CollectionDetails.vue"
              ),
            props: true,
          },
        ],
      },
      {
        path: "/podcasts",
        children: [
          {
            path: "",
            name: "podcasts",
            component: () =>
              import(
                /* webpackChunkName: "podcasts" */ "@/views/LibraryPodcasts.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId",
            name: "podcast",
            component: () =>
              import(
                /* webpackChunkName: "podcast" */ "@/views/PodcastDetails.vue"
              ),
            props: true,
          },
          {
            // the name must stay equal to MediaType.PODCAST_EPISODE: navigation
            // to a details view pushes the media type as the route name
            path: ":provider/episode/:itemId",
            name: "podcast_episode",
            component: () =>
              import(
                /* webpackChunkName: "podcast_episode" */ "@/views/PodcastEpisodeDetails.vue"
              ),
            props: true,
          },
        ],
      },
      {
        path: "/audiobooks",
        children: [
          {
            path: "",
            name: "audiobooks",
            component: () =>
              import(
                /* webpackChunkName: "audiobooks" */ "@/views/LibraryAudiobooks.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId",
            name: "audiobook",
            component: () =>
              import(
                /* webpackChunkName: "audiobook" */ "@/views/AudiobookDetails.vue"
              ),
            props: true,
          },
          {
            path: ":provider/collection/:itemId",
            name: "collection",
            component: () =>
              import(
                /* webpackChunkName: "collection" */ "@/views/CollectionDetails.vue"
              ),
            props: true,
          },
          // authors and narrators keep the audiobooks section active; the role
          // only names the page, the views get no role prop
          {
            path: ":role(authors|narrators)/:provider/:itemId",
            name: AUDIOBOOK_ARTIST_ROUTE,
            component: () =>
              import(
                /* webpackChunkName: "artist" */ "@/views/ArtistDetails.vue"
              ),
            props: (route: { params: Record<string, string> }) => ({
              provider: route.params.provider,
              itemId: route.params.itemId,
            }),
          },
          {
            path: ":role(authors|narrators)/:provider/:itemId/:listing",
            name: AUDIOBOOK_ARTIST_LISTING_ROUTE,
            component: () =>
              import(
                /* webpackChunkName: "artistlisting" */ "@/views/ArtistListing.vue"
              ),
            props: (route: { params: Record<string, string> }) => ({
              provider: route.params.provider,
              itemId: route.params.itemId,
              listing: route.params.listing,
            }),
          },
        ],
      },
      {
        path: "/radios",
        children: [
          {
            path: "",
            name: "radios",
            component: () =>
              import(
                /* webpackChunkName: "radios" */ "@/views/LibraryRadios.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId",
            name: "radio",
            component: () =>
              import(
                /* webpackChunkName: "radio" */ "@/views/RadioDetails.vue"
              ),
            props: true,
          },
        ],
      },
      {
        path: "/live-sources",
        name: "livesources",
        component: () =>
          import(
            /* webpackChunkName: "livesources" */ "@/views/LiveSources.vue"
          ),
      },
      {
        path: "/genres",
        children: [
          {
            path: "",
            name: "genres",
            component: () =>
              import(
                /* webpackChunkName: "genres" */ "@/views/LibraryGenres.vue"
              ),
            props: true,
          },
          {
            path: ":provider/:itemId",
            name: "genre",
            component: () =>
              import(
                /* webpackChunkName: "genre" */ "@/views/GenreDetails.vue"
              ),
            props: true,
          },
        ],
      },
      {
        path: "/music-quiz",
        name: "music-quiz",
        component: () =>
          import(
            /* webpackChunkName: "music-quiz" */ "@/views/MusicQuizDashboardView.vue"
          ),
        // hosting a quiz lets guests join, which is what users.invite grants
        meta: { requiresScope: Scope.USERS_INVITE },
      },
      {
        path: "/settings",
        name: "settings",
        component: () =>
          import(
            /* webpackChunkName: "settings" */ "@/views/settings/Settings.vue"
          ),
        props: true,
        children: [
          {
            path: "profile",
            name: "profile",
            component: () =>
              import(
                /* webpackChunkName: "profile" */ "@/views/UserProfile.vue"
              ),
            props: true,
          },
          {
            path: "profile/interface",
            name: "profileinterface",
            component: () =>
              import(
                /* webpackChunkName: "profileinterface" */ "@/views/profile/InterfaceSettings.vue"
              ),
            props: { page: "interface" satisfies InterfaceSettingsPage },
          },
          {
            path: "profile/tap-and-play",
            name: "profiletapandplay",
            component: () =>
              import(
                /* webpackChunkName: "profileinterface" */ "@/views/profile/InterfaceSettings.vue"
              ),
            props: { page: "tap_and_play" satisfies InterfaceSettingsPage },
            meta: { requiresScope: Scope.QUEUES_CONTROL },
          },
          {
            path: "profile/dashboards",
            name: "profiledashboards",
            component: () =>
              import(
                /* webpackChunkName: "profileinterface" */ "@/views/profile/InterfaceSettings.vue"
              ),
            props: { page: "dashboards" satisfies InterfaceSettingsPage },
            meta: { requiresScope: Scope.USERS_INVITE },
          },
          {
            path: "profile/device",
            name: "profiledevice",
            component: () =>
              import(
                /* webpackChunkName: "profileinterface" */ "@/views/profile/InterfaceSettings.vue"
              ),
            props: { page: "device" satisfies InterfaceSettingsPage },
          },
          {
            path: "profile/security",
            name: "profilesecurity",
            component: () =>
              import(
                /* webpackChunkName: "profilesecurity" */ "@/views/profile/SecuritySettings.vue"
              ),
          },
          {
            path: "music",
            name: "musicsettings",
            component: () =>
              import(
                /* webpackChunkName: "musicsettings" */ "@/views/settings/MusicSettings.vue"
              ),
            // whoever may read the source settings opens the page; a member
            // manages the sources it owns from it
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_READ },
          },
          {
            path: "music/library",
            name: "librarysettings",
            component: () =>
              import(
                /* webpackChunkName: "settingspageform" */ "@/views/settings/SettingsPageFormView.vue"
              ),
            props: { page: "library" satisfies SettingsPageId },
            meta: { requiresScope: Scope.CONFIG_CORE_WRITE },
          },
          {
            path: "music/genres",
            name: "genremanagement",
            component: () =>
              import(
                /* webpackChunkName: "genremanagement" */ "@/views/settings/GenreManagement.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.LIBRARY_MANAGE },
          },
          {
            path: "music/metadata",
            name: "metadataproviders",
            component: () =>
              import(
                /* webpackChunkName: "metadatasettings" */ "@/views/settings/MetadataSettings.vue"
              ),
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_WRITE },
          },
          {
            path: "music/audio-analysis",
            name: "audioanalysisproviders",
            component: () =>
              import(
                /* webpackChunkName: "audioanalysissettings" */ "@/views/settings/AudioAnalysis.vue"
              ),
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_WRITE },
          },
          {
            path: "marketplace",
            name: "catalog",
            component: () =>
              import(
                /* webpackChunkName: "catalog" */ "@/views/settings/Catalog.vue"
              ),
            // the Marketplace adds; whoever may not add anything has no use for it
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_OWN },
          },
          {
            path: "players",
            name: "playersettings",
            component: () =>
              import(
                /* webpackChunkName: "playersettings" */ "@/views/settings/Players.vue"
              ),
            props: true,
            // guests and members read player configs, these pages change them
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "players/playback",
            name: "playbacksettings",
            component: () =>
              import(
                /* webpackChunkName: "settingspageform" */ "@/views/settings/SettingsPageFormView.vue"
              ),
            props: { page: "playback" satisfies SettingsPageId },
            meta: { requiresScope: Scope.CONFIG_CORE_WRITE },
          },
          {
            path: "players/play-and-queue",
            name: "playandqueuesettings",
            component: () =>
              import(
                /* webpackChunkName: "settingspageform" */ "@/views/settings/SettingsPageFormView.vue"
              ),
            props: { page: "play_and_queue" satisfies SettingsPageId },
            meta: { requiresScope: Scope.CONFIG_CORE_WRITE },
          },
          {
            path: "players/support",
            name: "playerproviders",
            component: () =>
              import(
                /* webpackChunkName: "providerlistsettings" */ "@/views/settings/ProviderListSettings.vue"
              ),
            props: { type: ProviderType.PLAYER },
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_WRITE },
          },
          {
            path: "plugins",
            name: "pluginproviders",
            component: () =>
              import(
                /* webpackChunkName: "providerlistsettings" */ "@/views/settings/ProviderListSettings.vue"
              ),
            props: { type: ProviderType.PLUGIN },
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_WRITE },
          },
          {
            path: "ai",
            name: "aisettings",
            component: () =>
              import(
                /* webpackChunkName: "aisettings" */ "@/views/settings/AISettings.vue"
              ),
            meta: { requiresScope: Scope.CONFIG_CORE_WRITE },
          },
          {
            path: "system",
            name: "systemsettings",
            component: () =>
              import(
                /* webpackChunkName: "systemsettings" */ "@/views/settings/SystemConfig.vue"
              ),
            props: true,
            // members read core settings, the server settings pages change them
            meta: { requiresScope: Scope.CONFIG_CORE_WRITE },
          },
          {
            path: "system/network",
            name: "networksettings",
            component: () =>
              import(
                /* webpackChunkName: "networksettings" */ "@/views/settings/NetworkSettings.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_CORE_WRITE },
          },
          {
            path: "system/network/remote-access",
            name: "remoteaccesssettings",
            component: () =>
              import(
                /* webpackChunkName: "remoteaccesssettings" */ "@/views/settings/RemoteAccessSettings.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.SYSTEM_MANAGE },
          },
          {
            path: "system/storage",
            name: "storagesettings",
            component: () =>
              import(
                /* webpackChunkName: "storagesettings" */ "@/views/settings/StorageSettings.vue"
              ),
            props: true,
            // managing the storage is admin work; members pick folders in the picker
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_WRITE },
          },
          {
            path: "system/home-assistant",
            name: "homeassistantsettings",
            component: () =>
              import(
                /* webpackChunkName: "homeassistantsettings" */ "@/views/settings/HomeAssistantSettings.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_WRITE },
          },
          {
            path: "system/sign-in-methods",
            name: "authproviders",
            component: () =>
              import(
                /* webpackChunkName: "signinmethodssettings" */ "@/views/settings/SignInMethodsSettings.vue"
              ),
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_WRITE },
          },
          {
            path: "system/tasks",
            name: "backgroundtasks",
            component: () =>
              import(
                /* webpackChunkName: "backgroundtasks" */ "@/views/settings/BackgroundTasks.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.SYSTEM_READ },
          },
          {
            path: "system/diagnostics",
            name: "diagnostics",
            component: () =>
              import(
                /* webpackChunkName: "diagnostics" */ "@/views/settings/Diagnostics.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.SYSTEM_MANAGE },
          },
          {
            path: "users",
            name: "usersettings",
            component: () =>
              import(
                /* webpackChunkName: "usersettings" */ "@/views/settings/UserManagement.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.USERS_READ },
          },
          {
            path: "about",
            name: "aboutsettings",
            component: () =>
              import(
                /* webpackChunkName: "aboutsettings" */ "@/views/settings/About.vue"
              ),
            props: true,
          },
          {
            path: "editprovider/:instanceId",
            name: "editprovider",
            component: () =>
              import(
                /* webpackChunkName: "editprovider" */ "@/views/settings/EditProvider.vue"
              ),
            props: true,
            // members reach the options of the music sources they own from here too
            meta: { requiresScope: Scope.CONFIG_PROVIDERS_OWN },
          },
          {
            path: "sendspin/sync",
            name: "sendspin-sync",
            component: () =>
              import(
                /* webpackChunkName: "sendspin-sync" */ "@/views/SendspinSyncView.vue"
              ),
            // the server refuses the calibration commands below this scope
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "editplayer/:playerId",
            name: "editplayer",
            component: () =>
              import(
                /* webpackChunkName: "editplayer" */ "@/views/settings/EditPlayer.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "editplayer/:playerId/options",
            name: "editplayeroptions",
            component: () =>
              import(
                /* webpackChunkName: "editplayer" */ "@/views/settings/EditPlayerOptions.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.PLAYERS_CONTROL },
          },
          {
            path: "editplayer/:playerId/dsp",
            name: "editplayerdsp",
            component: () =>
              import(
                /* webpackChunkName: "editdsp" */ "@/views/settings/EditPlayerDsp.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "editplayer/:playerId/room-correction",
            name: "playerroomcorrection",
            component: () =>
              import(
                /* webpackChunkName: "editdsp" */ "@/views/settings/PlayerRoomCorrection.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "editplayer/:playerId/room-correction/adjust",
            name: "adjustplayersound",
            component: () =>
              import(
                /* webpackChunkName: "editdsp" */ "@/views/settings/AdjustPlayerSound.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "editplayer/:playerId/outputs",
            name: "editplayeroutputs",
            component: () =>
              import(
                /* webpackChunkName: "editplayer" */ "@/views/settings/EditPlayerOutputs.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "editplayer/:playerId/controls",
            name: "editplayercontrols",
            component: () =>
              import(
                /* webpackChunkName: "editplayer" */ "@/views/settings/EditPlayerControls.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "editqueue/:queueId",
            name: "editqueue",
            component: () =>
              import(
                /* webpackChunkName: "editqueue" */ "@/views/settings/EditPlayerQueue.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_PLAYERS_WRITE },
          },
          {
            path: "editcore/:domain",
            name: "editcore",
            component: () =>
              import(
                /* webpackChunkName: "editcore" */ "@/views/settings/EditCoreConfig.vue"
              ),
            props: true,
            meta: { requiresScope: Scope.CONFIG_CORE_WRITE },
          },
          // the provider lists shared an earlier address, by the type in its
          // query, which their own pages leave out
          {
            path: "providers",
            redirect: (to) => ({
              ...providerListRoute(String(to.query.types ?? "").split(",")[0]),
              query: {},
            }),
          },
          ...Object.entries(MOVED_SETTINGS_PAGES).map(([path, name]) => ({
            path,
            redirect: { name },
          })),
        ],
      },
      {
        // a page a provider instance serves, shown in the app's frame; its
        // path and query are the page's own
        path: "/provider-page/:instanceId/:path(.*)*",
        name: "provider-page",
        component: () =>
          import(
            /* webpackChunkName: "provider-page" */ "@/views/ProviderPageView.vue"
          ),
      },
      {
        path: ":pathMatch(.*)*",
        name: "not-found",
        component: () =>
          import(/* webpackChunkName: "not-found" */ "@/views/NotFound.vue"),
      },
    ],
  },
];

const inHAAppPanel = isInHAAppPanel();

const router = createRouter({
  history: inHAAppPanel ? createHAHistory() : createWebHashHistory(),
  routes,
});

const CHUNK_RELOAD_STORAGE_KEY = "chunkReloadAttempted";

// Handle chunk loading errors (e.g., after frontend update with stale cache)
// When a dynamic import fails with a 404, it means the chunk no longer exists
// on the server (likely due to a new deployment with different hashes).
// In this case, we reload the page to get the fresh assets.
router.onError((error, to) => {
  // Check if this is a chunk loading error
  const isChunkLoadError =
    error.message.includes("Failed to fetch dynamically imported module") ||
    // Firefox and Safari word the same failure differently
    error.message.includes("error loading dynamically imported module") ||
    error.message.includes("Importing a module script failed") ||
    // Vite reports a missing stylesheet of the chunk with this message
    // before the browser tries the chunk itself
    error.message.includes("Unable to preload CSS") ||
    error.message.includes("Loading chunk") ||
    error.message.includes("Loading CSS chunk") ||
    (error.name === "TypeError" && error.message.includes("fetch"));

  if (isChunkLoadError) {
    if (sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY)) {
      // A reload is already in flight or did not help, so stop here to avoid
      // an endless reload loop while the server keeps failing.
      console.error(
        "Chunk loading failed again after reload. Server may be unavailable.",
        error,
      );
      return;
    }
    sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, "1");
    console.warn(
      "Chunk loading failed, likely due to app update. Reloading page...",
      error,
    );
    // The intended route differs from the current URL only in its fragment, so
    // moving the hash stays on the same document and the reload is what fetches
    // fresh HTML and assets. Moving only the hash also keeps the rest of the
    // URL (e.g. Home Assistant ingress query params) intact.
    if (inHAAppPanel) {
      // A new entry would land in the history Home Assistant keeps.
      window.history.replaceState(window.history.state, "", `#${to.fullPath}`);
    } else {
      window.location.hash = to.fullPath;
    }
    window.location.reload();
  }
});

// The reload above lands on the route that just failed, so a navigation
// completing afterwards means the app loads again and a later update can
// recover the same way.
router.afterEach((_to, _from, failure) => {
  if (!failure) sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
});

// Navigation guard for scope-gated routes and guest mode restrictions
router.beforeEach(async (to) => {
  const guestRedirect = getGuestNavigationRedirect(
    authManager.isGuestAccessSession(),
    to.path,
  );
  if (guestRedirect) {
    return guestRedirect;
  }

  // Dashboard viewer sessions are pinned to their opened route and render kiosk-style (no nav/player chrome).
  if (authManager.isDashboardViewer()) {
    store.frameless = true;
    const pinnedPath = sessionStorage.getItem(
      DASHBOARD_VIEWER_PATH_STORAGE_KEY,
    );
    // Compare fullPath (not path) so a pinned route with a query string (e.g. /now-playing?player=...) isn't a mismatch on every nav.
    const dashboardRedirect = getDashboardViewerNavigationRedirect(
      true,
      pinnedPath,
      to.fullPath,
    );
    if (dashboardRedirect) {
      return dashboardRedirect;
    }
  }

  // Check gated routes - every matched route may require a scope
  const requiredScopes = to.matched.flatMap((record) =>
    record.meta.requiresScope ? [record.meta.requiresScope] : [],
  );

  if (requiredScopes.length) {
    // Wait for API to be initialized before checking access
    // This ensures store.currentUser and store.roleScopes are set before we check permissions
    if (api.state.value !== ConnectionState.INITIALIZED) {
      // Wait for initialization to complete
      await new Promise<void>((resolve) => {
        const unwatch = watch(
          () => api.state.value,
          (newState) => {
            if (newState === ConnectionState.INITIALIZED) {
              unwatch();
              resolve();
            }
          },
          { immediate: true },
        );
      });
    }

    const currentUser = store.currentUser;
    console.debug(
      "Route access check:",
      to.path,
      "user:",
      currentUser?.username,
      "role:",
      currentUser?.role,
    );

    const missingScope = requiredScopes.find(
      (scope) => !authManager.hasScope(scope),
    );
    if (missingScope) {
      console.warn(`The ${missingScope} scope is required for`, to.path);
      return { name: "discover" };
    }
  }
});

// Most views share the .content-section scroll container which stays mounted across route changes
// Prevent the scroll position from staying the same when changing route
router.afterEach((to, from, failure) => {
  if (failure) return;
  // Don't reset on same route; in Browse every folder is a page of its own
  if (to.path === from.path && to.query.path === from.query.path) return;
  if (returnedByHistory(router)) return;
  // nextTick needed because afterEach fires before Vue unmounts the page
  // Resetting here would wipe its scroll position before it's saved
  nextTick(() => {
    const contentSection = document.querySelector(".content-section");
    if (contentSection) contentSection.scrollTop = 0;
  });
});

export default router;
