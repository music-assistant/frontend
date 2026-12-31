<template>
  <Dialog v-if="wrap" v-model:open="open">
    <!-- full screen on a phone, like the onboarding. Arbitrary radius and border
         replace the base ones, which Vuetify's rounded-lg and border would keep there -->
    <DialogContent
      class="block h-[min(84dvh,45rem)] overflow-hidden bg-black p-0 text-white select-none motion-reduce:data-[state=closed]:animate-none motion-reduce:data-[state=open]:animate-none max-sm:inset-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 rounded-[var(--radius-lg)] border-[1px] border-current max-sm:rounded-none max-sm:border-0 sm:max-w-[560px] [&>[data-slot=dialog-close]]:text-white [&>[data-slot=dialog-close]]:z-10 [&>[data-slot=dialog-close]]:opacity-100 max-sm:[&>[data-slot=dialog-close]]:top-[calc(12px+var(--device-inset-top))] max-sm:[&>[data-slot=dialog-close]]:right-[calc(4px+var(--device-inset-right))] max-sm:[&>[data-slot=dialog-close]]:mt-0 max-sm:[&>[data-slot=dialog-close]]:flex max-sm:[&>[data-slot=dialog-close]]:size-10 max-sm:[&>[data-slot=dialog-close]]:items-center max-sm:[&>[data-slot=dialog-close]]:justify-center"
      data-testid="seasonal-wrap-dialog"
      @open-auto-focus="focusSlides"
      @keydown="onKeydown"
    >
      <DialogTitle class="sr-only">{{ title }}</DialogTitle>
      <DialogDescription class="sr-only">
        {{ $t("statistics_wrap_description") }}
      </DialogDescription>

      <div
        ref="slidesElement"
        class="absolute inset-0 outline-none"
        tabindex="-1"
        role="region"
        :aria-roledescription="$t('statistics_wrap_carousel')"
        :aria-label="title"
      >
        <section
          v-for="(slide, slideIndex) in slides"
          :key="slide.id"
          class="group/slide absolute inset-0 transition-[opacity,visibility] duration-200 motion-reduce:transition-none"
          :class="
            slideIndex === index ? 'visible opacity-100' : 'invisible opacity-0'
          "
          :data-position="positionOf(slideIndex)"
          :aria-roledescription="$t('statistics_wrap_slide')"
          :aria-label="
            $t('statistics_wrap_slide_position', {
              index: slideIndex + 1,
              count: slides.length,
            })
          "
          :aria-hidden="slideIndex !== index"
          :inert="slideIndex !== index"
        >
          <component :is="slide.component" :wrap="wrap" :title="slide.title" />
        </section>
      </div>

      <Button
        v-for="button in navButtons"
        :key="button.label"
        variant="ghost-icon"
        size="icon"
        :class="
          cn(
            'absolute top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/35 text-white hover:bg-black/45 hover:text-white aria-disabled:cursor-default aria-disabled:opacity-30 aria-disabled:hover:bg-black/35 max-sm:hidden',
            button.class,
          )
        "
        :aria-label="button.label"
        :aria-disabled="button.disabled"
        @click="button.go"
      >
        <component :is="button.icon" aria-hidden="true" />
      </Button>
      <SlideDots
        class="absolute inset-x-0 bottom-3.5 z-10 justify-center max-sm:bottom-[calc(22px+var(--device-inset-bottom))]"
        variant="on-dark"
        :model-value="index"
        :labels="dotLabels"
        @update:model-value="goTo"
      />

      <div class="sr-only" aria-live="polite" aria-atomic="true">
        {{ announcement }}
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { wrapSlides } from "@/components/statistics/wrap/wrapSlides";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { SlideDots } from "@/components/ui/slide-dots";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { useSlideNavigation } from "@/composables/useSlideNavigation";
import { cn } from "@/lib/utils";
import api from "@/plugins/api";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { computed, onBeforeUnmount, useTemplateRef, watch } from "vue";
import { START_LOCATION, useRouter } from "vue-router";

const { wrap, open, months, load } = useSeasonalWrap();
const router = useRouter();

// mounted with the app, so every (re)connection asks for the wrap and the banner
// is known before the Statistics page opens
watch(() => api.state.value, load, { immediate: true });

const title = computed(() =>
  $t("statistics_wrap_title", { months: months.value }),
);
const slides = computed(() =>
  wrap.value ? wrapSlides(wrap.value, months.value) : [],
);

const slidesElement = useTemplateRef<HTMLElement>("slidesElement");
const { index, isFirst, isLast, goTo, next, previous, onKeydown } =
  useSlideNavigation(() => slides.value.length, slidesElement);

// the dialog opens with the focus on the slides, not on the disabled Previous arrow
const focusSlides = (event: Event) => {
  event.preventDefault();
  slidesElement.value?.focus();
};

// the slide going inert would drop the focus out of the dialog, so the slides take it first
watch(index, () => {
  if (slidesElement.value?.contains(document.activeElement)) {
    slidesElement.value.focus();
  }
});

// every opening starts at the first slide; the flag keeps the global shortcuts
// (search, play/pause) away while the wrap covers the page
watch(open, (isOpen) => {
  if (isOpen) goTo(0);
  store.dialogActive = isOpen;
});

// a back gesture or button leaves the page behind the wrap, so the wrap closes
const removeRouteGuard = router.afterEach((to, from, failure) => {
  if (failure || !open.value || from === START_LOCATION) return;
  if (to.path !== from.path) open.value = false;
});

onBeforeUnmount(() => {
  removeRouteGuard();
  if (!open.value) return;
  open.value = false;
  store.dialogActive = false;
});

const positionOf = (slideIndex: number) => {
  if (slideIndex === index.value) return "current";
  return slideIndex < index.value ? "before" : "after";
};

const navButtons = computed(() => [
  {
    label: $t("statistics_wrap_previous"),
    icon: ChevronLeft,
    class: "left-2.5",
    disabled: isFirst.value,
    go: previous,
  },
  {
    label: $t("statistics_wrap_next"),
    icon: ChevronRight,
    class: "right-2.5",
    disabled: isLast.value,
    go: next,
  },
]);
const dotLabels = computed(() =>
  slides.value.map((_slide, slideIndex) =>
    $t("statistics_wrap_show_slide", { index: slideIndex + 1 }),
  ),
);
const announcement = computed(() =>
  $t("statistics_wrap_slide_announcement", {
    index: index.value + 1,
    count: slides.value.length,
    title: slides.value[index.value]?.title,
  }),
);
</script>
