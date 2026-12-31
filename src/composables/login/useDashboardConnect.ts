import {
  connectDashboardViewer,
  type DashboardConnectionFailure,
  type DashboardConnectionTarget,
  type DashboardConnectors,
} from "@/helpers/dashboard_connection";
import { sanitizeDashboardViewerPath } from "@/helpers/dashboard_viewer_access";
import { DASHBOARD_VIEWER_PATH_STORAGE_KEY } from "@/helpers/guest_session";
import {
  connectRemote,
  waitForApiConnection,
} from "@/helpers/server_connection";
import { api } from "@/plugins/api";
import { authManager } from "@/plugins/auth";
import { remoteConnectionManager } from "@/plugins/remote";
import { httpProxyBridge } from "@/plugins/remote/http-proxy";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import type { ConnectState, LoginEmit } from "./useConnectState";
import type { GuestJoin } from "./useGuestJoin";

export interface DashboardConnectOptions {
  state: ConnectState;
  emit: LoginEmit;
  tryGuestCodeAuth: GuestJoin["tryGuestCodeAuth"];
}

export type DashboardConnect = ReturnType<typeof useDashboardConnect>;

/**
 * Connecting and signing in a dashboard viewer, such as a Chromecast.
 *
 * :param options: The state and events of the login page.
 */
export function useDashboardConnect(options: DashboardConnectOptions) {
  const { emit, tryGuestCodeAuth } = options;
  const {
    step,
    connectionError,
    connectionErrorTitle,
    connectionErrorReasons,
    connectionStatusMessage,
    setRemoteIdFromString,
  } = options.state;
  const { t } = useI18n();
  const router = useRouter();

  // The connection attempt of a dashboard viewer that waits for the server.
  let pendingConnection: {
    resolve: (connected: boolean) => void;
    reject: (error: unknown) => void;
  } | null = null;

  /**
   * Exchange a dashboard code (same code system as guest join codes) for a JWT,
   * then pin the session to its dashboard route and clean up the URL.
   */
  const completeDashboardAuth = async (
    dashboardCode: string,
    rawPath: string | null,
  ): Promise<boolean> => {
    const path = sanitizeDashboardViewerPath(rawPath);
    if (!(await tryGuestCodeAuth(dashboardCode)).authenticated) {
      return false;
    }

    sessionStorage.setItem(DASHBOARD_VIEWER_PATH_STORAGE_KEY, path);
    await router.replace(path);

    const urlParams = new URLSearchParams(window.location.search);
    urlParams.delete("remote_id");
    urlParams.delete("local_url");
    urlParams.delete("dashboard");
    urlParams.delete("path");
    const queryString = urlParams.toString();
    window.history.replaceState(
      {},
      "",
      window.location.origin +
        window.location.pathname +
        (queryString ? `?${queryString}` : "") +
        window.location.hash,
    );

    return true;
  };

  /** Take the reason a connection failed from App.vue, which makes it. */
  const handleConnectionError = (error: unknown) => {
    pendingConnection?.reject(error);
  };

  /** Stop waiting for the server, when the user cancels. */
  const cancelPendingConnection = () => {
    pendingConnection?.resolve(false);
  };

  const dashboardConnectors: DashboardConnectors = {
    direct: {
      async connect(address, timeoutMs) {
        // App.vue waits for this too; on a first visit it can outlast the timeout
        await httpProxyBridge.ensureReady();
        if (step.value !== "connecting") return false;
        emit("local-connect", address);
        return waitForDashboardServer(timeoutMs);
      },
      disconnect() {
        api.disconnect();
        authManager.setBaseUrl("");
      },
    },
    remote: {
      async connect(remoteId, timeoutMs) {
        const transport = await connectRemote(remoteId);
        if (!transport) return false;
        emit("connected", transport);
        return waitForDashboardServer(timeoutMs);
      },
      disconnect() {
        remoteConnectionManager.disconnect();
        api.disconnect();
      },
    },
  };

  return {
    connectDashboard,
    completeDashboardAuth,
    handleConnectionError,
    cancelPendingConnection,
  };

  /**
   * Connect a dashboard viewer to its server, or show why no way to connect worked.
   *
   * :param target: Where the server can be found.
   * :return: True once connected; otherwise the screen already shows what is next.
   */
  async function connectDashboard(
    target: DashboardConnectionTarget,
  ): Promise<boolean> {
    connectionStatusMessage.value = t(
      "login.connecting_remote_party",
      "Connecting to party...",
    );
    if (target.remoteId) setRemoteIdFromString(target.remoteId);
    step.value = "connecting";

    const result = await connectDashboardViewer(
      target,
      dashboardConnectors,
      () => step.value !== "connecting",
    );
    if (result.status === "failed") {
      showDashboardConnectionFailed(target, result.failures);
    }
    return result.status === "connected";
  }

  /**
   * Wait for the server to answer. False when cancelled; rejects with the reason
   * when the connection fails.
   */
  function waitForDashboardServer(timeoutMs: number): Promise<boolean> {
    return new Promise<boolean>((resolve, reject) => {
      pendingConnection = { resolve, reject };
      void waitForApiConnection(timeoutMs).then((connected) =>
        connected
          ? resolve(true)
          : reject(new Error("Timeout waiting for the server")),
      );
    }).finally(() => {
      pendingConnection = null;
    });
  }

  function showDashboardConnectionFailed(
    target: DashboardConnectionTarget,
    failures: DashboardConnectionFailure[],
  ): void {
    connectionErrorTitle.value = t(
      "login.dashboard_failed_title",
      "This display can't reach Music Assistant",
    );
    connectionError.value = failures.includes("remote_not_set_up")
      ? t(
          "login.dashboard_failed_message_no_remote",
          "Turn on Remote Access or give Music Assistant an address that starts with https://, then show the dashboard again.",
        )
      : t(
          "login.dashboard_failed_message",
          "Give Music Assistant an address that starts with https://, then show the dashboard again.",
        );
    const reasons: Record<DashboardConnectionFailure, string> = {
      direct_blocked: t(
        "login.dashboard_direct_blocked",
        "Direct connection: blocked by this display",
      ),
      direct_unreachable: t(
        "login.dashboard_direct_unreachable",
        { address: target.localUrl },
        "Direct connection: no answer from {address}",
      ),
      remote_unsupported: t(
        "login.dashboard_remote_unsupported",
        "Remote Access: not supported by this display",
      ),
      remote_failed: t(
        "login.dashboard_remote_failed",
        "Remote Access: could not connect to your server",
      ),
      remote_not_set_up: t(
        "login.dashboard_remote_not_set_up",
        "Remote Access: not set up",
      ),
    };
    connectionErrorReasons.value = failures.map((failure) => reasons[failure]);
    step.value = "error";
  }
}
