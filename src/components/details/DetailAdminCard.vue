<template>
  <div
    class="detail-admin [&_.toolbar-title]:text-[22px] [&_.toolbar-title]:font-bold [&_.toolbar-title]:tracking-[-0.4px] max-[769px]:[&_.toolbar-title]:text-[19px]"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import { provideDetailAdminCard } from "@/composables/useDetailAdminCard";

provideDetailAdminCard();
</script>

<style scoped>
/* the shared admin sections keep their own toolbar and content, but take the
   page's row title and gutter and sit in a card each; their inline bottom margin
   is the only spacing they set themselves, hence the override */
.detail-admin :deep(section) {
  margin: 16px 28px 0 !important;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  overflow: hidden;
}
.detail-admin :deep(.v-divider),
.detail-admin :deep(.genre-management-separator),
.detail-admin :deep(.media-images-separator) {
  display: none;
}
/* the lists and image tiles inside sit on the card instead of painting their own surface */
.detail-admin :deep(.v-list) {
  background: transparent;
  box-shadow: none;
}
.detail-admin :deep(.v-list) {
  padding: 0;
}
@media (max-width: 768px) {
  .detail-admin :deep(section) {
    margin: 12px 16px 0 !important;
  }
}
</style>
