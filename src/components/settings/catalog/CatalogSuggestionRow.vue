<template>
  <!-- the shelf runs to the edges of the settings page, its gutter keeps the
       title and the first card on the page grid -->
  <EditorialShelf :class="shelfClass" :gap="CARD_GAP" nav-center="middle">
    <!-- the margin takes back the extra padding above the cards -->
    <template #header>
      <h2 class="m-0 -mb-3 text-lg font-semibold">
        {{ title }}
      </h2>
    </template>
    <!-- the padding holds the lift and the shadow of a hovered card, the same
         above and below so the arrows centre on the cards -->
    <div
      v-for="suggestion in suggestions"
      :key="suggestion.entry.manifest.domain"
      class="w-72 shrink-0 snap-start py-4 max-sm:w-[72%]"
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

// the cards have no inner padding, so they keep the same gap on phones
const CARD_GAP = 16;

const shelfClass =
  "-mx-6 mb-0 [--ed-card-pad:0px] [--ed-gutter:24px] [--ed-phone-gap:16px] max-md:-mx-3 max-md:[--ed-gutter:12px]";
</script>
