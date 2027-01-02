import { useStartingItems } from "@/composables/useStartingItems";
import { api } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import {
  type MediaItemTypeOrItemMapping,
  QueueOption,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { toast } from "vue-sonner";

type PlayMediaArgs = Parameters<typeof api.playMedia>;

// the options that only put something in the queue
const ENQUEUE_ONLY_OPTIONS = [
  QueueOption.NEXT,
  QueueOption.REPLACE_NEXT,
  QueueOption.ADD,
];

/** Start or queue media like api.playMedia, telling the user when it fails; never rejects. */
export const playMedia = async function (
  ...args: PlayMediaArgs
): Promise<void> {
  const [media, option] = args;
  const startsPlayback = !option || !ENQUEUE_ONLY_OPTIONS.includes(option);
  await sendPlayRequest(
    startsPlayback
      ? [media]
          .flat()
          .map((item) => (typeof item == "string" ? item : item.uri))
      : [],
    args,
  );
};

/**
 * Play a playlist, album or podcast from one of its items on, telling the user
 * when it fails; never rejects.
 */
export const playMediaFrom = async function (
  parentUri: string,
  startItem: MediaItemTypeOrItemMapping,
  options?: PlayMediaArgs[2],
): Promise<void> {
  await sendPlayRequest(
    [startItem.uri],
    [parentUri, undefined, { start_item: startItem.item_id, ...options }],
  );
};

/** Tell the user that a play action failed. */
export const reportPlayError = function (err: unknown) {
  // a failed play action must never be silent: without feedback the play
  // button appears dead (e.g. while the connection is re-establishing)
  console.error("Play action failed:", err);
  // a server error with a reason already got its own toast from the api
  if (!(err instanceof ApiCommandError && err.details)) {
    toast.error($t("play_failed"));
  }
};

/** Send a play request, showing the items with these uris as starting meanwhile. */
const sendPlayRequest = async function (
  startingUris: string[],
  args: PlayMediaArgs,
) {
  const clearStarting = useStartingItems().markStarting(startingUris);
  try {
    await api.playMedia(...args);
  } catch (err) {
    reportPlayError(err);
  } finally {
    clearStarting();
  }
};
