<template>
  <Empty class="border-none">
    <EmptyHeader>
      <EmptyMedia v-if="syncing" variant="icon">
        <Spinner class="size-6" />
      </EmptyMedia>
      <EmptyMedia v-else-if="menuItem" variant="icon">
        <component :is="menuItem.icon" aria-hidden="true" />
      </EmptyMedia>
      <EmptyTitle>{{ title }}</EmptyTitle>
      <EmptyDescription>{{ description }}</EmptyDescription>
    </EmptyHeader>
    <template v-if="!syncing">
      <EmptyContent
        v-if="hasButtons"
        class="flex-row flex-wrap justify-center gap-2"
      >
        <Button v-if="canFindSources" as-child size="sm">
          <RouterLink :to="marketplaceRoute">
            {{ $t("library_empty.find_sources") }}
          </RouterLink>
        </Button>
        <template v-if="hasSources">
          <Button
            v-for="link in browseLinks"
            :key="link.label"
            as-child
            variant="outline"
            size="sm"
          >
            <RouterLink :to="link.route">{{ link.label }}</RouterLink>
          </Button>
          <Button variant="outline" size="sm" @click="openSearch">
            {{ $t("search") }}
          </Button>
        </template>
        <Button
          v-for="action in actions"
          :key="action.label"
          variant="outline"
          size="sm"
          @click="action.action?.()"
        >
          {{ menuItemLabel(action) }}
        </Button>
      </EmptyContent>
      <Button
        v-if="canHide"
        variant="link"
        size="sm"
        class="h-auto text-muted-foreground whitespace-normal"
        @click="confirmHide"
      >
        {{ $t("library_empty.hide_from_menu") }}
      </Button>
    </template>
  </Empty>
</template>

<script setup lang="ts">
import {
  getMenuItems,
  setMenuItemHidden,
} from "@/components/navigation/utils/getMenuItems";
import type { ToolBarMenuItem } from "@/components/Toolbar.vue";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { useBackgroundTasks } from "@/composables/background-tasks/useBackgroundTasks";
import { useCommandCenter } from "@/composables/useCommandCenter";
import { menuItemLabel } from "@/helpers/context_menu_item";
import {
  getBrowseTargets,
  getLibraryEmptyState,
  LIBRARY_PAGES,
  type LibraryMediaType,
} from "@/helpers/library_empty_state";
import { getCatalogRoute } from "@/helpers/provider_catalog";
import { formatNames } from "@/helpers/storage";
import { api } from "@/plugins/api";
import { providerServiceName } from "@/plugins/api/helpers";
import {
  type ProviderInstance,
  ProviderType,
  Scope,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { eventbus } from "@/plugins/eventbus";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink, useRouter } from "vue-router";
import { toast } from "vue-sonner";

/**
 * What an empty library page shows instead of "no items": that a sync is
 * filling it, or how to get items into it and a way to drop it from the menu.
 */
interface Props {
  mediaType: LibraryMediaType;
  // ways to add an item that the page has itself, such as by its URL
  actions?: ToolBarMenuItem[];
}

const props = withDefaults(defineProps<Props>(), {
  actions: () => [],
});

const { t, locale } = useI18n();
const router = useRouter();
const { open: openCommandCenter } = useCommandCenter();
const { activeSyncTasks } = useBackgroundTasks();

const page = computed(() => LIBRARY_PAGES[props.mediaType]);
const menuItem = computed(() =>
  getMenuItems().find((item) => item.id === page.value.menuId),
);
const pageName = computed(() =>
  menuItem.value ? t(menuItem.value.label) : "",
);

const state = computed(() =>
  getLibraryEmptyState(
    props.mediaType,
    Object.values(api.providers),
    api.providerManifests,
    activeSyncTasks.value,
  ),
);
const syncing = computed(() => state.value.kind === "syncing");
const hasSources = computed(() => state.value.kind === "sources");
// the Marketplace is only open to who may add a source
const canFindSources = computed(
  () =>
    state.value.kind === "no_sources" &&
    authManager.hasScope(Scope.CONFIG_PROVIDERS_OWN),
);
const marketplaceRoute = computed(() =>
  getCatalogRoute(ProviderType.MUSIC, page.value.sourceLabel),
);

const title = computed(() =>
  syncing.value ? t("library_empty.syncing_title") : t("library_empty.title"),
);
const description = computed(() => {
  if (syncing.value) {
    const names = state.value.sources.map(sourceName);
    return t("library_empty.syncing", [formatNames(names, locale.value)]);
  }
  if (hasSources.value) return t("library_empty.has_source");
  return canFindSources.value
    ? t("library_empty.no_source", [pageName.value])
    : t("library_empty.no_source_member", [pageName.value]);
});

const browseLinks = computed(() =>
  getBrowseTargets(state.value.sources).map(({ provider, route }) => ({
    label: provider
      ? t("library_empty.browse_source", [sourceName(provider)])
      : t("browse"),
    route,
  })),
);

const hasButtons = computed(
  () => canFindSources.value || hasSources.value || props.actions.length > 0,
);
const canHide = computed(() => menuItem.value && !menuItem.value.hidden);

const openSearch = function () {
  openCommandCenter({ mediaTypes: [props.mediaType] });
};

const confirmHide = function () {
  eventbus.emit("deleteConfirmationDialog", {
    title: t("library_empty.hide_title", [pageName.value]),
    message: t("library_empty.hide_description"),
    confirmLabel: t("library_empty.hide_confirm"),
    destructive: false,
    onConfirm: hideFromMenu,
  });
};

const hideFromMenu = async function () {
  // this reports a failed save itself, so the api stays quiet about it
  const hidden = await setMenuItemHidden(page.value.menuId, true, {
    suppressGlobalError: true,
  });
  if (!hidden) {
    toast.error(t("library_empty.hide_failed", [pageName.value]));
    return;
  }
  toast.success(t("library_empty.hide_success", [pageName.value]));
  await router.push({ name: "discover" });
};

// accounts of one service listed side by side keep their own names
const sourceName = (provider: ProviderInstance): string =>
  state.value.sources.filter((other) => other.domain === provider.domain)
    .length > 1
    ? provider.name
    : providerServiceName(provider);
</script>
