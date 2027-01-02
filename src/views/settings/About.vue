<template>
  <div class="flex flex-col gap-6 p-6 max-md:gap-5 max-md:px-3 max-md:py-4">
    <SettingsPageHeader page="about" />
    <UnsupportedInstallBanner />
    <UnsupportedCpuBanner />

    <!-- Server Information -->
    <Card>
      <CardHeader>
        <CardTitle>{{ $t("settings.server_info") }}</CardTitle>
        <CardAction v-if="canEditServerConfig">
          <Button
            variant="ghost"
            size="icon-sm"
            :title="$t('settings.network.title')"
            @click="openNetworkSettings"
          >
            <Pencil class="size-4" />
            <span class="sr-only">
              {{ $t("settings.network.title") }}
            </span>
          </Button>
        </CardAction>
      </CardHeader>
      <!-- people copy these details into a problem report -->
      <CardContent class="space-y-2 select-text [&_*]:select-text">
        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.server_name") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-sm font-medium">
              {{ api.serverInfo.value?.name }}
            </span>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.server_version") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-xs font-mono text-muted-foreground">
              {{ api.serverInfo.value?.server_version }}
            </span>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.server_internal_url") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-xs font-mono text-muted-foreground break-all">
              {{ internalUrl }}
            </span>
          </ItemContent>
        </Item>

        <Item
          v-if="api.serverInfo.value?.external_url"
          variant="outline"
          size="sm"
          class="justify-between"
        >
          <ItemContent>
            <ItemTitle>{{ $t("settings.server_external_url") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-xs font-mono text-muted-foreground break-all">
              {{ api.serverInfo.value?.external_url }}
            </span>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.server_remote_access") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <Badge
              :variant="
                api.serverInfo.value?.has_remote_access ? 'default' : 'outline'
              "
            >
              {{
                api.serverInfo.value?.has_remote_access ? $t("yes") : $t("no")
              }}
            </Badge>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.server_clock_offset") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <Badge v-if="clockOffsetIsLarge" variant="destructive">
              {{ clockOffsetLabel }}
            </Badge>
            <span v-else class="text-xs font-mono text-muted-foreground">
              {{ clockOffsetLabel }}
            </span>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.server_as_addon") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <Badge
              :variant="
                api.serverInfo.value?.homeassistant_addon
                  ? 'default'
                  : 'outline'
              "
            >
              {{
                api.serverInfo.value?.homeassistant_addon ? $t("yes") : $t("no")
              }}
            </Badge>
          </ItemContent>
        </Item>
      </CardContent>
    </Card>

    <!-- Open Home Foundation -->
    <Card
      as="a"
      href="https://www.openhomefoundation.org/"
      target="_blank"
      class="group cursor-pointer transition-all hover:border-primary/40 hover:shadow-lg"
    >
      <CardContent class="flex flex-col items-center text-center gap-4 py-8">
        <div
          class="text-sm font-medium text-muted-foreground uppercase tracking-wide"
        >
          {{ $t("settings.proud_part_of") }}
        </div>
        <div class="w-full max-w-xs">
          <img
            :src="openHomeFoundationLogo"
            alt="Open Home Foundation"
            class="w-full h-auto opacity-90 transition-opacity group-hover:opacity-100"
          />
        </div>
      </CardContent>
    </Card>

    <!-- Library Statistics -->
    <Card>
      <CardHeader>
        <CardTitle>{{ $t("settings.library_stats") }}</CardTitle>
      </CardHeader>
      <CardContent class="space-y-2">
        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.artists_in_library") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-sm font-medium">
              {{ formatCount(libraryCounts.artists) }}
            </span>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.albums_in_library") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-sm font-medium">
              {{ formatCount(libraryCounts.albums) }}
            </span>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.tracks_in_library") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-sm font-medium">
              {{ formatCount(libraryCounts.tracks) }}
            </span>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.playlists_in_library") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-sm font-medium">
              {{ formatCount(libraryCounts.playlists) }}
            </span>
          </ItemContent>
        </Item>

        <Item variant="outline" size="sm" class="justify-between">
          <ItemContent>
            <ItemTitle>{{ $t("settings.radio_in_library") }}</ItemTitle>
          </ItemContent>
          <ItemContent class="flex-none text-right">
            <span class="text-sm font-medium">
              {{ formatCount(libraryCounts.radios) }}
            </span>
          </ItemContent>
        </Item>
      </CardContent>
    </Card>

    <!-- Links -->
    <Card>
      <CardHeader>
        <CardTitle>{{ $t("settings.links") }}</CardTitle>
      </CardHeader>
      <CardContent class="space-y-2">
        <a
          :href="changelogUrl"
          target="_blank"
          class="flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors hover:bg-accent/50 no-underline"
        >
          <div class="flex items-center gap-4 flex-1">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-500"
            >
              <FileText class="size-6" aria-hidden="true" />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-sm font-medium text-primary underline">
                {{ $t("settings.changelog") }}
              </span>
              <span class="text-xs text-muted-foreground underline">
                github.com/music-assistant/server
              </span>
            </div>
          </div>
          <ExternalLink
            class="size-5 text-primary shrink-0"
            aria-hidden="true"
          />
        </a>

        <a
          :href="documentationUrl"
          target="_blank"
          class="flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors hover:bg-accent/50 no-underline"
        >
          <div class="flex items-center gap-4 flex-1">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500"
            >
              <Library class="size-6" aria-hidden="true" />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-sm font-medium text-primary underline">
                {{ $t("settings.documentation") }}
              </span>
              <span class="text-xs text-muted-foreground underline">
                music-assistant.io
              </span>
            </div>
          </div>
          <ExternalLink
            class="size-5 text-primary shrink-0"
            aria-hidden="true"
          />
        </a>

        <a
          v-if="apiDocsUrl"
          :href="apiDocsUrl"
          target="_blank"
          class="flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors hover:bg-accent/50 no-underline"
        >
          <div class="flex items-center gap-4 flex-1">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-500/10 text-teal-500"
            >
              <Braces class="size-6" aria-hidden="true" />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-sm font-medium text-primary underline">
                {{ $t("settings.api_docs") }}
              </span>
              <span class="text-xs text-muted-foreground underline">
                {{ apiDocsUrl }}
              </span>
            </div>
          </div>
          <ExternalLink
            class="size-5 text-primary shrink-0"
            aria-hidden="true"
          />
        </a>

        <a
          href="https://github.com/orgs/music-assistant/discussions/categories/feature-requests-and-ideas"
          target="_blank"
          class="flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors hover:bg-accent/50 no-underline"
        >
          <div class="flex items-center gap-4 flex-1">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500"
            >
              <Lightbulb class="size-6" aria-hidden="true" />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-sm font-medium text-primary underline">
                {{ $t("settings.feature_requests") }}
              </span>
              <span class="text-xs text-muted-foreground underline">
                GitHub Discussions
              </span>
            </div>
          </div>
          <ExternalLink
            class="size-5 text-primary shrink-0"
            aria-hidden="true"
          />
        </a>

        <a
          href="https://github.com/music-assistant/support"
          target="_blank"
          class="flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors hover:bg-accent/50 no-underline"
        >
          <div class="flex items-center gap-4 flex-1">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-500"
            >
              <Bug class="size-6" aria-hidden="true" />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-sm font-medium text-primary underline">
                {{ $t("settings.bug_reports") }}
              </span>
              <span class="text-xs text-muted-foreground underline">
                GitHub Support repository
              </span>
            </div>
          </div>
          <ExternalLink
            class="size-5 text-primary shrink-0"
            aria-hidden="true"
          />
        </a>

        <a
          href="https://github.com/orgs/music-assistant/discussions"
          target="_blank"
          class="flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors hover:bg-accent/50 no-underline"
        >
          <div class="flex items-center gap-4 flex-1">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-500"
            >
              <MessagesSquare class="size-6" aria-hidden="true" />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-sm font-medium text-primary underline">
                {{ $t("settings.discussion_forums") }}
              </span>
              <span class="text-xs text-muted-foreground underline">
                GitHub Discussions
              </span>
            </div>
          </div>
          <ExternalLink
            class="size-5 text-primary shrink-0"
            aria-hidden="true"
          />
        </a>

        <a
          href="https://github.com/music-assistant/server/blob/dev/LICENSE"
          target="_blank"
          class="flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors hover:bg-accent/50 no-underline"
        >
          <div class="flex items-center gap-4 flex-1">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500"
            >
              <ScrollText class="size-6" aria-hidden="true" />
            </div>
            <div class="flex flex-col gap-1">
              <span class="text-sm font-medium text-primary underline">
                {{ $t("settings.license") }}
              </span>
              <span class="text-xs text-muted-foreground underline">
                Apache 2.0 License
              </span>
            </div>
          </div>
          <ExternalLink
            class="size-5 text-primary shrink-0"
            aria-hidden="true"
          />
        </a>
      </CardContent>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { formatNumber } from "@/helpers/format_number";
import openHomeFoundationLogo from "@/assets/open-home-foundation-logo.svg";
import UnsupportedCpuBanner from "@/components/UnsupportedCpuBanner.vue";
import UnsupportedInstallBanner from "@/components/UnsupportedInstallBanner.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Item, ItemContent, ItemTitle } from "@/components/ui/item";
import { useListingTotal } from "@/composables/useListingTotal";
import { useServerTime } from "@/composables/useServerTime";
import { settingsPageRoute } from "@/helpers/settings_sections";
import { api } from "@/plugins/api";
import { Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import {
  Braces,
  Bug,
  ExternalLink,
  FileText,
  Library,
  Lightbulb,
  MessagesSquare,
  Pencil,
  ScrollText,
} from "@lucide/vue";
import { computed, onMounted, reactive } from "vue";
import { useRouter } from "vue-router";

// Above this, the offset is a real misconfiguration on one of the two machines rather
// than measurement noise, and worth calling out: it also affects things the frontend
// cannot correct for, such as token expiry and scheduled tasks.
const LARGE_CLOCK_OFFSET_SECONDS = 10;

const router = useRouter();

const { offsetSeconds: clockOffsetSeconds } = useServerTime();

const libraryCounts = reactive({
  artists: useLibraryCount(() => api.getLibraryArtistsCount()),
  albums: useLibraryCount(() => api.getLibraryAlbumsCount()),
  tracks: useLibraryCount(() => api.getLibraryTracksCount()),
  playlists: useLibraryCount(() => api.getLibraryPlaylistsCount()),
  radios: useLibraryCount(() => api.getLibraryRadiosCount()),
});

const canEditServerConfig = computed(() =>
  authManager.hasScope(Scope.CONFIG_CORE_WRITE),
);

const internalUrl = computed(() => api.serverInfo.value?.internal_url || "");

const openNetworkSettings = () => {
  router.push(settingsPageRoute("network"));
};

const clockOffsetIsLarge = computed(
  () =>
    clockOffsetSeconds.value !== null &&
    Math.abs(clockOffsetSeconds.value) >= LARGE_CLOCK_OFFSET_SECONDS,
);

const clockOffsetLabel = computed(() => {
  const offset = clockOffsetSeconds.value;
  if (offset === null) return "—";
  const sign = offset < 0 ? "-" : "+";
  const magnitude = Math.abs(offset);
  return magnitude < 1
    ? `${sign}${Math.round(magnitude * 1000)} ms`
    : `${sign}${magnitude.toFixed(1)} s`;
});

const changelogUrl = computed(() => {
  return "https://github.com/music-assistant/server/releases";
});

const documentationUrl = computed(() => {
  const version = api.serverInfo.value?.server_version || "";
  // Check if version contains 'beta' or starts with '0.' for nightly
  if (version.includes("beta") || version.startsWith("0.")) {
    return "https://beta.music-assistant.io";
  }
  return "https://music-assistant.io";
});

const apiDocsUrl = computed(() => {
  const baseUrl = api.serverInfo.value?.base_url || "";
  return `${baseUrl}/api-docs`;
});

const formatCount = (count: number | undefined): string =>
  count === undefined ? "—" : formatNumber(count);

function useLibraryCount(load: () => Promise<number>) {
  const { total, loadTotal } = useListingTotal();
  onMounted(() => loadTotal(load()));
  return total;
}
</script>

<style scoped>
.font-monospace {
  font-family: monospace;
  font-size: 0.9em;
}
</style>
