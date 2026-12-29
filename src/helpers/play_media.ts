import { api } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { $t } from "@/plugins/i18n";
import { toast } from "vue-sonner";

/** Start or queue media like api.playMedia, telling the user when it fails; never rejects. */
export const playMedia = async function (
  ...args: Parameters<typeof api.playMedia>
): Promise<void> {
  try {
    await api.playMedia(...args);
  } catch (err) {
    reportPlayError(err);
  }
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
