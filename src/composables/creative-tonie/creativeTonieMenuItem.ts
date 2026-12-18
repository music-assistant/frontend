import { useCreativeTonies } from "@/composables/creative-tonie/useCreativeTonies";
import { CREATIVE_TONIE_DOMAIN } from "@/helpers/creative_tonie";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import {
  MediaType,
  Scope,
  type MediaItemTypeOrItemMapping,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import router from "@/plugins/router";
import { store } from "@/plugins/store";
import { ToyBrick } from "@lucide/vue";

const ADDABLE_TYPES: readonly MediaType[] = [
  MediaType.ALBUM,
  MediaType.ARTIST,
  MediaType.PLAYLIST,
  MediaType.TRACK,
];

/**
 * The "Add to Creative Tonie" entry of the context menu, with one sub entry per
 * tonie: it adds the tracks to the draft of that tonie and opens the view, where
 * the user checks the draft and saves it.
 */
export async function creativeTonieMenuItem(
  items: MediaItemTypeOrItemMapping[],
): Promise<ContextMenuItem | undefined> {
  if (
    !items.length ||
    !items.every((item) => ADDABLE_TYPES.includes(item.media_type)) ||
    !store.enabledPlugins.has(CREATIVE_TONIE_DOMAIN) ||
    !authManager.hasScope(Scope.LIBRARY_WRITE)
  ) {
    return undefined;
  }
  const { tonies, activeKey, followTonies, addToDraft, selectTonie } =
    useCreativeTonies();
  try {
    // loaded once, then kept current by the events of the plugin
    await followTonies();
  } catch {
    // the menu still opens; the plugin may be unavailable for a moment
    return undefined;
  }
  if (!tonies.value.length) return undefined;
  const uris = items.map((item) => item.uri);
  return {
    label: "providers.creative_tonie.context.add",
    icon: ToyBrick,
    subItems: tonies.value.map((tonie) => ({
      label: `creative_tonie:${tonie.key}`,
      text: tonie.name,
      action: async () => {
        await addToDraft(uris, { tonieKey: tonie.key });
        // the draft of the selected tonie came with the answer
        if (activeKey.value !== tonie.key) await selectTonie(tonie.key);
        await router.push({ name: "creative-tonies" });
      },
    })),
  };
}
