<template>
  <Card class="gap-0 py-0">
    <!-- not pr-14: Vuetify has a class of that name, which ignores the breakpoint -->
    <CardHeader
      class="relative flex items-center gap-3 p-4 pr-[3.5rem] sm:items-start sm:gap-4 sm:p-6 sm:pr-16"
    >
      <ProviderIcon
        :domain="config.domain"
        :size="48"
        class="shrink-0 max-sm:[--provider-icon-size:40px]"
      />
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-lg leading-tight font-semibold sm:text-xl">
            {{ name }}
          </h2>
          <Button
            variant="ghost"
            size="icon-sm"
            :aria-label="$t('settings.set_custom_name')"
            :title="$t('settings.set_custom_name')"
            @click="emit('rename')"
          >
            <Pencil class="size-4" />
            <span class="sr-only">{{ $t("settings.set_custom_name") }}</span>
          </Button>
          <Badge
            data-testid="provider-status"
            variant="outline"
            :class="providerStatusClass"
          >
            <span
              class="size-1.5 rounded-full bg-current"
              aria-hidden="true"
            ></span>
            {{ providerStatusLabel }}
          </Badge>
          <ProviderMaintainerMarker
            v-if="isCommunityProvider(manifest)"
            variant="icon"
          />
        </div>
        <CardDescription
          class="mt-0.5 max-w-3xl leading-snug max-sm:line-clamp-2 sm:mt-2 sm:leading-relaxed"
        >
          {{ manifest.description }}
        </CardDescription>
        <!-- eslint-disable vue/no-v-html -- providerMarkdownToHtml sanitizes with DOMPurify -->
        <div
          v-if="showCodeowners"
          data-testid="provider-codeowners"
          class="mt-3 text-xs text-muted-foreground max-sm:hidden [&_a]:text-primary [&_a]:hover:underline"
          v-html="
            providerMarkdownToHtml(getAuthorsMarkdown(providerMaintainers))
          "
        ></div>
        <div
          v-if="manifest.credits.length"
          class="text-xs text-muted-foreground max-sm:hidden [&_a]:text-primary [&_a]:hover:underline"
          :class="showCodeowners ? 'mt-1' : 'mt-3'"
          v-html="providerMarkdownToHtml(getCreditsMarkdown(manifest.credits))"
        ></div>
        <!-- eslint-enable vue/no-v-html -->
      </div>
      <Button
        data-testid="provider-menu"
        variant="ghost"
        size="icon-sm"
        class="absolute top-4 right-4"
        aria-haspopup="menu"
        :aria-label="$t('more_options')"
        @click="openProviderMenu"
      >
        <MoreVertical class="size-4" />
      </Button>
    </CardHeader>
    <!-- a phone has no room for these actions, the page menu offers them there -->
    <CardContent
      class="flex flex-wrap items-center gap-3 border-t bg-muted/20 px-6 py-4 max-sm:hidden"
    >
      <Button
        v-if="canReconfigure"
        data-testid="provider-reconfigure"
        @click="emit('reconfigure')"
      >
        <Wrench class="size-4" />
        {{ $t("settings.reconfigure") }}
      </Button>
      <Button
        v-if="canCalibrateSendspinSync"
        data-testid="provider-sendspin-sync-calibrate"
        variant="outline"
        @click="openSendspinSyncCalibration"
      >
        <AudioLines class="size-4" />
        {{ $t("providers.sendspin.calibration.open") }}
      </Button>
      <Button
        v-if="documentationUrl"
        as="a"
        data-testid="provider-documentation"
        variant="outline"
        :href="documentationUrl"
        target="_blank"
        rel="noopener noreferrer"
      >
        <BookOpen class="size-4" />
        {{ $t("settings.documentation") }}
      </Button>
      <Button
        v-if="knownIssuesUrl"
        as="a"
        data-testid="provider-known-issues"
        variant="outline"
        :href="knownIssuesUrl"
        target="_blank"
        rel="noopener noreferrer"
      >
        <CircleAlert class="size-4" />
        {{ $t("settings.known_issues") }}
      </Button>
      <Button
        as="a"
        data-testid="provider-get-help"
        variant="outline"
        :href="helpUrl"
        target="_blank"
        rel="noopener noreferrer"
      >
        <LifeBuoy class="size-4" />
        {{ $t("settings.provider_get_help") }}
      </Button>
    </CardContent>
  </Card>
</template>

<script setup lang="ts">
import ProviderIcon from "@/components/ProviderIcon.vue";
import ProviderMaintainerMarker from "@/components/settings/providers/ProviderMaintainerMarker.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { getEventPosition } from "@/composables/useHoldToOpenMenu";
import { SENDSPIN_DOMAIN } from "@/constants";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import {
  getProviderHelpUrl,
  getProviderMaintainers,
  getProviderStatusTranslationKey,
  getProviderSupportIssuesUrl,
  isCommunityProvider,
} from "@/helpers/provider_config";
import { canReconfigureSource } from "@/helpers/provider_permissions";
import { getProviderSettingsMenuItems } from "@/helpers/provider_settings_actions";
import {
  getExternalLinkUrl,
  openLinkInNewTab,
  providerMarkdownToHtml,
} from "@/helpers/utils";
import {
  type ProviderConfig,
  type ProviderManifest,
  ProviderStatus,
  Scope,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import {
  AudioLines,
  BookOpen,
  CircleAlert,
  LifeBuoy,
  MoreVertical,
  Pencil,
  RotateCcw,
  Wrench,
} from "@lucide/vue";
import { useMediaQuery } from "@vueuse/core";
import { computed, markRaw } from "vue";
import { useRouter } from "vue-router";

// Tailwind's max-sm, below which the header card hides its footer
const FOOTER_HIDDEN_QUERY = "(width < 40rem)";

/**
 * Header card of the settings page of a provider: it names the provider and carries the
 * actions that act on the provider as a whole.
 */
const props = defineProps<{
  config: ProviderConfig;
  manifest: ProviderManifest;
  /** What the page calls the provider. */
  name: string;
}>();

const emit = defineEmits<{
  rename: [];
  reconfigure: [];
  toggleEnabled: [];
  reload: [];
  remove: [];
  resetToDefaults: [];
}>();

const router = useRouter();
const footerHidden = useMediaQuery(FOOTER_HIDDEN_QUERY);

const canReconfigure = computed(() => canReconfigureSource(props.config));

const providerStatusLabel = computed(() =>
  $t(
    getProviderStatusTranslationKey(props.config.status, props.manifest.stage),
  ),
);

const providerStatusClass = computed(() =>
  getProviderStatusBadgeClass(props.config.status),
);

// a community provider's issues are with its maintainer, where Get help links to
const knownIssuesUrl = computed(() =>
  isCommunityProvider(props.manifest)
    ? undefined
    : getProviderSupportIssuesUrl(props.config.domain),
);

const helpUrl = computed(() => getProviderHelpUrl(props.manifest));

const providerMaintainers = computed(() =>
  getProviderMaintainers(props.manifest),
);

// a provider owned only by the project names no maintainers
const showCodeowners = computed(() => providerMaintainers.value.length > 0);

const documentationUrl = computed(() => {
  return getExternalLinkUrl(props.manifest.documentation);
});

// mirrors the sendspin-sync route guard, so the link is only offered when
// following it reaches the calibration page
const canCalibrateSendspinSync = computed(
  () =>
    props.config.domain === SENDSPIN_DOMAIN &&
    authManager.hasScope(Scope.CONFIG_PLAYERS_WRITE),
);

const openSendspinSyncCalibration = function () {
  router.push({ name: "sendspin-sync" });
};

const openProviderMenu = function (evt: MouseEvent) {
  const menuItems = getProviderSettingsMenuItems(props.config, {
    onToggleEnabled: () => emit("toggleEnabled"),
    onReload: () => emit("reload"),
    onRemove: () => emit("remove"),
  });
  // resetting acts on the form rather than on the provider, so it is not part
  // of the menu the sources list shares
  menuItems.push({
    label: "settings.reset_to_defaults",
    action: () => emit("resetToDefaults"),
    icon: markRaw(RotateCcw),
    disabled: !props.config.enabled,
  });
  if (footerHidden.value) menuItems.unshift(...getFooterMenuItems());
  // a click from the keyboard carries no coordinates, so fall back to the
  // button itself and the menu opens against it rather than in the corner
  const { x, y } = getEventPosition(evt);
  const trigger =
    x || y
      ? undefined
      : (evt.currentTarget as HTMLElement | null)?.getBoundingClientRect();
  eventbus.emit("contextmenu", {
    items: menuItems,
    posX: trigger ? trigger.left : x,
    posY: trigger ? trigger.bottom : y,
  });
};

const getAuthorsMarkdown = function (authors: string[]) {
  const allAuthors: string[] = [];
  for (const author of authors) {
    if (author.includes("@")) {
      const authorName = author.replace("@", "");
      allAuthors.push(
        `[${authorName}](https://github.com/${author.replace("@", "")})`,
      );
    } else {
      allAuthors.push(author);
    }
  }
  return `**${$t("settings.provider_codeowners")}**: ` + allAuthors.join(" / ");
};

const getCreditsMarkdown = function (credits: string[]) {
  return `**${$t("settings.provider_credits")}**: ` + credits.join(" / ");
};

// the actions of the header card's footer, for the page menu while it is hidden
function getFooterMenuItems(): ContextMenuItem[] {
  return [
    {
      label: "settings.reconfigure",
      action: () => emit("reconfigure"),
      icon: markRaw(Wrench),
      hide: !canReconfigure.value,
    },
    {
      label: "providers.sendspin.calibration.open",
      action: openSendspinSyncCalibration,
      icon: markRaw(AudioLines),
      hide: !canCalibrateSendspinSync.value,
    },
    {
      label: "settings.documentation",
      action: () => openLinkInNewTab(documentationUrl.value ?? ""),
      icon: markRaw(BookOpen),
      hide: !documentationUrl.value,
    },
    {
      label: "settings.known_issues",
      action: () => openLinkInNewTab(knownIssuesUrl.value ?? ""),
      icon: markRaw(CircleAlert),
      hide: !knownIssuesUrl.value,
    },
    {
      label: "settings.provider_get_help",
      action: () => openLinkInNewTab(helpUrl.value),
      icon: markRaw(LifeBuoy),
    },
  ];
}

function getProviderStatusBadgeClass(status?: ProviderStatus | null) {
  switch (status) {
    case ProviderStatus.LOADED:
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    case ProviderStatus.LOADING:
      return "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400";
    case ProviderStatus.AUTH_REQUIRED:
    case ProviderStatus.INCOMPATIBLE:
      return "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-400";
    case ProviderStatus.ERROR:
      return "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400";
    default:
      return "border-muted-foreground/30 bg-muted text-muted-foreground";
  }
}
</script>
