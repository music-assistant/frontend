import type { PatchBaySelection } from "@/composables/usePatchBayCables";
import { splitOverflow } from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";
import { computed, type Ref } from "vue";

// how many source genres get a cable of their own
export const CABLED_CAP = 8;
export const CABLED_CAP_VERTICAL = 5;

interface OverflowSources {
  tags: Ref<GenreTag[]>;
  total: Ref<number>;
  selection: Ref<PatchBaySelection | null>;
  vertical: Ref<boolean>;
}

/** The source genres with a pill in the bay, and how many are left in the list. */
export const useBayOverflow = function ({
  tags,
  total,
  selection,
  vertical,
}: OverflowSources) {
  const split = computed(() =>
    splitOverflow(
      tags.value,
      vertical.value ? CABLED_CAP_VERTICAL : CABLED_CAP,
      selection.value?.kind === "tag" ? selection.value.id : null,
      total.value,
    ),
  );
  const visible = computed(() => split.value.visible);
  const hiddenCount = computed(() => split.value.hidden);

  return { visible, hiddenCount };
};
