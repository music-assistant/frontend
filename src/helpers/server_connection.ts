import {
  type ConnectionIdentity,
  createLocalConnectionIdentity,
  createRemoteConnectionIdentity,
} from "@/helpers/connection_identity";
import { hasGuestConnectionContext } from "@/helpers/remembered_connection";
import { api } from "@/plugins/api";
import { remoteConnectionManager } from "@/plugins/remote";
import type { ITransport } from "@/plugins/remote/transport";
import { until } from "@vueuse/core";

/**
 * Try to connect to a WebSocket URL with timeout
 */
export const tryConnect = async (
  wsUrl: string,
  timeoutMs: number = 5000,
): Promise<boolean> => {
  console.debug(`[Login] Trying to connect to: ${wsUrl}`);

  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    const timeout = setTimeout(() => {
      ws.close();
      resolve(false);
    }, timeoutMs);

    ws.onopen = () => {
      clearTimeout(timeout);
      ws.close();
      resolve(true);
    };

    ws.onerror = () => {
      clearTimeout(timeout);
      resolve(false);
    };

    ws.onclose = () => {
      clearTimeout(timeout);
    };
  });
};

/** Wait until the connected server has sent its info. False when it takes too long. */
export const waitForApiConnection = async (timeout = 10000): Promise<boolean> =>
  Boolean(await until(api.serverInfo).toBeTruthy({ timeout }));

/** Connect over Remote Access; a guest's remote ID is not kept for this browser. */
export function connectRemote(remoteId: string): Promise<ITransport | null> {
  return hasGuestConnectionContext()
    ? remoteConnectionManager.connectRemote(remoteId, { remember: false })
    : remoteConnectionManager.connectRemote(remoteId);
}

/** The identity of the server the API is connected to, if it has one. */
export function getCurrentConnectionIdentity(): ConnectionIdentity | undefined {
  return api.isRemoteConnection.value
    ? createRemoteConnectionIdentity(
        remoteConnectionManager.currentRemoteId.value,
      )
    : createLocalConnectionIdentity(api.baseUrl);
}
