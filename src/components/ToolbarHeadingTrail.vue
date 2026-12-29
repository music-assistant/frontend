<template>
  <BreadcrumbList
    class="max-w-full flex-nowrap gap-1 overflow-x-auto text-[0.7rem] leading-[1.6] whitespace-nowrap text-inherit [scrollbar-width:none] max-[601px]:text-[0.65rem] sm:gap-1 [&::-webkit-scrollbar]:hidden"
  >
    <!-- the trail can outgrow the toolbar, so it scrolls rather than pushing the
         actions off the end -->
    <template v-for="(crumb, index) in crumbs" :key="index">
      <BreadcrumbSeparator v-if="index > 0" class="opacity-60">
        /
      </BreadcrumbSeparator>
      <!-- the page you are on stands out and the trail above it recedes -->
      <BreadcrumbItem :class="{ 'opacity-60': !crumb.disabled }">
        <!-- stands in for the crumbs a phone has no room for, and reveals them
             on tap -->
        <button
          v-if="index === collapsedIndex"
          type="button"
          class="px-0.5"
          :aria-label="t('tooltip.show_full_path')"
          :title="t('tooltip.show_full_path')"
          @click="emit('expand')"
        >
          {{ crumb.title }}
        </button>
        <BreadcrumbPage v-else-if="crumb.disabled" class="text-inherit">
          {{ crumb.title }}
        </BreadcrumbPage>
        <!-- crumbs can share a route and differ only by query, which RouterLink
             does not look at when it marks the current page -->
        <BreadcrumbLink v-else-if="crumb.to" as-child>
          <RouterLink :to="crumb.to" aria-current-value="false">
            {{ crumb.title }}
          </RouterLink>
        </BreadcrumbLink>
        <template v-else>{{ crumb.title }}</template>
      </BreadcrumbItem>
    </template>
  </BreadcrumbList>
</template>

<script setup lang="ts">
import type { ToolbarHeadingItem } from "@/components/ToolbarHeading.vue";
import {
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";

interface Props {
  crumbs: ToolbarHeadingItem[];
  // the crumb that stands in for the ones a phone has no room for
  collapsedIndex?: number;
}
withDefaults(defineProps<Props>(), {
  collapsedIndex: undefined,
});

const emit = defineEmits<{
  expand: [];
}>();

const { t } = useI18n();
</script>
