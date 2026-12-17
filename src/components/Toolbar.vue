<template>
  <!-- one inset for every view, lined up with the list rows' artwork and menus -->
  <v-toolbar :color="color" class="header ps-[5px] pe-[7px]">
    <template v-if="icon || $slots.prepend" #prepend>
      <slot name="prepend" />
      <v-btn
        v-if="icon"
        :icon="typeof icon === 'string' ? icon : undefined"
        size="small"
        :disabled="iconAction == null"
        :aria-label="toolbarIconLabel"
        :aria-hidden="toolbarIconLabel ? undefined : true"
        style="opacity: 0.8"
        @click="iconAction?.()"
      >
        <component :is="icon" v-if="typeof icon !== 'string'" class="w-6 h-6" />
      </v-btn>
    </template>

    <template #title>
      <div :class="{ 'toolbar-title-wrapper': subtitle }">
        <slot name="title">
          <button
            v-if="title || (store.mobileLayout && isDiscoverPage)"
            @click="emit('titleClicked')"
          >
            {{ title || (isDiscoverPage ? $t("discover") : "") }}
          </button>
        </slot>
        <span v-if="subtitle" class="toolbar-subtitle max-w-full truncate">{{
          subtitle
        }}</span>
      </div>
    </template>

    <template v-if="$slots.append || menuItems?.length" #append>
      <slot name="append" />
      <Button
        v-for="menuItem of directItems"
        :key="menuItem.label"
        variant="ghost"
        size="icon-lg"
        :title="menuItemLabel(menuItem)"
        :aria-label="menuItemLabel(menuItem)"
        :aria-haspopup="menuItem.subItems?.length ? 'menu' : undefined"
        :disabled="menuItem.disabled == true"
        @click="(e: MouseEvent) => onMenuItemClick(e, menuItem)"
      >
        <span class="relative inline-flex">
          <MenuItemIcon :icon="menuItem.icon" :size="22" />
          <span v-if="menuItem.active" :class="ACTIVE_DOT_CLASS"></span>
        </span>
      </Button>

      <!-- overflow menu with (remaining) items if on mobile -->
      <OverflowMenu v-if="overflowItems.length" :items="overflowItems">
        <Button
          variant="ghost"
          size="icon-lg"
          :title="$t('menu')"
          :aria-label="$t('menu')"
        >
          <span class="relative inline-flex">
            <EllipsisVertical class="size-[22px]" />
            <span v-if="menuActive" :class="ACTIVE_DOT_CLASS"></span>
          </span>
        </Button>
      </OverflowMenu>
    </template>
  </v-toolbar>
</template>

<script setup lang="ts">
import { $t } from "@/plugins/i18n";
import { ACTIVE_DOT_CLASS } from "@/constants";
import MenuItemIcon from "@/components/MenuItemIcon.vue";
import OverflowMenu from "@/components/OverflowMenu.vue";
import { Button } from "@/components/ui/button";
import {
  menuItemLabel,
  type ContextMenuItem,
} from "@/helpers/context_menu_item";
import { eventbus } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { EllipsisVertical } from "@lucide/vue";
import { getBreakpointValue } from "../plugins/breakpoint";

import type { Component } from "vue";
import { computed } from "vue";

interface Props {
  color?: string;
  icon?: string | Component;
  title?: string;
  subtitle?: string;
  menuItems?: ToolBarMenuItem[];
  enforceOverflowMenu?: boolean;
  menuActive?: boolean;
  isDiscoverPage?: boolean;
  iconAction?: () => void;
  iconLabel?: string;
}
const props = withDefaults(defineProps<Props>(), {
  color: "transparent",
  icon: undefined,
  title: undefined,
  subtitle: undefined,
  count: undefined,
  menuItems: undefined,
  enforceOverflowMenu: false,
  menuActive: false,
  iconAction: undefined,
  iconLabel: undefined,
});

const directItems = computed(
  () =>
    props.menuItems?.filter(
      (x) =>
        !x.hide &&
        (x.overflowAllowed === false ||
          (!props.enforceOverflowMenu && getBreakpointValue("bp8"))),
    ) ?? [],
);

const overflowItems = computed(() =>
  !getBreakpointValue("bp8") || props.enforceOverflowMenu
    ? (props.menuItems?.filter(
        (x) => x.hide != true && x.overflowAllowed !== false,
      ) ?? [])
    : [],
);

const onMenuItemClick = (
  event: MouseEvent | KeyboardEvent,
  menuItem: ToolBarMenuItem,
) => {
  event.preventDefault();
  if (menuItem.subItems?.length) {
    // Open submenu via global context menu
    // Map closeOnContentClick to close_on_click on subItems if needed
    const items =
      menuItem.closeOnContentClick === false
        ? menuItem.subItems.map((item) => ({
            ...item,
            close_on_click: item.close_on_click ?? false,
          }))
        : menuItem.subItems;
    const posX = "clientX" in event ? event.clientX : 0;
    const posY = "clientY" in event ? event.clientY : 0;
    eventbus.emit("contextmenu", {
      items,
      posX,
      posY,
    });
  } else if (menuItem.action) {
    // Execute direct action
    menuItem.action();
  }
};

const toolbarIconLabel = computed(() => {
  if (props.iconAction == null && !props.iconLabel) return undefined;
  if (props.iconLabel) return props.iconLabel;
  // an actionable icon is a back button; name it after its action, never
  // after the page title
  if (props.iconAction != null) return $t("back");
  return undefined;
});

// emitters
const emit = defineEmits<{
  (e: "iconClicked"): void;
  (e: "titleClicked"): void;
}>();
</script>

<script lang="ts">
export interface ToolBarMenuItem extends ContextMenuItem {
  active?: boolean;
  subItems?: ContextMenuItem[];
  overflowAllowed?: boolean;
  closeOnContentClick?: boolean;
}
</script>

<style scoped>
.header.v-toolbar {
  height: 55px;
}

.header.v-toolbar :deep(.v-toolbar__content) {
  height: 55px !important;
  min-height: 55px !important;
  padding-top: 0;
  padding-bottom: 0;
  align-items: center;
  /* anchors the centred slot */
  position: relative;
}

.header.v-toolbar :deep(.v-toolbar-title) {
  margin-inline-start: 10px !important;
}

.header.v-toolbar :deep(.v-toolbar__prepend) {
  margin-inline-start: 12px !important;
  margin-inline-end: 0px !important;
}

.header.v-toolbar > .v-toolbar__content > .v-toolbar__append {
  margin-inline-end: 5px;
}

.header.v-toolbar-default > .v-toolbar__content > .v-toolbar__append {
  margin-inline-end: 10px;
}

/* Mobile branding on the left */
.toolbar-prepend {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.toolbar-title-wrapper {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  line-height: 1.2;
}

.toolbar-subtitle {
  font-size: 0.7rem;
  font-weight: 400;
  opacity: 0.6;
}
</style>
