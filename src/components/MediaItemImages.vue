<template>
  <section style="margin-bottom: 10px">
    <Toolbar
      :title="$t('images')"
      :menu-items="toolbarMenuItems"
      @title-clicked="toggleExpand"
    />
    <Separator class="media-images-separator" />
    <div v-if="expanded" :class="bodyPadding">
      <div
        v-for="group in imageGroups"
        :key="group.type"
        class="mb-3 grid grid-cols-[repeat(auto-fill,176px)] gap-3"
      >
        <button
          v-for="({ image, previewUrl }, idx) in group.images"
          :key="image.path"
          v-hold="(event: Event) => onHold(event, image)"
          type="button"
          class="relative w-44 cursor-pointer rounded-xl p-2 text-left hover:bg-[rgba(var(--v-theme-on-surface),0.08)] focus-visible:outline-2 focus-visible:outline-offset-2"
          @touchstart.passive="onTouchStart"
          @click.capture="swallowClickAfterHold"
          @click="onClick(image)"
          @contextmenu.prevent="onMenu($event, image)"
        >
          <div
            class="relative aspect-square overflow-hidden rounded-lg bg-[#e0e0e0]"
          >
            <Spinner
              v-if="!loadedImages.has(previewUrl)"
              class="absolute inset-0 m-auto size-8 text-white"
            />
            <img
              :src="previewUrl"
              :alt="$t('tooltip.artwork')"
              class="relative size-full object-cover"
              loading="lazy"
              @load="loadedImages.add(previewUrl)"
              @error="loadedImages.add(previewUrl)"
            />
          </div>
          <div class="relative h-[50px] p-[5px] text-sm leading-5">
            <div class="truncate font-medium tracking-[0.13125px]">
              {{ $t("image_type") + ": " + image.type }}
            </div>
            <div
              class="mr-[25px] overflow-hidden whitespace-nowrap tracking-[0.25px] opacity-70"
            >
              {{ $t("image_source") + ": " + getProviderName(image.provider) }}
            </div>
            <span
              v-if="idx == 0"
              class="absolute right-0 bottom-[5px] flex size-8 items-center justify-center text-[#ff9800]"
              role="img"
              :aria-label="$t('tooltip.primary_image')"
              :title="$t('tooltip.primary_image')"
            >
              <span
                class="flex size-6 items-center justify-center rounded-sm bg-current"
              >
                <Star
                  class="size-4 text-white dark:text-black"
                  fill="currentColor"
                />
              </span>
            </span>
          </div>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ChevronDown, ChevronUp, Star } from "@lucide/vue";
import { getMediaItemImageUrl } from "@/helpers/utils";
import Toolbar from "@/components/Toolbar.vue";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { useSectionBodyPadding } from "@/composables/useDetailAdminCard";
import {
  getEventPosition,
  useHoldToOpenMenu,
} from "@/composables/useHoldToOpenMenu";
import { api } from "@/plugins/api";
import { ImageType, type MediaItemImage } from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { computed, ref } from "vue";

export interface Props {
  modelValue: MediaItemImage[];
}
const compProps = defineProps<Props>();

const expanded = ref(false);
const loadedImages = ref(new Set<string>());
const bodyPadding = useSectionBodyPadding();
const imageGroups = computed(() =>
  Object.values(ImageType)
    .map((type) => ({
      type,
      images: compProps.modelValue
        .filter((image) => image.type === type)
        .map((image) => ({
          image,
          previewUrl: getMediaItemImageUrl(image, 256),
        })),
    }))
    .filter((group) => group.images.length),
);

const emit = defineEmits(["update:modelValue"]);

const openLinkInNewTab = function (url: string) {
  window.open(url, "_blank");
};

const onMenu = function (evt: Event, image: MediaItemImage) {
  const { x, y } = getEventPosition(evt);

  // open the contextmenu by emitting the event
  eventbus.emit("contextmenu", {
    items: [
      {
        label: "image_make_primary",
        icon: Star,
        action: () => {
          makeImagePrimary(image);
        },
      },
    ],
    posX: x,
    posY: y,
  });
};
const { onHold, onTouchStart, swallowClickAfterHold } =
  useHoldToOpenMenu(onMenu);

const getProviderName = function (provider: string) {
  if (api.getProvider(provider)) return api.getProvider(provider)!.name;
  return provider;
};

const onClick = function (image: MediaItemImage) {
  openLinkInNewTab(getMediaItemImageUrl(image));
};

const toggleExpand = function () {
  expanded.value = !expanded.value;
};

const makeImagePrimary = function (image: MediaItemImage) {
  const images = [image];
  images.push(...compProps.modelValue.filter((x) => x != image));
  emit("update:modelValue", images);
};

const toolbarMenuItems = computed(() => {
  return [
    // toggle expand
    {
      label: "tooltip.collapse_expand",
      icon: expanded.value ? ChevronUp : ChevronDown,
      action: toggleExpand,
      overflowAllowed: false,
    },
  ];
});
</script>
