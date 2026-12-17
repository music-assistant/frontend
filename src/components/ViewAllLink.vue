<template>
  <RouterLink :to="to" class="view-all-link" :aria-label="ariaLabel">
    {{ label }}
  </RouterLink>
</template>

<script setup lang="ts">
import { $t } from "@/plugins/i18n";
import { computed } from "vue";
import type { RouteLocationRaw } from "vue-router";

const props = defineProps<{
  to: RouteLocationRaw;
  // what the link opens in full, for screen readers
  name?: string;
  // how many items it opens, shown with the label when known
  count?: number;
  // where those items come from, for a name other links share; left out of
  // the label when a count is given
  source?: string;
}>();

const label = computed(() =>
  props.count === undefined
    ? $t("view_all")
    : $t("view_all_count", { count: props.count }),
);
const ariaLabel = computed(() => {
  if (!props.name) return undefined;
  if (props.source && props.count === undefined)
    return $t("tooltip.view_all_from_source", {
      name: props.name,
      source: props.source,
    });
  return props.count === undefined
    ? $t("tooltip.view_all", { name: props.name })
    : $t("tooltip.view_all_count", { name: props.name, count: props.count });
});
</script>

<style scoped>
.view-all-link {
  flex: none;
  font-size: 13px;
  font-weight: 500;
  color: rgb(var(--v-theme-primary));
  text-decoration: none;
  white-space: nowrap;
}
.view-all-link:hover,
.view-all-link:focus-visible {
  text-decoration: underline;
}
</style>
