<template>
  <!-- the section only removes exclusions, so it has no purpose without any -->
  <section
    v-if="canManageLibrary && exclusions.length"
    style="margin-bottom: 10px"
  >
    <Toolbar
      :title="exclusionTitle"
      :menu-items="toolbarMenuItems"
      @title-clicked="toggleSection"
    />
    <Separator class="genre-management-separator" />
    <div v-if="sectionExpanded" :class="bodyPadding">
      <ItemGroup>
        <Item
          v-for="genre in exclusions"
          :key="genre.item_id"
          v-hold="(evt: Event) => onHold(evt, genre)"
          class="min-h-10 flex-nowrap gap-0 rounded border-0 p-[7px] pe-0"
          @touchstart.passive="onTouchStart"
          @click.capture="swallowClickAfterHold"
          @contextmenu.stop.prevent="onMenu($event, genre)"
        >
          <div
            style="
              width: 30px;
              margin-left: 10px;
              margin-right: 10px;
              display: flex;
              align-items: center;
            "
          >
            <GenreIcon class="size-[30px]" />
          </div>
          <ItemContent class="ms-8 min-w-0 gap-0 ps-1 pe-2.5">
            <ItemTitle class="block w-full truncate">
              {{ genre.name }}
            </ItemTitle>
          </ItemContent>
          <ItemActions class="gap-0">
            <Button
              variant="ghost-icon"
              class="size-12 rounded-full opacity-60 hover:opacity-100"
              :aria-label="`${$t('more_options')}: ${genre.name}`"
              @click.stop="onMenu($event, genre)"
            >
              <EllipsisVertical class="size-6" />
            </Button>
          </ItemActions>
        </Item>
      </ItemGroup>
    </div>
  </section>
</template>

<script setup lang="ts">
import GenreIcon from "@/components/icons/GenreIcon.vue";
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
import { useSectionBodyPadding } from "@/composables/useDetailAdminCard";
import {
  getEventPosition,
  useHoldToOpenMenu,
} from "@/composables/useHoldToOpenMenu";
import { api } from "@/plugins/api";
import { Genre, MediaType, Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { eventbus } from "@/plugins/eventbus";
import { ChevronDown, ChevronUp, EllipsisVertical, Trash2 } from "@lucide/vue";
import { computed, markRaw, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

interface Props {
  mediaType: MediaType;
  mediaId: string;
}

const props = defineProps<Props>();

const { t } = useI18n();

const canManageLibrary = computed(() =>
  authManager.hasScope(Scope.LIBRARY_MANAGE),
);
const sectionExpanded = ref(false);
const bodyPadding = useSectionBodyPadding();
const operationInProgress = ref(false);
const exclusions = ref<Genre[]>([]);

const exclusionTitle = computed(
  () => `${t("genre_exclusions")} (${exclusions.value.length})`,
);

const toolbarMenuItems = computed<ToolBarMenuItem[]>(() => [
  {
    label: "tooltip.collapse_expand",
    icon: sectionExpanded.value ? ChevronUp : ChevronDown,
    action: toggleSection,
    overflowAllowed: false,
  },
]);

const loadExclusions = async () => {
  try {
    exclusions.value = await api.getGenreExclusionsForItem(
      props.mediaType,
      props.mediaId,
    );
  } catch {
    exclusions.value = [];
  }
};

const removeExclusion = async (genre: Genre) => {
  operationInProgress.value = true;
  try {
    await api.removeGenreExclusion(
      genre.item_id,
      props.mediaType,
      props.mediaId,
    );
    exclusions.value = exclusions.value.filter(
      (g) => g.item_id !== genre.item_id,
    );
  } finally {
    operationInProgress.value = false;
  }
};

const onMenu = (evt: Event, genre: Genre) => {
  const { x, y } = getEventPosition(evt);
  eventbus.emit("contextmenu", {
    items: [
      {
        label: "remove_genre_exclusion",
        icon: markRaw(Trash2),
        action: () => removeExclusion(genre),
        disabled: operationInProgress.value,
      },
    ],
    posX: x,
    posY: y,
  });
};

const { onHold, onTouchStart, swallowClickAfterHold } =
  useHoldToOpenMenu<[Genre]>(onMenu);

const toggleSection = () => {
  sectionExpanded.value = !sectionExpanded.value;
};

onMounted(() => {
  loadExclusions();
  eventbus.on("genreExcluded", loadExclusions);
});

onBeforeUnmount(() => {
  eventbus.off("genreExcluded", loadExclusions);
});

watch(
  () => props.mediaId,
  () => loadExclusions(),
);
</script>
