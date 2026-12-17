import type { MusicQuizSupportedHostState } from "@/composables/music-quiz/useMusicQuiz";
import { ref, toValue, watch, type MaybeRefOrGetter } from "vue";

export type MusicQuizInviteDialogState = Pick<
  MusicQuizSupportedHostState,
  "phase" | "created_at"
>;

const INVITE_SHOWN_KEY = "music-quiz-invite-shown";

/**
 * Open state of the host's invite popup. It opens by itself once per game,
 * when the game reaches the lobby, and closes when the round starts or the
 * game is removed.
 */
export function useMusicQuizInviteDialog(
  state: MaybeRefOrGetter<MusicQuizInviteDialogState | null | undefined>,
) {
  const showInviteDialog = ref(false);

  watch(
    () => [toValue(state)?.created_at, toValue(state)?.phase] as const,
    ([createdAt, phase]) => {
      if (phase !== "lobby" || createdAt == null) return;
      if (inviteShownFor(createdAt)) return;
      rememberInviteShown(createdAt);
      showInviteDialog.value = true;
    },
    { immediate: true },
  );
  // The popup shouldn't sit over a round that has started, or over no game.
  watch(
    () => toValue(state)?.phase,
    (phase, previous) => {
      if (!phase || (previous === "lobby" && phase !== "lobby"))
        showInviteDialog.value = false;
    },
  );

  return { showInviteDialog };
}

// Remembered across navigation and reloads, so coming back doesn't reopen it.
function inviteShownFor(createdAt: number): boolean {
  try {
    return localStorage.getItem(INVITE_SHOWN_KEY) === String(createdAt);
  } catch {
    return false;
  }
}

function rememberInviteShown(createdAt: number): void {
  try {
    localStorage.setItem(INVITE_SHOWN_KEY, String(createdAt));
  } catch {
    // Without storage it may open once more after a reload.
  }
}
