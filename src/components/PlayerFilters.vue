<template>
  <!-- on a phone the search and the filters lay out in the row of the panel
       (see SettingsListPanel): the search stays beside what ends that row and
       the filters get a full row under them, which scrolls sideways when they
       do not fit. On a tablet the filters go under the search. Vuetify has
       flex-wrap and order classes that ignore a breakpoint, so those are on a
       variant alone -->
  <div
    class="flex flex-1 items-stretch gap-3 max-md:contents md:max-[961px]:flex-col min-[961px]:flex-wrap"
  >
    <SearchInput
      v-model="searchQuery"
      :placeholder="$t('search')"
      class="max-w-[400px] min-w-[250px] flex-[1_1_auto] max-md:max-w-none max-md:min-w-0 max-md:flex-1"
    />
    <!-- the padding leaves room for the focus ring of a filter inside the
         scrolling row, whose filters are a little tighter so they sooner fit -->
    <div
      ref="scroller"
      class="flex shrink-0 gap-2 max-md:order-last max-md:-m-1 max-md:basis-[calc(100%+0.5rem)] max-md:gap-1.5 max-md:overflow-x-auto max-md:p-1 max-md:[scrollbar-width:none] md:flex-wrap md:max-[961px]:w-full max-md:[&>button]:px-2.5"
      :class="fadeClass"
      @focusin="revealFilter"
    >
      <FacetedFilter
        v-model="selectedProviders"
        :title="$t('settings.player_provider')"
        :options="providerOptions"
      />
      <FacetedFilter
        v-model="selectedPlayerTypes"
        :title="$t('settings.player_type_label')"
        :options="playerTypeOptions"
      />
      <FacetedFilter
        v-model="selectedStatuses"
        :title="$t('settings.player_status_label')"
        :options="statusOptions"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import FacetedFilter from "@/components/FacetedFilter.vue";
import { SearchInput } from "@/components/ui/search-input";
import { useScrollFade } from "@/composables/useScrollFade";
import { api } from "@/plugins/api";
import { PlayerType, ProviderType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, ref, useTemplateRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

const router = useRouter();
const route = useRoute();

const fadeClass = useScrollFade(useTemplateRef<HTMLElement>("scroller"));

// a filter grows by its count once filled in, so the one that takes focus,
// as it does when its options close, is brought into view in the scrolling row
const revealFilter = function (event: FocusEvent) {
  (event.target as HTMLElement).scrollIntoView({
    block: "nearest",
    inline: "nearest",
  });
};

const searchQuery = ref<string>("");
const selectedProviders = ref<string[]>([]);
const selectedPlayerTypes = ref<string[]>([]);
const selectedStatuses = ref<string[]>([]);

let searchDebounceTimeout: ReturnType<typeof setTimeout> | null = null;
let providersDebounceTimeout: ReturnType<typeof setTimeout> | null = null;
let typesDebounceTimeout: ReturnType<typeof setTimeout> | null = null;
let statusesDebounceTimeout: ReturnType<typeof setTimeout> | null = null;

const providerOptions = computed(() =>
  Object.values(api.providers)
    .filter((x) => x.available && x.type === ProviderType.PLAYER)
    .map((x) => ({
      label: x.name || api.providerManifests[x.domain]?.name || x.domain,
      value: x.instance_id,
    }))
    .sort((a, b) => a.label.localeCompare(b.label)),
);

const playerTypeOptions = computed(() => [
  { label: $t("player_type.player"), value: PlayerType.PLAYER },
  { label: $t("player_type.group"), value: PlayerType.GROUP },
  { label: $t("player_type.multi_channel"), value: PlayerType.MULTI_CHANNEL },
  { label: $t("player_type.source"), value: PlayerType.SOURCE },
]);

const statusOptions = computed(() => [
  { label: $t("settings.player_status.available"), value: "available" },
  { label: $t("settings.player_status.needs_setup"), value: "needs_setup" },
  { label: $t("settings.player_status.unavailable"), value: "unavailable" },
  { label: $t("settings.player_status.disabled"), value: "disabled" },
]);

// Emits
const emit = defineEmits<{
  (e: "update:search", value: string): void;
  (e: "update:providers", value: string[]): void;
  (e: "update:types", value: string[]): void;
  (e: "update:statuses", value: string[]): void;
}>();

const initializeFromUrl = function () {
  if (route.query.search) {
    searchQuery.value = route.query.search as string;
  }

  if (route.query.providers) {
    const providers = route.query.providers as string;
    selectedProviders.value = providers.split(",");
  }

  if (route.query.types) {
    const types = route.query.types as string;
    selectedPlayerTypes.value = types.split(",");
  }

  if (route.query.status) {
    const statuses = route.query.status as string;
    selectedStatuses.value = statuses.split(",");
  }
};

watch(searchQuery, (newQuery) => {
  emit("update:search", newQuery);

  if (searchDebounceTimeout) {
    clearTimeout(searchDebounceTimeout);
  }
  searchDebounceTimeout = setTimeout(() => {
    const query = { ...route.query };
    if (newQuery) {
      query.search = newQuery;
    } else {
      delete query.search;
    }
    router.replace({ query });
  }, 750);
});

watch(
  selectedProviders,
  (newProviders) => {
    emit("update:providers", newProviders);

    if (providersDebounceTimeout) {
      clearTimeout(providersDebounceTimeout);
    }
    providersDebounceTimeout = setTimeout(() => {
      const query = { ...route.query };
      if (newProviders.length > 0) {
        query.providers = newProviders.join(",");
      } else {
        delete query.providers;
      }
      router.replace({ query });
    }, 750);
  },
  { deep: true },
);

watch(
  selectedPlayerTypes,
  (newTypes) => {
    emit("update:types", newTypes);

    if (typesDebounceTimeout) {
      clearTimeout(typesDebounceTimeout);
    }
    typesDebounceTimeout = setTimeout(() => {
      const query = { ...route.query };
      if (newTypes.length > 0) {
        query.types = newTypes.join(",");
      } else {
        delete query.types;
      }
      router.replace({ query });
    }, 750);
  },
  { deep: true },
);

watch(
  selectedStatuses,
  (newStatuses) => {
    emit("update:statuses", newStatuses);

    if (statusesDebounceTimeout) {
      clearTimeout(statusesDebounceTimeout);
    }
    statusesDebounceTimeout = setTimeout(() => {
      const query = { ...route.query };
      if (newStatuses.length > 0) {
        query.status = newStatuses.join(",");
      } else {
        delete query.status;
      }
      router.replace({ query });
    }, 750);
  },
  { deep: true },
);

initializeFromUrl();
</script>
