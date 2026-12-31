import { isWebUrl } from "@/helpers/utils";

/** Why a connection method could not reach the server. */
export type DashboardConnectionFailure =
  | "direct_blocked"
  | "direct_unreachable"
  | "remote_unsupported"
  | "remote_failed"
  | "remote_not_set_up";

/** Where a dashboard viewer can find its server; at least one of the two is known. */
export interface DashboardConnectionTarget {
  localUrl: string | null;
  remoteId: string | null;
}

export interface DashboardConnector {
  /**
   * Connect to the server. Resolves to true once the server answers and to
   * false when the attempt was cancelled, and rejects with why it failed.
   */
  connect(target: string, timeoutMs: number): Promise<boolean>;
  /** Take down a failed attempt completely, so another one can start. */
  disconnect(): void;
}

export interface DashboardConnectors {
  direct: DashboardConnector;
  remote: DashboardConnector;
}

export type DashboardConnectionResult =
  | { status: "connected" }
  | { status: "cancelled" }
  | { status: "failed"; failures: DashboardConnectionFailure[] };

interface ConnectionMethod {
  /** Set when the method can't be tried at all. */
  unavailable?: DashboardConnectionFailure;
  connect(): Promise<boolean>;
  disconnect(): void;
  getFailure(error: unknown): Promise<DashboardConnectionFailure>;
}

const DIRECT_TIMEOUT_MS = 4000;
const REMOTE_TIMEOUT_MS = 15000;
const REMOTE_ID_LENGTH = 26;
// A small image every server ships and serves without a sign-in.
const TEST_IMAGE_PATH = "/pwa-192x192.png";

/**
 * Read where to find the server from the URL a dashboard viewer was opened with.
 *
 * Only the hosted app takes a local address; a page served by the server itself
 * is already there. Returns null when the URL holds nothing usable.
 */
export function getDashboardConnectionTarget(
  urlParams: URLSearchParams,
  onHostedApp: boolean,
): DashboardConnectionTarget | null {
  const localUrl = onHostedApp ? urlParams.get("local_url") : null;
  const remoteId = (urlParams.get("remote_id") ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const target = {
    localUrl: isWebUrl(localUrl) ? localUrl.replace(/\/$/, "") : null,
    remoteId: remoteId.length === REMOTE_ID_LENGTH ? remoteId : null,
  };
  return target.localUrl || target.remoteId ? target : null;
}

/**
 * Connect a dashboard viewer with the first method that works.
 *
 * Tries a direct connection first, when a local address is known, and then
 * Remote Access. The result of a total failure holds one reason per method, in
 * the order they were tried. Nothing more is tried once `isCancelled` says so.
 */
export async function connectDashboardViewer(
  { localUrl, remoteId }: DashboardConnectionTarget,
  { direct, remote }: DashboardConnectors,
  isCancelled: () => boolean = () => false,
): Promise<DashboardConnectionResult> {
  const methods = [remoteMethod(remoteId, remote)];
  if (localUrl) methods.unshift(directMethod(localUrl, direct));

  const failures: DashboardConnectionFailure[] = [];
  for (const method of methods) {
    if (method.unavailable) {
      failures.push(method.unavailable);
      continue;
    }
    try {
      const connected = (await method.connect()) && !isCancelled();
      return { status: connected ? "connected" : "cancelled" };
    } catch (error) {
      method.disconnect();
      if (isCancelled()) return { status: "cancelled" };
      const failure = await method.getFailure(error);
      console.warn(`[Dashboard] Connection failed (${failure}):`, error);
      failures.push(failure);
    }
  }
  return { status: "failed", failures };
}

function directMethod(
  localUrl: string,
  connector: DashboardConnector,
): ConnectionMethod {
  return {
    async connect() {
      if (!(await connector.connect(localUrl, DIRECT_TIMEOUT_MS))) return false;
      // A display can allow the connection and still block the server's images,
      // which would leave the dashboard without artwork.
      await loadImage(`${localUrl}${TEST_IMAGE_PATH}`, DIRECT_TIMEOUT_MS);
      return true;
    },
    disconnect: () => connector.disconnect(),
    getFailure: async (error) =>
      (error instanceof DOMException && error.name === "SecurityError") ||
      (await isLocalNetworkDenied())
        ? "direct_blocked"
        : "direct_unreachable",
  };
}

function remoteMethod(
  remoteId: string | null,
  connector: DashboardConnector,
): ConnectionMethod {
  return {
    unavailable: remoteId ? undefined : "remote_not_set_up",
    connect: () => connector.connect(remoteId!, REMOTE_TIMEOUT_MS),
    disconnect: () => connector.disconnect(),
    getFailure: async () =>
      (await supportsRemoteAccess()) ? "remote_failed" : "remote_unsupported",
  };
}

/**
 * Check whether the browser keeps this page away from the local network.
 *
 * Chromium reports a connection it blocked for this as an ordinary socket error.
 */
async function isLocalNetworkDenied(): Promise<boolean> {
  try {
    const { state } = await navigator.permissions.query({
      name: "local-network-access" as PermissionName,
    });
    return state === "denied";
  } catch {
    // most browsers don't know this permission
    return false;
  }
}

/** Load an image, or reject with the SecurityError a blocked connection gives. */
function loadImage(url: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const fail = () =>
      reject(new DOMException(`Can't load ${url}`, "SecurityError"));
    const timeout = setTimeout(fail, timeoutMs);
    const image = new Image();
    image.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    image.onerror = () => {
      clearTimeout(timeout);
      fail();
    };
    image.src = url;
  });
}

/**
 * Check whether this display can prepare a Remote Access connection at all.
 *
 * Nothing is sent. Some displays only refuse at the very last step.
 */
async function supportsRemoteAccess(): Promise<boolean> {
  let connection: RTCPeerConnection | undefined;
  try {
    connection = new RTCPeerConnection();
    connection.createDataChannel("probe");
    await connection.setLocalDescription(await connection.createOffer());
    return true;
  } catch {
    return false;
  } finally {
    connection?.close();
  }
}
