<template>
  <div v-if="viewMode === 'card'" class="flex flex-col gap-4">
    <SettingsMarketplaceBanner v-if="marketplace" :section="marketplace" />
    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <SettingsSectionLink
        v-for="section in featuredSections"
        :key="section.key"
        :section="section"
        variant="featured"
      />
    </div>
    <div
      class="grid grid-cols-1 gap-3 md:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] md:gap-4 min-[960px]:grid-cols-2 xl:grid-cols-3"
    >
      <SettingsSectionLink
        v-for="section in regularSections"
        :key="section.key"
        :section="section"
        variant="card"
      />
    </div>
  </div>

  <nav v-else :aria-label="t('settings.settings')">
    <ItemGroup>
      <SettingsSectionLink
        v-for="section in overviewSections"
        :key="section.key"
        :section="section"
        variant="list"
      />
    </ItemGroup>
  </nav>
</template>

<script setup lang="ts">
import SettingsMarketplaceBanner from "@/components/settings/SettingsMarketplaceBanner.vue";
import SettingsSectionLink from "@/components/settings/SettingsSectionLink.vue";
import { ItemGroup } from "@/components/ui/item";
import {
  isSettingsDialog,
  type SettingsSection,
} from "@/helpers/settings_sections";
import {
  hasCompanionSettings,
  openCompanionSettings,
} from "@/plugins/companion";
import { Monitor } from "@lucide/vue";
import { computed } from "vue";
import { toast } from "vue-sonner";
import { useI18n } from "vue-i18n";

/**
 * The menu of the settings page. As cards, the Marketplace leads as a banner
 * and Music and Players follow as featured cards; as a list, every section in
 * its order.
 */
const props = defineProps<{
  // the sections the current user may open, in display order
  sections: readonly SettingsSection[];
  viewMode: "list" | "card";
}>();

const MARKETPLACE_SECTION = "catalog";
const FEATURED_SECTIONS = ["music", "players"];

const { t } = useI18n();

const marketplace = computed(() => {
  const section = props.sections.find(
    (section) => section.key === MARKETPLACE_SECTION,
  );
  return section && !isSettingsDialog(section) ? section : undefined;
});

const featuredSections = computed(() =>
  props.sections.filter((section) => FEATURED_SECTIONS.includes(section.key)),
);

const companionSection = {
  key: "desktop_companion",
  label: "settings.desktop_companion",
  description: "settings.desktop_companion_description",
  icon: Monitor,
  color: "blue",
  async openWindow() {
    try {
      await openCompanionSettings();
      toast.success(t("settings.desktop_companion_opened"));
    } catch {
      toast.error(t("settings.desktop_companion_error"));
    }
  },
} as const;

const overviewSections = computed(() => {
  if (!hasCompanionSettings.value) return props.sections;
  return props.sections.flatMap<SettingsSection | typeof companionSection>(
    (section) =>
      section.key === "profile" ? [section, companionSection] : [section],
  );
});

const regularSections = computed(() =>
  overviewSections.value.filter(
    (section) =>
      section.key !== MARKETPLACE_SECTION &&
      !FEATURED_SECTIONS.includes(section.key),
  ),
);
</script>
