import { computed, onMounted, ref } from "vue";
import type { RoomCorrectionVariant } from "@/composables/room-correction/types";
import {
  dropGoneSession,
  minimizedSession,
  minimizeSession,
  restoreSession,
} from "@/composables/room-correction/useMinimizedSession";
import { useResultScreen } from "@/composables/room-correction/useResultScreen";
import type { useRoomCorrectionSession } from "@/composables/room-correction/useRoomCorrectionSession";
import { store } from "@/plugins/store";

/**
 * Opens this device's own result again instead of starting a session, and puts
 * it away into the player bar.
 */
export function useOpenedSession(
  props: {
    playerId: string;
    resumeSessionId?: string;
  },
  {
    session,
    resume,
    detach,
  }: Pick<
    ReturnType<typeof useRoomCorrectionSession>,
    "session" | "resume" | "detach"
  >,
  on: {
    close: () => void;
    minimize: (sessionId: string) => void;
    // a session that stopped is left for a new one
    leave: () => void;
  },
) {
  const { backToListen } = useResultScreen();

  // a session this page opens instead of starting one, until Try again measures anew
  const opens = ref(!!props.resumeSessionId);
  const opening = ref(false);
  // the version the comparison in the bar played as On, for the result opened again
  const pickedVariant = ref<RoomCorrectionVariant | null>(null);

  const loading = computed(() => !session.value && opening.value);

  async function tryAgain() {
    on.leave();
    // the next result would open on the screen this one was left on
    await backToListen();
    pickedVariant.value = null;
    opens.value = false;
    session.value = null;
  }

  async function openSession(sessionId: string) {
    if (minimizedSession.value?.sessionId === sessionId) {
      pickedVariant.value = minimizedSession.value.variant;
    }
    opening.value = true;
    const opened = await resume(sessionId);
    opening.value = false;
    // the bar holds the only controls of what plays, so it stays while the result cannot open
    if (minimizedSession.value?.sessionId === sessionId) {
      if (opened) restoreSession();
      else void dropGoneSession();
    }
    if (!opened) on.close();
  }

  function minimize(variant: RoomCorrectionVariant) {
    if (!session.value) return;
    detach();
    store.activePlayerId = props.playerId;
    minimizeSession(session.value, variant);
    on.minimize(session.value.session_id);
  }

  onMounted(() => {
    if (props.resumeSessionId) void openSession(props.resumeSessionId);
  });

  return {
    opens,
    loading,
    pickedVariant,
    tryAgain,
    minimize,
  };
}
