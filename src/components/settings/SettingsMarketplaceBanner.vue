<template>
  <RouterLink
    :to="section.route"
    class="group rounded-(--radius-xl) text-inherit no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    data-testid="settings-marketplace-banner"
  >
    <Card
      class="flex-row items-start gap-4 rounded-(--radius-xl) card-hover p-5 max-md:gap-3 max-md:p-4"
    >
      <SettingsIcon
        :icon="section.icon"
        :color="section.color"
        class="size-12 max-md:size-10"
      />
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-3">
          <h3
            class="m-0 min-w-0 flex-1 text-lg leading-snug font-semibold max-md:text-base"
          >
            {{ t(section.label) }}
          </h3>
          <!-- the negative margin centres the chevron on the title line
               without making that line taller -->
          <span
            class="-my-1.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/5 text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary max-md:-my-1 max-md:size-7"
          >
            <ChevronRight class="size-5" aria-hidden="true" />
          </span>
        </div>
        <p class="m-0 mt-0.5 text-sm leading-normal text-muted-foreground">
          {{ t(section.description) }}
        </p>
      </div>
    </Card>
  </RouterLink>
</template>

<script setup lang="ts">
import SettingsIcon from "@/components/settings/SettingsIcon.vue";
import { Card } from "@/components/ui/card";
import type { SettingsMenuPage } from "@/helpers/settings_sections";
import { ChevronRight } from "@lucide/vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";

/**
 * The Marketplace as a banner across the settings page.
 */
defineProps<{
  section: SettingsMenuPage;
}>();

const { t } = useI18n();
</script>
