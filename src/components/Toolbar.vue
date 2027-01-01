<template>
  <!-- one inset for every view, lined up with the list rows' artwork and menus.
       The toolbar-* classes let a view restyle a part with its own utilities -->
  <header
    class="flex h-[55px] w-full shrink-0 items-center overflow-hidden ps-[5px] pe-[7px]"
  >
    <div
      v-if="icon || $slots.prepend"
      class="toolbar-prepend ms-3 flex items-center"
    >
      <slot name="prepend" />
      <Button
        v-if="icon"
        variant="ghost"
        size="icon-lg"
        class="w-[50px] opacity-80 disabled:opacity-80"
        :disabled="iconAction == null"
        :aria-label="toolbarIconLabel"
        :aria-hidden="toolbarIconLabel ? undefined : true"
        @click="iconAction?.()"
      >
        <component :is="icon" class="size-6" />
      </Button>
    </div>

    <div
      class="toolbar-title ms-2.5 min-w-0 flex-1 text-xl leading-7 font-normal tracking-normal"
    >
      <div
        class="overflow-hidden whitespace-nowrap"
        :class="{
          'flex flex-col items-start justify-center leading-[1.2]': subtitle,
        }"
      >
        <slot name="title">
          <button
            v-if="title || (store.mobileLayout && isDiscoverPage)"
            @click="emit('titleClicked')"
          >
            {{ title || (isDiscoverPage ? $t("discover") : "") }}
          </button>
        </slot>
        <span
          v-if="subtitle"
          class="max-w-full truncate text-[0.7rem] font-normal opacity-60"
          >{{ subtitle }}</span
        >
      </div>
    </div>

    <div
      v-if="$slots.append || menuItems?.length"
      class="toolbar-append ms-auto me-1 flex items-center"
    >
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
      <ToolbarOverflowMenu
        v-if="overflowItems.length"
        :items="overflowItems"
        :active="menuActive"
      />
    </div>
  </header>
</template>

<script setup lang="ts">
import { $t } from "@/plugins/i18n";
import { ACTIVE_DOT_CLASS } from "@/constants";
import MenuItemIcon from "@/components/MenuItemIcon.vue";
import ToolbarOverflowMenu from "@/components/ToolbarOverflowMenu.vue";
import { Button } from "@/components/ui/button";
import {
  menuItemLabel,
  type ContextMenuItem,
} from "@/helpers/context_menu_item";
import { eventbus } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { getBreakpointValue } from "../plugins/breakpoint";

import type { Component } from "vue";
import { computed } from "vue";

interface Props {
  icon?: Component;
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
