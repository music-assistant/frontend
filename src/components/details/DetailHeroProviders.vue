<template>
  <!-- a phone header keeps to the item and how to play it -->
  <div
    v-if="providers.length && !isPhone"
    class="detail-hero-providers flex flex-wrap items-center justify-end gap-x-4 gap-y-2.5"
  >
    <TooltipProvider>
      <!-- bare icons; each icon's tooltip names its service -->
      <Tooltip v-for="provider in providers" :key="provider.domain">
        <TooltipTrigger as-child>
          <!-- a service with a page for the item opens it in a new tab -->
          <component
            :is="provider.url ? 'a' : 'span'"
            class="detail-hero-providers__service inline-flex items-center"
            :class="[FOCUS_CLASS, { [LINK_CLASS]: provider.url }]"
            :href="provider.url"
            :target="provider.url ? '_blank' : undefined"
            :rel="provider.url ? 'noopener noreferrer' : undefined"
            :tabindex="provider.url ? undefined : 0"
            :role="provider.url ? undefined : 'img'"
            :aria-label="provider.name"
          >
            <ProviderIcon
              :domain="provider.domain"
              :size="ICON_SIZE"
              hide-title
            />
          </component>
        </TooltipTrigger>
        <TooltipContent>{{ provider.name }}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  </div>
</template>

<script setup lang="ts">
import ProviderIcon from "@/components/ProviderIcon.vue";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { mappedServices } from "@/plugins/api/helpers";
import type { MediaItem } from "@/plugins/api/interfaces";
import { isPhoneSizedScreen } from "@/plugins/breakpoint";
import { computed } from "vue";

export interface Props {
  item: MediaItem;
}
const props = defineProps<Props>();

const ICON_SIZE = 20;
const FOCUS_CLASS =
  "focus-visible:rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--v-theme-primary))]";
const LINK_CLASS = "hover:opacity-80";

// one entry per music service, however many accounts of it hold the item
const providers = computed(() => mappedServices(props.item));

const isPhone = computed(() => isPhoneSizedScreen());
</script>
