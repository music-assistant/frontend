<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-[560px]"
      data-testid="catalog-detail"
    >
      <DialogHeader class="gap-4 p-6 pr-12 text-left">
        <div class="flex items-center gap-4">
          <CatalogIcon
            :domain="entry.manifest.domain"
            :icon="entry.community?.icon"
            :size="64"
          />
          <div class="min-w-0">
            <DialogTitle class="text-xl leading-tight">
              {{ entry.manifest.name }}
            </DialogTitle>
            <p class="m-0 mt-1 text-sm text-muted-foreground">
              {{ subtitle }}
            </p>
          </div>
        </div>
        <div
          v-if="community || isSetUp || showStageBadge"
          class="flex flex-wrap items-center gap-1.5"
        >
          <Badge v-if="community" variant="community">
            {{ $t("settings.provider_community") }}
          </Badge>
          <ProviderStageTag :stage="entry.manifest.stage" />
          <Badge
            v-if="isSetUp"
            variant="outline"
            class="gap-1"
            data-testid="catalog-detail-added"
          >
            <Check class="size-3" aria-hidden="true" />
            {{ $t("settings.catalog.added") }}
          </Badge>
        </div>
        <DialogDescription class="leading-relaxed">
          {{ entry.manifest.description }}
        </DialogDescription>
      </DialogHeader>

      <div
        class="space-y-1 px-6 pb-6 text-xs text-muted-foreground [&_a]:text-primary [&_a]:hover:underline"
      >
        <i18n-t
          v-if="maintainers.length"
          keypath="settings.catalog.created_by"
          tag="p"
          scope="global"
          class="m-0"
          data-testid="catalog-detail-maintainers"
        >
          <template #maintainers>
            <template v-for="(handle, index) in maintainers" :key="handle">
              <span v-if="index > 0">, </span>
              <a
                :href="getMaintainerProfileUrl(handle)"
                target="_blank"
                rel="noopener noreferrer"
                >{{ handle }}</a
              >
            </template>
          </template>
        </i18n-t>
        <p v-else class="m-0" data-testid="catalog-detail-maintainers">
          {{ $t("settings.catalog.created_by_team") }}
        </p>
        <!-- what a community manifest says is shown as text, never as markup;
             only its https links become links -->
        <p
          v-if="credits && community"
          class="m-0"
          data-testid="catalog-detail-credits"
        >
          <strong>{{ $t("settings.provider_credits") }}: </strong>
          <template v-for="(segment, index) in communityCredits" :key="index">
            <a
              v-if="segment.url"
              :href="segment.url"
              target="_blank"
              rel="noopener noreferrer"
              >{{ segment.text }}</a
            >
            <template v-else>{{ segment.text }}</template>
          </template>
        </p>
        <!-- eslint-disable vue/no-v-html -- providerMarkdownToHtml sanitizes with DOMPurify -->
        <div
          v-else-if="credits"
          data-testid="catalog-detail-credits"
          v-html="creditsHtml"
        ></div>
        <!-- eslint-enable vue/no-v-html -->
        <p
          v-if="versionText"
          :class="VERSION_LINE_CLASS"
          data-testid="catalog-detail-version"
        >
          <a
            v-if="versionUrl"
            :href="versionUrl"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="catalog-detail-release"
            >{{ versionText }}</a
          >
          <template v-else>{{ versionText }}</template>
          <CommunityPrereleaseTag
            :provider="entry.community!"
            :version="shownVersion"
          />
        </p>
        <template v-if="updateText">
          <p :class="VERSION_LINE_CLASS" data-testid="catalog-detail-update">
            {{ updateText }}
            <CommunityPrereleaseTag
              :provider="entry.community!"
              :version="entry.community!.latest_version"
            />
          </p>
          <CommunityReleaseNotes
            v-if="!stepBack"
            :name="entry.manifest.name"
            :version="entry.community!.latest_version"
            :notes="entry.community!.release_notes"
            :url="releaseUrl"
            inline
          />
        </template>
        <!-- a link takes its separator along when the line wraps; the padding
             makes it easier to tap -->
        <p
          class="m-0 flex flex-wrap gap-x-1.5"
          data-testid="catalog-detail-links"
        >
          <span
            v-for="(link, index) in links"
            :key="link.testId"
            class="inline-flex items-baseline gap-x-1.5"
          >
            <a
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
              class="py-1"
              :data-testid="link.testId"
              >{{ link.label }}</a
            >
            <span v-if="index < links.length - 1" aria-hidden="true">·</span>
          </span>
        </p>
      </div>

      <div
        v-if="entry.community && canChoosePrereleases(entry.community)"
        class="px-6 pb-6"
      >
        <CommunityPrereleaseSwitch
          :provider="entry.community"
          :saving="savingPrereleases"
          @change="emit('set-prereleases', $event)"
        />
      </div>

      <div
        class="flex flex-wrap items-center gap-3 border-t bg-muted/20 px-6 py-4"
      >
        <Button
          v-if="entry.canAdd"
          :loading="installing"
          data-testid="catalog-detail-add"
          @click="emit('add')"
        >
          <template v-if="installing">
            {{ $t("settings.catalog.community.installing") }}
          </template>
          <template v-else>
            <Plus class="size-4" />
            {{ $t("settings.catalog.add") }}
          </template>
        </Button>
        <Button
          v-if="updateText"
          variant="outline"
          :loading="updating"
          :disabled="savingPrereleases"
          data-testid="catalog-detail-update-button"
          @click="emit('update')"
        >
          <template v-if="updating">
            {{
              $t(
                stepBack
                  ? "settings.catalog.community.going_back"
                  : "settings.catalog.community.updating",
              )
            }}
          </template>
          <template v-else-if="stepBack">
            <Undo2 class="size-4" />
            {{
              $t("settings.catalog.community.go_back", {
                version: entry.community!.latest_version,
              })
            }}
          </template>
          <template v-else>
            <Download class="size-4" />
            {{ $t("settings.catalog.community.update") }}
          </template>
        </Button>
        <Button
          v-if="isSetUp"
          as-child
          :variant="entry.canAdd ? 'outline' : 'default'"
          data-testid="catalog-detail-manage"
        >
          <RouterLink :to="manageRoute">
            <Settings2 class="size-4" />
            {{ $t("settings.catalog.manage") }}
          </RouterLink>
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import CatalogIcon from "@/components/settings/catalog/CatalogIcon.vue";
import CommunityPrereleaseSwitch from "@/components/settings/catalog/CommunityPrereleaseSwitch.vue";
import CommunityPrereleaseTag from "@/components/settings/catalog/CommunityPrereleaseTag.vue";
import CommunityReleaseNotes from "@/components/settings/catalog/CommunityReleaseNotes.vue";
import ProviderStageTag from "@/components/settings/providers/ProviderStageTag.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCatalogEntryDetails } from "@/composables/settings/catalog/useCatalogEntryDetails";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import {
  canChoosePrereleases,
  formatCatalogDate,
  getCommunityLinkUrl,
  hasCommunityUpdate,
  isCommunityInstalled,
  isCommunityStepBack,
  splitCommunityCredits,
} from "@/helpers/community_catalog";
import {
  type CatalogEntry,
  FEATURE_REQUESTS_URL,
  getMaintainerProfileUrl,
} from "@/helpers/provider_catalog";
import {
  getProviderDocumentationUrl,
  getProviderHelpUrl,
  shouldShowStageBadge,
} from "@/helpers/provider_config";
import { providerMarkdownToHtml } from "@/helpers/utils";
import { $t } from "@/plugins/i18n";
import { Check, Download, Plus, Settings2, Undo2 } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink } from "vue-router";

interface Props {
  open: boolean;
  entry: CatalogEntry;
  // whether it is being installed from the community catalog
  installing?: boolean;
  // whether it is being updated from the community catalog
  updating?: boolean;
  // whether its choice for pre-releases is being saved
  savingPrereleases?: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: "update:open", value: boolean): void;
  (e: "add"): void;
  (e: "update"): void;
  (e: "set-prereleases", value: boolean): void;
}>();

// a version with its tag beside it
const VERSION_LINE_CLASS = "m-0 flex flex-wrap items-center gap-x-1.5 gap-y-1";

const {
  typeLabel,
  community,
  dependencyHint,
  maintainers,
  isSetUp,
  manageRoute,
  repositoryUrl,
} = useCatalogEntryDetails(() => props.entry);

const locale = useCanonicalLocale();

// its type, and the provider it needs
const subtitle = computed(() =>
  [typeLabel.value, dependencyHint.value].filter(Boolean).join(" · "),
);

const showStageBadge = computed(() =>
  shouldShowStageBadge(props.entry.manifest.stage),
);

const documentationUrl = computed(() =>
  getProviderDocumentationUrl(props.entry.manifest, community.value),
);

interface DialogLink {
  url: string;
  label: string;
  // also the key of the link
  testId: string;
}

const links = computed<DialogLink[]>(() => {
  const result: DialogLink[] = [];
  if (documentationUrl.value) {
    result.push({
      url: documentationUrl.value,
      label: $t("settings.documentation"),
      testId: "catalog-detail-documentation",
    });
  }
  result.push({
    url: getProviderHelpUrl(props.entry.manifest, repositoryUrl.value),
    label: $t("settings.provider_get_help"),
    testId: "catalog-detail-help",
  });
  if (repositoryUrl.value) {
    result.push({
      url: repositoryUrl.value,
      label: $t("settings.catalog.community.source_code"),
      testId: "catalog-detail-repository",
    });
  }
  // a change to one from the community is for its maintainer
  if (!props.entry.community) {
    result.push({
      url: FEATURE_REQUESTS_URL,
      label: $t("settings.catalog.request_change"),
      testId: "catalog-detail-request",
    });
  }
  return result;
});

// the version installed, else the one the community catalog offers
const shownVersion = computed(() => {
  const provider = props.entry.community;
  if (!provider) return null;
  return isCommunityInstalled(provider)
    ? provider.installed_version
    : provider.latest_version;
});

// the version shown, and when it was released for one that is not installed
const versionText = computed(() => {
  const provider = props.entry.community;
  const version = shownVersion.value;
  if (!provider || !version) return "";
  if (isCommunityInstalled(provider)) {
    return $t("settings.catalog.community.version", { version });
  }
  const date = provider.released
    ? formatCatalogDate(provider.released, locale.value)
    : "";
  return date
    ? $t("settings.catalog.community.version_released", { version, date })
    : $t("settings.catalog.community.version", { version });
});

// the release page of the latest version
const releaseUrl = computed(() =>
  getCommunityLinkUrl(props.entry.community?.release_url),
);

// the release page of the version shown, only when that is the latest
const versionUrl = computed(() =>
  shownVersion.value === props.entry.community?.latest_version
    ? releaseUrl.value
    : undefined,
);

// whether the version on offer is lower than the one installed
const stepBack = computed(
  () => !!props.entry.community && isCommunityStepBack(props.entry.community),
);

// the version on offer for one installed with an update, and when it was released
const updateText = computed(() => {
  const provider = props.entry.community;
  if (!provider || !hasCommunityUpdate(provider)) return "";
  const version = provider.latest_version;
  const date = provider.released
    ? formatCatalogDate(provider.released, locale.value)
    : "";
  if (stepBack.value) {
    return date
      ? $t("settings.catalog.community.go_back_released", { version, date })
      : $t("settings.catalog.community.go_back_available", { version });
  }
  return date
    ? $t("settings.catalog.community.update_released", { version, date })
    : $t("settings.catalog.community.update_available", { version });
});

const credits = computed(() => props.entry.manifest.credits.join(" / "));

const communityCredits = computed(() => splitCommunityCredits(credits.value));

const creditsHtml = computed(() =>
  providerMarkdownToHtml(
    `**${$t("settings.provider_credits")}**: ${credits.value}`,
  ),
);
</script>
