<template>
  <section>
    <Toolbar
      :title="mappedAliasesTitle"
      :menu-items="aliasToolbarMenuItems"
      @title-clicked="toggleAliasSection"
    />
    <Separator class="genre-management-separator" />
    <ItemGroup v-if="aliasSectionExpanded" :class="bodyPadding">
      <Item
        v-for="alias in aliases"
        :key="alias"
        class="min-h-10 flex-nowrap gap-0 rounded border-0 p-[7px] pe-0"
        :class="
          canPromoteAlias(alias) && !operationInProgress
            ? 'cursor-pointer hover:bg-foreground/[0.04]'
            : ''
        "
        @click="handleAliasClick(alias)"
      >
        <Route :size="20" class="shrink-0" />
        <ItemContent class="ms-8 min-w-0 gap-0 ps-1 pe-2.5">
          <ItemTitle class="block w-full truncate">{{
            formatAliasName(alias)
          }}</ItemTitle>
        </ItemContent>
        <ItemActions class="gap-0">
          <Button
            v-if="canPromoteAlias(alias)"
            variant="ghost"
            size="icon-sm"
            :title="$t('promote_alias')"
            :aria-label="$t('promote_alias')"
            :disabled="operationInProgress"
            @click.stop="confirmPromoteAlias(alias)"
          >
            <ArrowUpFromLine class="size-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            :title="$t('remove_alias')"
            :aria-label="$t('remove_alias')"
            :disabled="operationInProgress"
            @click.stop="confirmRemoveAlias(alias)"
          >
            <Trash2 class="size-5" />
          </Button>
        </ItemActions>
      </Item>
    </ItemGroup>
  </section>

  <LinkAliasDialog
    v-model="showLinkDialog"
    :genre-item-id="genre.item_id"
    :current-aliases="genre.genre_aliases || []"
    @linked="emit('reload')"
  />

  <CreateAliasDialog
    v-model="showCreateDialog"
    :genre-item-id="genre.item_id"
    @created="emit('reload')"
  />

  <RemoveAliasDialog
    v-model="showRemoveDialog"
    :alias="aliasToRemove"
    :genre-item-id="genre.item_id"
    :genre-name="genre.name"
    @removed="emit('reload')"
  />

  <PromoteAliasDialog
    v-model="showPromoteDialog"
    :alias="aliasToPromote"
    :genre-item-id="genre.item_id"
  />
</template>

<script setup lang="ts">
import CreateAliasDialog from "@/components/genre/CreateAliasDialog.vue";
import LinkAliasDialog from "@/components/genre/LinkAliasDialog.vue";
import PromoteAliasDialog from "@/components/genre/PromoteAliasDialog.vue";
import RemoveAliasDialog from "@/components/genre/RemoveAliasDialog.vue";
import Toolbar, { ToolBarMenuItem } from "@/components/Toolbar.vue";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { useGenreTagsAsIs } from "@/composables/useGenreTagsAsIs";
import { useSectionBodyPadding } from "@/composables/useDetailAdminCard";
import { mappedAliases } from "@/helpers/genre";
import { formatAliasName } from "@/helpers/utils";
import { Genre } from "@/plugins/api/interfaces";
import {
  ArrowUpFromLine,
  ChevronDown,
  ChevronUp,
  Link,
  Plus,
  Route,
  Trash2,
} from "@lucide/vue";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

interface Props {
  genre: Genre;
  existingGenreNames: Set<string>;
}

const props = defineProps<Props>();
const emit = defineEmits<{ reload: [] }>();

const { t } = useI18n();
const bodyPadding = useSectionBodyPadding();

const aliasSectionExpanded = ref(false);
const operationInProgress = ref(false);
const showLinkDialog = ref(false);
const showCreateDialog = ref(false);
const showRemoveDialog = ref(false);
const showPromoteDialog = ref(false);
const aliasToRemove = ref<string | null>(null);
const aliasToPromote = ref<string | null>(null);

const genreTagsAsIs = useGenreTagsAsIs();

const canPromoteAlias = (alias: string): boolean => {
  return (
    genreTagsAsIs.value === false &&
    !props.existingGenreNames.has(alias.toLowerCase())
  );
};

const aliases = computed(() =>
  mappedAliases(props.genre).sort((a, b) => a.localeCompare(b)),
);

const mappedAliasesTitle = computed(
  () => `${t("mapped_aliases")} (${aliases.value.length})`,
);

const aliasToolbarMenuItems = computed<ToolBarMenuItem[]>(() => [
  ...(genreTagsAsIs.value !== false
    ? []
    : [
        {
          label: "link_alias",
          icon: Link,
          action: () => {
            showLinkDialog.value = true;
          },
        },
        {
          label: "add_alias",
          icon: Plus,
          action: () => {
            showCreateDialog.value = true;
          },
        },
      ]),
  {
    label: "tooltip.collapse_expand",
    icon: aliasSectionExpanded.value ? ChevronUp : ChevronDown,
    action: toggleAliasSection,
    overflowAllowed: false,
  },
]);

const confirmRemoveAlias = (alias: string) => {
  aliasToRemove.value = alias;
  showRemoveDialog.value = true;
};

const confirmPromoteAlias = (alias: string) => {
  aliasToPromote.value = alias;
  showPromoteDialog.value = true;
};

const handleAliasClick = (alias: string) => {
  if (!operationInProgress.value && canPromoteAlias(alias)) {
    confirmPromoteAlias(alias);
  }
};

const toggleAliasSection = () => {
  aliasSectionExpanded.value = !aliasSectionExpanded.value;
};
</script>
