import type { Point } from "@/composables/usePatchBayCables";
import { useResizeObserver } from "@vueuse/core";
import {
  nextTick,
  onMounted,
  ref,
  watch,
  type Ref,
  type WatchSource,
} from "vue";

/** Jack centres by `data-jack` name, relative to the bay, measured again when it changes. */
export const useBayJacks = function (
  bay: Readonly<Ref<HTMLElement | null>>,
  layoutSources: WatchSource[],
) {
  const jacks = ref<Record<string, Point>>({});

  // one read pass over the jacks, so the cables never force a layout per cable
  const measureJacks = function () {
    const box = bay.value?.getBoundingClientRect();
    if (!box) return;
    const next: Record<string, Point> = {};
    bay.value?.querySelectorAll<HTMLElement>("[data-jack]").forEach((jack) => {
      const rect = jack.getBoundingClientRect();
      // a hidden jack has no place
      if (!rect.width) return;
      next[jack.dataset.jack ?? ""] = {
        x: rect.left + rect.width / 2 - box.left,
        y: rect.top + rect.height / 2 - box.top,
      };
    });
    jacks.value = next;
  };

  useResizeObserver(bay, measureJacks);
  onMounted(measureJacks);
  watch(layoutSources, () => nextTick(measureJacks));

  return jacks;
};
