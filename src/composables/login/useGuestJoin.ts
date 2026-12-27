import {
  createLocalConnectionIdentity,
  createRemoteConnectionIdentity,
} from "@/helpers/connection_identity";
import {
  clearGuestSessionEnded,
  clearPendingGuestAuth,
  getGuestSessionEnded,
  GUEST_REMOTE_ID_STORAGE_KEY,
  GUEST_SERVER_ADDRESS_STORAGE_KEY,
  type GuestSessionKind,
  PENDING_JOIN_CODE_STORAGE_KEY,
  PENDING_JOIN_TYPE_STORAGE_KEY,
} from "@/helpers/guest_session";
import { promoteGuestConnectionContext } from "@/helpers/remembered_connection";
import { api } from "@/plugins/api";
import type { User } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { type Ref, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import type { ConnectState, LoginEmit } from "./useConnectState";

export interface GuestJoinOptions {
  state: ConnectState;
  emit: LoginEmit;
  isIngressMode: Readonly<Ref<boolean>>;
  // the user Home Assistant signs in, if any
  getIngressUser: () => Promise<User | undefined>;
}

type PendingGuestAuthResult = "none" | "authenticated" | "failed";

export type GuestJoin = ReturnType<typeof useGuestJoin>;

/**
 * Joining a server with the code of a party or quiz, and the screen of a guest
 * session that the server ended.
 *
 * :param options: The state and events of the login page.
 */
export function useGuestJoin(options: GuestJoinOptions) {
  const { emit, isIngressMode, getIngressUser } = options;
  const {
    step,
    connectionError,
    connectionErrorTitle,
    connectionErrorDetail,
    connectionStatusMessage,
  } = options.state;
  const { t } = useI18n();
  const router = useRouter();

  const guestSessionEndedKind = ref<GuestSessionKind | null>(null);

  /**
   * Try to authenticate with a guest code (exchange for JWT)
   * This is the new short code system for party guest access
   *
   * The `error` of a rejected exchange is the server's reason (rate limited,
   * invalid or expired code), localized to the connection's locale; callers
   * surface it as detail alongside their own message.
   */
  const tryGuestCodeAuth = async (
    code: string,
  ): Promise<{ authenticated: boolean; error?: string }> => {
    if (!code) {
      return { authenticated: false };
    }

    try {
      connectionStatusMessage.value = t(
        "login.authenticating",
        "Authenticating...",
      );

      // Exchange the short code for a JWT token via auth/code API
      const result = await api.sendCommand<{
        success: boolean;
        access_token?: string;
        user?: { user_id: string; username: string; role: string };
        error?: string;
        translation_key?: string;
      }>("auth/join_code/exchange", { code: code.toUpperCase() });

      if (!result.success || !result.access_token) {
        console.error("[Login] Guest code exchange failed:", result.error);
        return { authenticated: false, error: result.error };
      }

      // a code only ever starts a guest session
      if (!authManager.isGuestSessionToken(result.access_token)) {
        console.error("[Login] Guest code did not give a guest session");
        return { authenticated: false };
      }
      authManager.setToken(result.access_token);

      // Authenticate the WebSocket session with the JWT
      const authResult = await api.authenticateWithToken(result.access_token);

      // Emit authenticated event - App.vue will handle the rest
      emit("authenticated", {
        token: result.access_token,
        user: authResult.user,
      });
      return { authenticated: true };
    } catch (error) {
      console.error("[Login] Guest code authentication failed:", error);
      authManager.clearGuestSession();
      return {
        authenticated: false,
        error: error instanceof Error ? error.message : undefined,
      };
    }
  };

  const tryPendingGuestAuth = async (): Promise<PendingGuestAuthResult> => {
    const code = sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY);
    if (!code) {
      return "none";
    }

    if (await tryExistingSessionForGuestJoin()) {
      clearPendingGuestAuth();
      return "authenticated";
    }

    const codeAuth = await tryGuestCodeAuth(code);
    if (codeAuth.authenticated) {
      clearPendingGuestAuth();
      return "authenticated";
    }

    clearPendingGuestAuth();
    authManager.clearGuestSession();
    // The code was rejected, not the connection: headline the join failure and
    // let the server's reason stand as the only detail.
    connectionErrorTitle.value = t(
      "login.error_party_auth_failed",
      "Couldn't join the party",
    );
    connectionError.value = null;
    connectionErrorDetail.value = codeAuth.error ?? null;
    step.value = "error";
    return "failed";
  };

  const dismissGuestSessionEnded = () => {
    clearGuestSessionEnded();
    guestSessionEndedKind.value = null;
    authManager.returnToFullApp();
  };

  return {
    guestSessionEndedKind,
    tryGuestCodeAuth,
    tryPendingGuestAuth,
    cleanGuestJoinUrl,
    showGuestSessionEnded,
    restoreGuestSessionEnded,
    dismissGuestSessionEnded,
  };

  /**
   * Show the terminal screen for a guest session the server no longer accepts.
   *
   * :param kind: The kind of guest session that ended.
   */
  function showGuestSessionEnded(kind: GuestSessionKind): void {
    guestSessionEndedKind.value = kind;
    step.value = "guest-ended";
  }

  /**
   * Show the ended-guest-session screen if a previous attempt recorded one.
   *
   * :return: True when the screen was shown.
   */
  function restoreGuestSessionEnded(): boolean {
    const kind = getGuestSessionEnded();
    if (!kind) return false;
    showGuestSessionEnded(kind);
    return true;
  }

  function cleanGuestJoinUrl(
    urlParams = new URLSearchParams(window.location.search),
  ): void {
    urlParams.delete("remote_id");
    urlParams.delete("join");
    const queryString = urlParams.toString();
    const cleanUrl =
      window.location.origin +
      window.location.pathname +
      (queryString ? `?${queryString}` : "") +
      "#/guest";
    window.history.replaceState({}, "", cleanUrl);
    void router.replace({ name: "guest" });
  }

  async function tryExistingSessionForGuestJoin(): Promise<boolean> {
    if (
      isIngressMode.value &&
      sessionStorage.getItem(PENDING_JOIN_TYPE_STORAGE_KEY) === "local"
    ) {
      const user = await getIngressUser();
      if (!user) return false;

      promoteGuestConnectionContext();
      emit("authenticated", { user });
      return true;
    }

    const connectionIdentity = getPendingGuestConnectionIdentity();
    if (!connectionIdentity) return false;
    const token = authManager.getPersistentToken(connectionIdentity);
    if (!token) return false;

    try {
      connectionStatusMessage.value = t(
        "login.authenticating",
        "Authenticating...",
      );
      const result = await api.authenticateWithToken(token);
      promoteGuestConnectionContext();
      emit("authenticated", { token, user: result.user });
      return true;
    } catch {
      return false;
    }
  }

  function getPendingGuestConnectionIdentity() {
    const type = sessionStorage.getItem(PENDING_JOIN_TYPE_STORAGE_KEY);
    if (type === "remote") {
      return createRemoteConnectionIdentity(
        sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY),
      );
    }
    if (type === "local") {
      return createLocalConnectionIdentity(
        sessionStorage.getItem(GUEST_SERVER_ADDRESS_STORAGE_KEY),
      );
    }
    return undefined;
  }
}
