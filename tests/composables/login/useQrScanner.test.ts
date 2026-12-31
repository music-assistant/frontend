import { useQrScanner } from "@/composables/login/useQrScanner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

const REMOTE_ID = "ABCDEFGHJKLMNPQRSTUVWXYZ23";
const PAGE = "https://app.music-assistant.io/";
const originalUrl = window.location.href;

function setLocation(url: string) {
  // setURL, as replaceState can not change the origin
  (
    window as unknown as { happyDOM: { setURL(url: string): void } }
  ).happyDOM.setURL(url);
}

function setup() {
  const setRemoteIdFromString = vi.fn();
  const connectToRemote = vi.fn<() => Promise<void>>();
  const scanner = useQrScanner({ setRemoteIdFromString, connectToRemote });
  scanner.openQrScanner();
  return { scanner, setRemoteIdFromString, connectToRemote };
}

beforeEach(() => setLocation(PAGE));

afterEach(() => {
  setLocation(originalUrl);
  vi.restoreAllMocks();
});

describe("a scanned remote ID", () => {
  it.each([
    ["on its own", "abcde-fghjk-lmnpq-rstuv-wxyz2-3"],
    ["in a link", `https://app.music-assistant.io/?remote_id=${REMOTE_ID}`],
  ])("%s connects to that server", async (_form, rawValue) => {
    const { scanner, setRemoteIdFromString, connectToRemote } = setup();

    scanner.onQrCodeDetected([{ rawValue }]);
    await nextTick();

    expect(setRemoteIdFromString).toHaveBeenCalledExactlyOnceWith(REMOTE_ID);
    expect(connectToRemote).toHaveBeenCalledOnce();
    expect(scanner.showQrScanner.value).toBe(false);
    expect(window.location.href).toBe(PAGE);
  });
});

describe("a scanned join link", () => {
  it.each([
    [
      "of a server on this network",
      "http://ma.local:8095/?join=PARTY1#/guest",
      `${PAGE}?join=PARTY1#/guest`,
    ],
    [
      "with a remote ID",
      `https://app.music-assistant.io/?remote_id=${REMOTE_ID}&join=PARTY1`,
      `${PAGE}?remote_id=${REMOTE_ID}&join=PARTY1#/guest`,
    ],
  ])("%s opens the guest page here", async (_form, rawValue, expected) => {
    const { scanner, setRemoteIdFromString, connectToRemote } = setup();

    scanner.onQrCodeDetected([{ rawValue }]);
    await nextTick();

    expect(window.location.href).toBe(expected);
    expect(scanner.showQrScanner.value).toBe(false);
    expect(setRemoteIdFromString).not.toHaveBeenCalled();
    expect(connectToRemote).not.toHaveBeenCalled();
  });
});

describe("a scan that can not be used", () => {
  it.each([
    ["a code of another kind", "WIFI:S:home;;"],
    ["a text that is too short for a remote ID", "ABCDE-FGHJK"],
  ])("explains %s", async (_kind, rawValue) => {
    const { scanner, setRemoteIdFromString, connectToRemote } = setup();

    scanner.onQrCodeDetected([{ rawValue }]);
    await nextTick();

    expect(scanner.qrScannerError.value).toBe(
      "Invalid QR code. Please scan a Music Assistant QR code.",
    );
    expect(scanner.showQrScanner.value).toBe(true);
    expect(setRemoteIdFromString).not.toHaveBeenCalled();
    expect(connectToRemote).not.toHaveBeenCalled();
  });

  it("explains a camera that can not be opened, until the scanner opens again", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { scanner } = setup();

    scanner.onQrScannerError(new Error("NotAllowedError"));

    expect(scanner.qrScannerError.value).toBe(
      "Could not access camera. Please check permissions.",
    );
    scanner.openQrScanner();
    expect(scanner.qrScannerError.value).toBeNull();
  });

  it("ignores a frame without a code", () => {
    const { scanner, setRemoteIdFromString } = setup();

    scanner.onQrCodeDetected([]);

    expect(scanner.qrScannerError.value).toBeNull();
    expect(scanner.showQrScanner.value).toBe(true);
    expect(setRemoteIdFromString).not.toHaveBeenCalled();
  });
});
