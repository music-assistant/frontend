import { REMOTE_ID_GROUPS, splitCode } from "@/helpers/segmented_code";
import type { User } from "@/plugins/api/interfaces";
import type { ITransport } from "@/plugins/remote/transport";
import { computed, ref } from "vue";

/** The screens of the login page. */
export type Step =
  | "auto-connect"
  | "select-mode"
  | "auto-launch"
  | "new-server"
  | "login"
  | "connecting"
  | "reconnecting"
  | "guest-ended"
  | "error";

/** The events of the login page, through which App.vue connects and signs in. */
export interface LoginEmit {
  (e: "connected", transport: ITransport): void;
  (
    e: "authenticated",
    credentials: {
      username?: string;
      password?: string;
      token?: string;
      user?: User;
    },
  ): void;
  (e: "local-connect", serverAddress: string): void;
}

export type ConnectState = ReturnType<typeof useConnectState>;

/** What the login page shows of the connection, shared by all ways to connect. */
export function useConnectState() {
  const step = ref<Step>("auto-connect");

  // Connection state
  const serverAddress = ref("");
  const remoteIdParts = ref(["", "", "", ""]);
  const remoteId = computed(() => remoteIdParts.value.join(""));
  // every group of the remote ID is filled in
  const remoteIdComplete = computed(() =>
    remoteIdParts.value.every((p, i) => p.length === REMOTE_ID_GROUPS[i]),
  );

  const isConnecting = ref(false);
  const connectionError = ref<string | null>(null);
  // Overrides the error step's headline when the failure isn't a connection failure.
  const connectionErrorTitle = ref<string | null>(null);
  // Verbatim server-supplied reason shown under connectionError; not localized.
  const connectionErrorDetail = ref<string | null>(null);
  // Why each way to connect a dashboard viewer failed, one line per way.
  const connectionErrorReasons = ref<string[]>([]);
  const connectionStatusMessage = ref("");
  const isRemoteConnection = ref(false);
  const connectedServerName = ref<string | null>(null);

  /**
   * Set remote ID from a full string (e.g., from localStorage)
   */
  const setRemoteIdFromString = (value: string) => {
    remoteIdParts.value = splitCode(value, REMOTE_ID_GROUPS);
  };

  return {
    step,
    serverAddress,
    remoteIdParts,
    remoteId,
    remoteIdComplete,
    isConnecting,
    connectionError,
    connectionErrorTitle,
    connectionErrorDetail,
    connectionErrorReasons,
    connectionStatusMessage,
    isRemoteConnection,
    connectedServerName,
    setRemoteIdFromString,
  };
}
