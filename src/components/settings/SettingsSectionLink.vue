<template>
  <component
    :is="link.is"
    v-if="variant === 'featured'"
    v-bind="link.attrs"
    class="group w-full rounded-(--radius-xl) text-left text-inherit no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    data-testid="settings-section-featured"
  >
    <Card
      class="h-full flex-row items-start gap-4 rounded-(--radius-xl) card-hover p-5 max-md:gap-3 max-md:p-4"
    >
      <SettingsIcon
        :icon="section.icon"
        :color="section.color"
        class="size-12 max-md:size-10"
      />
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-3">
          <h3 class="m-0 min-w-0 flex-1 text-base leading-snug font-semibold">
            {{ t(section.label) }}
          </h3>
          <!-- the negative margin centres the chevron on the title line
               without making that line taller -->
          <span
            class="-my-1.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/5 text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary max-md:-my-1 max-md:size-7"
          >
            <component :is="indicator" class="size-5" aria-hidden="true" />
          </span>
        </div>
        <p class="m-0 mt-0.5 text-sm leading-normal text-muted-foreground">
          {{ t(section.description) }}
        </p>
      </div>
    </Card>
  </component>

  <component
    :is="link.is"
    v-else-if="variant === 'card'"
    v-bind="link.attrs"
    class="group w-full rounded-(--radius-xl) text-left text-inherit no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    data-testid="settings-section-card"
  >
    <Card class="h-full gap-2 rounded-(--radius-xl) card-hover px-4 pt-4 pb-5">
      <div class="flex items-center gap-3">
        <SettingsIcon
          :icon="section.icon"
          :color="section.color"
          class="size-9"
        />
        <h3 class="m-0 min-w-0 flex-1 text-base leading-snug font-semibold">
          {{ t(section.label) }}
        </h3>
        <span
          class="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/5 text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary max-md:size-7"
        >
          <component :is="indicator" class="size-5" aria-hidden="true" />
        </span>
      </div>
      <p class="m-0 text-sm leading-normal text-muted-foreground">
        {{ t(section.description) }}
      </p>
    </Card>
  </component>

  <Item
    v-else
    as-child
    class="group w-full gap-5 rounded-(--radius-xl) border-0 py-3.5 text-left hover:bg-accent/50 max-md:gap-4 md:px-4 max-md:px-3"
  >
    <component
      :is="link.is"
      v-bind="link.attrs"
      class="text-inherit no-underline"
    >
      <ItemMedia>
        <SettingsIcon :icon="section.icon" :color="section.color" />
      </ItemMedia>
      <ItemContent class="gap-1">
        <ItemTitle class="text-base leading-snug font-semibold">
          {{ t(section.label) }}
        </ItemTitle>
        <ItemDescription class="max-md:text-[13px]">
          {{ t(section.description) }}
        </ItemDescription>
      </ItemContent>
      <component
        :is="indicator"
        class="size-5 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
        aria-hidden="true"
      />
    </component>
  </Item>
</template>

<script setup lang="ts">
import SettingsIcon from "@/components/settings/SettingsIcon.vue";
import { Card } from "@/components/ui/card";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  isSettingsDialog,
  type SettingsMenuEntry,
  type SettingsSection,
} from "@/helpers/settings_sections";
import { eventbus } from "@/plugins/eventbus";
import { ChevronRight, ExternalLink } from "@lucide/vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";

interface Props {
  section:
    SettingsSection | (SettingsMenuEntry & { openWindow: () => Promise<void> });
  // a featured card puts the icon beside the description too, a card only
  // beside the title
  variant: "featured" | "card" | "list";
}

const props = defineProps<Props>();

const { t } = useI18n();

const indicator = computed(() =>
  "openWindow" in props.section ? ExternalLink : ChevronRight,
);
const link = computed(() => {
  const section = props.section;
  if ("openWindow" in section) {
    return {
      is: "button",
      attrs: { type: "button", onClick: section.openWindow },
    };
  }
  if (isSettingsDialog(section)) {
    return {
      is: "button",
      attrs: {
        type: "button",
        onClick: () => eventbus.emit("setupFlowDialog", { ...section.dialog }),
      },
    };
  }
  return { is: RouterLink, attrs: { to: section.route } };
});
</script>
