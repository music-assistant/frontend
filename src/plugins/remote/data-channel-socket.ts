// WebSocket readyState values; the data channel wrapper reports the same ones.
export const SOCKET_OPEN = 1;
export const SOCKET_CLOSED = 3;

/** The part of the WebSocket interface a server protocol talks to. */
export interface ChannelSocket {
  readonly readyState: number;
  send(data: string | ArrayBuffer): void;
  close(): void;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
}

/**
 * Presents an open data channel of the remote (WebRTC) connection as a socket.
 *
 * Binary messages arrive as ArrayBuffer. A data channel carries no close code,
 * so `onclose` always gets a CloseEvent without one.
 */
export function wrapDataChannel(channel: RTCDataChannel): ChannelSocket {
  channel.binaryType = "arraybuffer";
  const socket: ChannelSocket = {
    send: (data: string | ArrayBuffer) => {
      if (channel.readyState !== "open") return;
      // send() overloads take one type each, so the union has to be narrowed
      if (typeof data === "string") channel.send(data);
      else channel.send(data);
    },
    close: () => channel.close(),
    get readyState() {
      // the channel is handed over open, so it is either still open or gone
      return channel.readyState === "open" ? SOCKET_OPEN : SOCKET_CLOSED;
    },
    onopen: null,
    onmessage: null,
    onclose: null,
  };

  channel.onmessage = (event) => socket.onmessage?.(event);
  // a channel that drops or errors ends the session the same way a closed socket does
  channel.onclose = () => socket.onclose?.(new CloseEvent("close"));
  channel.onerror = () => socket.onclose?.(new CloseEvent("error"));

  return socket;
}
