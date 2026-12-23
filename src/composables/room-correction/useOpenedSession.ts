import { computed, onMounted, ref } from "vue";
import type { RoomCorrectionVariant } from "@/composables/room-correction/types";
import {
  dropGoneSession,
  minimizedSession,
  minimizeSession,
  restoreSession,
} from "@/composables/room-correction/useMinimizedSession";
import { useProfileEdit } from "@/composables/room-correction/useProfileEdit";
import { useResultScreen } from "@/composables/room-correction/useResultScreen";
import type { useRoomCorrectionSession } from "@/composables/room-correction/useRoomCorrectionSession";
import { store } from "@/plugins/store";

/**
 * Opens the session the wizard is asked for instead of starting one: this
 * device's own result, another device's session or a saved profile to adjust.
 * Puts it away again into the player bar.
 */
export function useOpenedSession(
  props: {
    playerId: string;
    joinSessionId?: string;
    resumeSessionId?: string;
    editProfileId?: string;
  },
  {
    session,
    detached,
    resume,
    join,
    edit,
    detach,
  }: Pick<
    ReturnType<typeof useRoomCorrectionSession>,
    "session" | "detached" | "resume" | "join" | "edit" | "detach"
  >,
  on: {
    close: () => void;
    minimize: (sessionId: string, joined: boolean) => void;
    // a session that stopped is left for a new one
    leave: () => void;
  },
) {
  const {
    opening: openingProfile,
    unsaved: unsavedFirst,
    open: openEdit,
  } = useProfileEdit(() => props.playerId, edit);

  const { backToListen } = useResultScreen();

  // a session this page opens instead of starting one, until Try again measures anew
  const opens = ref(
    !!(props.editProfileId || props.joinSessionId || props.resumeSessionId),
  );
  const opening = ref(false);
  // the version the comparison in the bar played as On, for the result opened again
  const pickedVariant = ref<RoomCorrectionVariant | null>(null);

  const loading = computed(
    () => !session.value && (opening.value || openingProfile.value),
  );

  // an adjust session that stopped is opened again, not measured anew
  async function tryAgain() {
    on.leave();
    // the next result would open on the screen this one was left on
    await backToListen();
    pickedVariant.value = null;
    session.value = null;
    if (props.editProfileId) void openProfile();
    else opens.value = false;
  }

  async function openProfile() {
    if (!props.editProfileId) return;
    await openEdit(props.editProfileId);
  }

  async function openSession(sessionId: string, own = true) {
    if (minimizedSession.value?.sessionId === sessionId) {
      pickedVariant.value = minimizedSession.value.variant;
    }
    unsavedFirst.value = null;
    opening.value = true;
    const opened = await (own ? resume(sessionId) : join(sessionId));
    opening.value = false;
    // the bar holds the only controls of what plays, so it stays while the result cannot open
    if (minimizedSession.value?.sessionId === sessionId) {
      if (opened) restoreSession();
      else void dropGoneSession();
    }
    if (opened) return;
    // the edit session of a reload can be gone, its profile opens again instead
    if (own && props.editProfileId) void openProfile();
    else on.close();
  }

  function minimize(variant: RoomCorrectionVariant) {
    if (!session.value) return;
    const joined = detached.value;
    detach();
    store.activePlayerId = props.playerId;
    minimizeSession(session.value, variant, joined);
    on.minimize(session.value.session_id, joined);
  }

  onMounted(() => {
    if (props.resumeSessionId) void openSession(props.resumeSessionId);
    else if (props.editProfileId) void openProfile();
    else if (props.joinSessionId) void openSession(props.joinSessionId, false);
  });

  return {
    opens,
    loading,
    unsavedFirst,
    pickedVariant,
    tryAgain,
    openProfile,
    openSession,
    minimize,
  };
}
