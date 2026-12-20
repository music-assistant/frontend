<template>
  <section class="p-6 max-md:px-3 max-md:py-4">
    <PlayerSettingsHeader
      v-if="config"
      :config="config"
      :player="player"
      :setup-label="playerSetupLabel"
      :can-troubleshoot="canTroubleshoot"
      @rename="renamePlayer"
      @open-menu="openPlayerMenu"
      @setup="startPlayerSetup"
      @troubleshoot="startTroubleshooter"
    />

    <PlayerStatusBanner
      v-if="config && !config.enabled"
      class="max-md:mb-4 md:mb-6"
      :message="$t('settings.player_disabled')"
      :action-label="$t('settings.enable_player')"
      :loading="enabling"
      dismissible
      @action="enablePlayer"
    />
    <PlayerStatusBanner
      v-if="
        config && config.enabled && api.players[config.player_id]?.needs_setup
      "
      class="max-md:mb-4 md:mb-6"
      :message="setupReason ?? $t('settings.player_needs_setup')"
      :action-label="$t('settings.start_setup')"
      @action="startPlayerSetup"
    />
    <PlayerStatusBanner
      v-else-if="
        config && config.enabled && !api.players[config.player_id]?.available
      "
      class="max-md:mb-4 md:mb-6"
      :message="setupReason ?? $t('settings.player_not_available')"
    />

    <PlayerSettingsLinks
      v-if="config"
      :player-id="config.player_id"
      :has-outputs="configPages.has('outputs')"
      :has-controls="configPages.has('controls')"
      class="max-md:mb-4 md:mb-6"
    />

    <!-- the outputs of a group show on this page -->
    <edit-config
      v-if="config"
      ref="editConfig"
      :disabled="!config?.enabled"
      :config-entries="config_entries"
      :output-protocols="player?.output_protocols || []"
      @submit="onSubmit"
      @action="onAction"
      @immediate-apply="onImmediateApply"
    />

    <div
      v-if="loading || enabling"
      data-testid="loading-overlay"
      class="fixed inset-0 z-[2000] flex items-center justify-center bg-black/[0.565]"
    >
      <Spinner class="text-primary size-16" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { Spinner } from "@/components/ui/spinner";
import { computed, markRaw, ref } from "vue";
import { useRouter } from "vue-router";
import { useMediaQuery } from "@vueuse/core";
import { api } from "@/plugins/api";
import { ConfigValueType } from "@/plugins/api/interfaces";
import type { ConfigEntryUI } from "@/helpers/config_entry_ui";
import { goBack } from "@/helpers/navigation";
import {
  getPlayerConfigPage,
  getPlayerSetupLabel,
  GROUP_MEMBERS_CATEGORY,
  isGroupSettingsEntry,
  PLAYER_DOCS_URL,
  type PlayerConfigPage,
} from "@/helpers/player_config";
import {
  canTroubleshootPlayer,
  getPlayerSettingsMenuItems,
} from "@/helpers/player_settings_actions";
import { getPlayerSetupReason } from "@/helpers/players";
import { openLinkInNewTab } from "@/helpers/utils";
import { useMultiChannelCandidates } from "@/composables/settings/players/useMultiChannelCandidates";
import { usePlayerConfig } from "@/composables/settings/players/usePlayerConfig";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { BookOpen, RotateCcw } from "@lucide/vue";
import EditConfig from "./EditConfig.vue";
import PlayerSettingsHeader from "./PlayerSettingsHeader.vue";
import PlayerStatusBanner from "@/components/settings/players/PlayerStatusBanner.vue";
import PlayerSettingsLinks from "./PlayerSettingsLinks.vue";

// Tailwind's max-sm, below which the header card hides its footer
const FOOTER_HIDDEN_QUERY = "(width < 40rem)";

// global refs
const router = useRouter();
const footerHidden = useMediaQuery(FOOTER_HIDDEN_QUERY);
const editConfig = ref<InstanceType<typeof EditConfig>>();

// props
const props = defineProps<{
  playerId?: string;
}>();

const {
  config,
  player,
  loading,
  enabling,
  enablePlayer,
  reloadConfig,
  save,
  onImmediateApply,
  onAction,
} = usePlayerConfig(() => props.playerId, editConfig);

// computed properties
const { layouts: multiChannelLayouts } = useMultiChannelCandidates(player);

const playerSetupLabel = computed(() =>
  config.value?.enabled ? getPlayerSetupLabel(player.value) : undefined,
);

const setupReason = computed(() => getPlayerSetupReason(player.value));

const canTroubleshoot = computed(
  () => !!config.value && canTroubleshootPlayer(config.value),
);

// the outputs (but for those of a group) and the player controls have pages of their own
const config_entries = computed(() => {
  if (!config.value) return [];
  const player = api.players[config.value.player_id];
  if (!player) return [];

  const groupEntries: ConfigEntryUI[] = [];
  const otherEntries: ConfigEntryUI[] = [];
  for (const entry of Object.values(config.value.values)) {
    if (getPlayerConfigPage(entry, player) !== "player") continue;
    // the entry itself is recategorised, so an edit to it survives a recompute
    if (isGroupSettingsEntry(entry, player)) {
      entry.category = GROUP_MEMBERS_CATEGORY;
      entry.category_label = $t(`settings.category.${GROUP_MEMBERS_CATEGORY}`);
    }
    if (entry.category === GROUP_MEMBERS_CATEGORY) groupEntries.push(entry);
    else otherEntries.push(entry);
  }
  // leading the list puts the members right after the general settings
  return [...groupEntries, ...otherEntries];
});

// the pages that show an entry of the config, so no row leads to an empty page
const configPages = computed(() => {
  const pages = new Set<PlayerConfigPage>();
  if (!config.value || !player.value) return pages;
  for (const entry of Object.values(config.value.values)) {
    if (!entry.hidden) pages.add(getPlayerConfigPage(entry, player.value));
  }
  return pages;
});

// methods
const resetToDefaults = function () {
  editConfig.value?.resetToDefaults();
};

const openPlayerMenu = function (evt: MouseEvent) {
  if (!config.value) return;
  const menuItems = getPlayerSettingsMenuItems(config.value, {
    // the player is gone, and with it the page showing its settings; unsaved
    // edits have nothing left to save to, so they must not hold the way out
    onDeleted: () => {
      editConfig.value?.discardChanges();
      router.replace({ name: "playersettings" });
    },
    // the player went into the one that stays, which now holds its settings
    onMerged: (targetPlayerId) => {
      editConfig.value?.discardChanges();
      router.replace(`/settings/editplayer/${targetPlayerId}`);
    },
    multiChannelLayouts: multiChannelLayouts.value,
    // the server numbers the speakers anew, so the form starts over from what is stored
    onSpeakersChanged: reloadConfig,
  });
  // resetting acts on the form rather than on the player, so it is not part of
  // the menu the other player surfaces share
  menuItems.push({
    label: "settings.reset_to_defaults",
    action: resetToDefaults,
    icon: markRaw(RotateCcw),
    disabled: !config.value.enabled,
  });
  // the documentation of the header card's hidden footer; its setup and troubleshoot
  // actions are in the shared menu already
  if (footerHidden.value) {
    menuItems.unshift({
      label: "settings.documentation",
      action: () => openLinkInNewTab(PLAYER_DOCS_URL),
      icon: markRaw(BookOpen),
    });
  }
  // a click from the keyboard carries no coordinates, so fall back to the
  // button itself and the menu opens against it rather than in the corner
  const trigger =
    evt.clientX || evt.clientY
      ? undefined
      : (evt.currentTarget as HTMLElement | null)?.getBoundingClientRect();
  eventbus.emit("contextmenu", {
    items: menuItems,
    posX: trigger ? trigger.left : evt.clientX,
    posY: trigger ? trigger.bottom : evt.clientY,
  });
};

const renamePlayer = function () {
  if (!config.value) return;
  eventbus.emit("playerRenameDialog", {
    playerId: config.value.player_id,
    name: config.value.name,
    defaultName: config.value.default_name,
  });
};

const startPlayerSetup = function () {
  if (!config.value?.enabled || !playerSetupLabel.value) return;
  eventbus.emit("setupFlowDialog", {
    kind: "player",
    playerId: config.value.player_id,
  });
};

const startTroubleshooter = function () {
  if (!config.value || !canTroubleshoot.value) return;
  eventbus.emit("setupFlowDialog", {
    kind: "troubleshoot",
    playerId: config.value.player_id,
  });
};

const onSubmit = async function (values: Record<string, ConfigValueType>) {
  values["enabled"] = config.value!.enabled;
  if (await save(values)) goBack(router, { name: "playersettings" });
};
</script>
