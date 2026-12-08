<template>
  <!-- the shelf runs to the edges of the settings page, its gutter keeps the
       title and the first card on the page grid -->
  <EditorialShelf :class="shelfClass" :nav-center="NAV_CENTER">
    <template #header>
      <h2 class="m-0 text-lg font-semibold">
        {{ title }}
      </h2>
    </template>
    <!-- the padding holds the lift and the shadow of a hovered card -->
    <div
      v-for="suggestion in suggestions"
      :key="suggestion.entry.manifest.domain"
      class="w-72 shrink-0 snap-start pt-1 pb-4 max-sm:w-[72%]"
    >
      <CatalogCard
        :entry="suggestion.entry"
        :installing="installing.has(suggestion.entry.manifest.domain)"
        :paired-with="suggestion.pairedWith"
        :dismissible="isPersonalSuggestion(suggestion)"
        show-type
        @open="emit('open', suggestion.entry)"
        @add="emit('add', suggestion.entry)"
        @dismiss="emit('dismiss', suggestion.entry.manifest.domain)"
      />
    </div>
  </EditorialShelf>
</template>

<script setup lang="ts">
import EditorialShelf from "@/components/discover/EditorialShelf.vue";
import CatalogCard from "@/components/settings/catalog/CatalogCard.vue";
import {
  type CatalogSuggestion,
  isPersonalSuggestion,
} from "@/helpers/catalog_recommendations";
import type { CatalogEntry } from "@/helpers/provider_catalog";

interface Props {
  suggestions: CatalogSuggestion[];
  title: string;
  // the domains being installed from the community catalog
  installing: ReadonlySet<string>;
}

defineProps<Props>();

const emit = defineEmits<{
  (e: "open", entry: CatalogEntry): void;
  (e: "add", entry: CatalogEntry): void;
  (e: "dismiss", domain: string): void;
}>();

// the middle of a card, from the top of the row
const NAV_CENTER = 107;

const shelfClass =
  "-mx-6 mb-0 [--ed-card-pad:0px] [--ed-gutter:24px] max-md:-mx-3 max-md:[--ed-gutter:12px]";
</script>
