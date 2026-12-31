<template>
  <SettingsListPanel
    :title="heading"
    :count="count"
    :view-mode="viewMode"
    :actions="actions"
    data-testid="provider-list"
    :data-list="list.type"
    @toggle-view-mode="emit('toggle-view-mode')"
  >
    <template v-if="list.showSearch || list.labels.length" #filters>
      <div
        class="flex flex-wrap items-center gap-3 max-md:min-w-0 max-md:flex-1"
      >
        <ProviderFilters
          v-if="list.showSearch"
          class="flex-[0_1_18rem] max-md:basis-full"
          @update:search="emit('search', $event)"
        />
        <ProviderLabelFilter
          v-if="list.labels.length"
          :model-value="list.labelFilter"
          :labels="list.labels"
          @update:model-value="emit('filter-label', $event)"
        />
      </div>
    </template>
    <div class="space-y-6">
      <section
        v-for="(section, index) in sections"
        :key="section.key"
        class="space-y-3 @container"
        data-testid="provider-section"
        :data-section="section.key"
      >
        <h3
          v-if="section.label"
          class="text-muted-foreground m-0 text-sm font-medium"
        >
          {{ $t(section.label) }}
        </h3>
        <!-- one box whose rows take its columns once it is wide enough; the
             rows lay themselves out against this @container -->
        <div v-if="viewMode === 'list'" class="@container">
          <div
            class="overflow-hidden rounded-(--radius-lg) border-[1px] border-border @4xl:grid @4xl:gap-x-4"
            :class="listColumnsClass"
          >
            <div
              v-if="columns.offers || columns.access"
              class="hidden h-9 items-center border-b-[1px] border-border bg-muted/50 px-4 text-xs font-medium text-muted-foreground @4xl:col-span-full @4xl:grid @4xl:grid-cols-subgrid"
              aria-hidden="true"
              data-testid="provider-columns"
            >
              <span>{{ $t("settings.provider_columns.name") }}</span>
              <span v-if="columns.offers">
                {{ $t("settings.provider_columns.offers") }}
              </span>
              <span v-if="columns.access">
                {{ $t("settings.provider_columns.access") }}
              </span>
            </div>
            <ItemGroup
              class="divide-y divide-border @4xl:col-span-full @4xl:grid @4xl:grid-cols-subgrid @4xl:[&>*]:col-span-full @4xl:[&>*]:grid @4xl:[&>*]:grid-cols-subgrid"
            >
              <slot v-if="index === 0" name="leading" />
              <template v-for="item in section.items" :key="item.instance_id">
                <slot name="row" :item="item" />
              </template>
            </ItemGroup>
          </div>
        </div>
        <template v-else>
          <div
            v-if="index === 0 && $slots.leading"
            class="rounded-(--radius-lg) border-[1px] border-border"
          >
            <slot name="leading" />
          </div>
          <!-- cards side by side share a row height; a single column has none
               to match, so each card keeps its own -->
          <div
            v-if="section.items.length"
            class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18.75rem),1fr))] gap-4 @min-[38.5rem]:auto-rows-fr"
          >
            <template v-for="item in section.items" :key="item.instance_id">
              <slot name="row" :item="item" />
            </template>
          </div>
        </template>
      </section>

      <Empty
        v-if="list.showEmptyState"
        class="rounded-(--radius-xl) border"
        :data-testid="emptyState.testId"
      >
        <EmptyMedia variant="icon">
          <component :is="emptyState.icon" />
        </EmptyMedia>
        <EmptyTitle>{{ $t(emptyState.title) }}</EmptyTitle>
        <EmptyDescription>{{ $t(emptyState.description) }}</EmptyDescription>
        <EmptyContent v-if="canAdd">
          <Button data-testid="add-provider-empty" @click="emit('add')">
            <Plus class="size-4" />
            {{ addProviderLabel(list.type) }}
          </Button>
        </EmptyContent>
      </Empty>

      <FilterEmptyState
        v-else-if="loaded && list.filteredProviders.length === 0"
        :icon="Puzzle"
        data-testid="providers-empty"
      />
    </div>
  </SettingsListPanel>
</template>

<script setup lang="ts">
import FilterEmptyState from "@/components/FilterEmptyState.vue";
import ProviderFilters from "@/components/ProviderFilters.vue";
import ProviderLabelFilter from "@/components/settings/providers/ProviderLabelFilter.vue";
import type { ProviderListColumns } from "@/components/settings/providers/ProviderRow.vue";
import SettingsListPanel, {
  type SettingsPanelAction,
} from "@/components/settings/SettingsListPanel.vue";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ItemGroup } from "@/components/ui/item";
import type {
  ProviderList,
  ProviderSection,
} from "@/composables/settings/providers/useProviderSources";
import { getCatalogType } from "@/helpers/provider_catalog";
import type { ProviderLabel } from "@/helpers/provider_labels";
import { canOwnSources } from "@/helpers/provider_permissions";
import { providerListPage } from "@/helpers/settings_sections";
import { type ProviderConfig, ProviderType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { KeyRound, Music, Plus, Puzzle } from "@lucide/vue";
import { match } from "ts-pattern";
import { computed, markRaw } from "vue";

/**
 * A list of providers on a settings page, in a panel headed by its name, with
 * its search, its filter on what the providers offer, its add button and its
 * empty state. The page renders the row of each provider.
 */
const props = defineProps<{
  list: ProviderList;
  // whether the providers have loaded, before which no empty state shows
  loaded: boolean;
  viewMode: "list" | "card";
  // the columns the list gives beside the names once it is wide enough
  columns: ProviderListColumns;
  // in place of the name the Marketplace gives the type of the list
  title?: string;
}>();

const emit = defineEmits<{
  (e: "search", query: string): void;
  // the list should show only the providers offering the label; null for all
  (e: "filter-label", label: ProviderLabel | null): void;
  // something should be added to the list
  (e: "add"): void;
  (e: "toggle-view-mode"): void;
}>();

const slots = defineSlots<{
  // a row above the ones of the providers, which stays when the list is empty
  leading?(): unknown;
  row(props: { item: ProviderConfig }): unknown;
}>();

// a list is titled by the name the Marketplace gives its type, or by its page
// for a type the Marketplace does not offer, unless the page names it
const heading = computed(
  () =>
    props.title ??
    $t(
      getCatalogType(props.list.type)?.label ??
        providerListPage(props.list.type)?.label ??
        props.list.type,
    ),
);

const count = computed(
  () => props.list.filteredProviders.length + (slots.leading ? 1 : 0),
);

const sections = computed((): ProviderSection[] =>
  props.list.sections.length || !slots.leading
    ? props.list.sections
    : [{ key: "leading", items: [] }],
);

// the names take what the other columns leave; once there is room for them and
// the row buttons, those grow to fit their values on one line, but leave the
// names at least 18rem
const listColumnsClass = computed(() => {
  const { offers, access } = props.columns;
  if (offers && access)
    return "@4xl:grid-cols-[minmax(0,1fr)_12rem_14rem_auto_auto] @5xl:grid-cols-[minmax(18rem,1fr)_minmax(12rem,max-content)_minmax(14rem,max-content)_auto_auto]";
  if (offers || access)
    return "@4xl:grid-cols-[minmax(0,1fr)_14rem_auto_auto] @5xl:grid-cols-[minmax(18rem,1fr)_minmax(14rem,max-content)_auto_auto]";
  return "@4xl:grid-cols-[minmax(0,1fr)_auto_auto]";
});

const canAdd = computed(() => canOwnSources() && props.list.canAdd);

const emptyState = computed(() =>
  props.list.type === ProviderType.AUTH
    ? {
        testId: "sign-in-methods-empty",
        icon: KeyRound,
        title: "settings.sign_in_methods.empty_title",
        description: canAdd.value
          ? "settings.sign_in_methods.empty"
          : "settings.sign_in_methods.empty_nothing_to_add",
      }
    : {
        testId: "music-sources-empty",
        icon: Music,
        title: "settings.music_sources_empty_title",
        description: canAdd.value
          ? "settings.music_sources_empty"
          : "settings.music_sources_shared_empty",
      },
);

// the empty state carries the add button while there is nothing to list
const actions = computed((): SettingsPanelAction[] => {
  if (!canAdd.value || props.list.showEmptyState) return [];
  return [
    {
      key: "add-provider",
      label: addProviderLabel(props.list.type),
      icon: markRaw(Plus),
      onSelect: () => emit("add"),
    },
  ];
});

function addProviderLabel(type: string) {
  return match(type)
    .with(ProviderType.MUSIC, () => $t("settings.add_music_provider"))
    .with(ProviderType.PLAYER, () => $t("settings.add_player_provider"))
    .with(ProviderType.METADATA, () => $t("settings.add_metadata_provider"))
    .with(ProviderType.PLUGIN, () => $t("settings.add_plugin_provider"))
    .with(ProviderType.AUDIO_ANALYSIS, () =>
      $t("settings.add_audio_analysis_provider"),
    )
    .with(ProviderType.AUTH, () => $t("settings.sign_in_methods.add"))
    .otherwise(() => $t("settings.add_new"));
}
</script>
