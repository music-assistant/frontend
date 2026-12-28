import { nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { ConnectState } from "./useConnectState";

export interface QrScannerOptions {
  setRemoteIdFromString: ConnectState["setRemoteIdFromString"];
  connectToRemote: () => Promise<void>;
}

/**
 * The QR scanner of the login page, which takes a remote ID or a guest join link.
 *
 * :param options: How the page connects to a scanned remote ID.
 */
export function useQrScanner(options: QrScannerOptions) {
  const { setRemoteIdFromString, connectToRemote } = options;
  const { t } = useI18n();

  const showQrScanner = ref(false);
  const qrScannerError = ref<string | null>(null);

  const openQrScanner = () => {
    qrScannerError.value = null;
    showQrScanner.value = true;
  };

  const closeQrScanner = () => {
    showQrScanner.value = false;
    qrScannerError.value = null;
  };

  const onQrCodeDetected = (detectedCodes: { rawValue: string }[]) => {
    if (detectedCodes.length === 0) return;

    const qrData = detectedCodes[0].rawValue;

    // Try to extract remote_id and/or guest code from the QR code
    let extractedRemoteId: string | null = null;
    let extractedGuestCode: string | null = null;

    // Check if it's a URL with parameters
    try {
      const url = new URL(qrData);
      extractedRemoteId = url.searchParams.get("remote_id");
      extractedGuestCode = url.searchParams.get("join");
    } catch {
      // Not a URL, check if it's a raw remote ID (26 alphanumeric characters)
      const cleanData = qrData.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (cleanData.length === 26) {
        extractedRemoteId = cleanData;
      }
    }

    // If we have a guest code (party QR), navigate to the full URL
    // This will trigger the autoConnect flow with the code parameter
    if (extractedGuestCode) {
      closeQrScanner();

      // Build the URL and navigate to trigger guest login flow
      if (extractedRemoteId) {
        // Remote party
        const newUrl = `${window.location.origin}${window.location.pathname}?remote_id=${extractedRemoteId}&join=${extractedGuestCode}#/guest`;
        window.location.href = newUrl;
      } else {
        // Local party
        const newUrl = `${window.location.origin}${window.location.pathname}?join=${extractedGuestCode}#/guest`;
        window.location.href = newUrl;
      }
      return;
    }

    // If we only have a remote ID (regular remote access QR), connect to remote
    if (extractedRemoteId) {
      setRemoteIdFromString(extractedRemoteId);
      closeQrScanner();
      nextTick(() => {
        connectToRemote();
      });
    } else {
      qrScannerError.value = t(
        "login.qr_invalid",
        "Invalid QR code. Please scan a Music Assistant QR code.",
      );
    }
  };

  const onQrScannerError = (error: Error) => {
    console.error("[Login] QR scanner error:", error);
    qrScannerError.value = t(
      "login.qr_camera_error",
      "Could not access camera. Please check permissions.",
    );
  };

  return {
    showQrScanner,
    qrScannerError,
    openQrScanner,
    closeQrScanner,
    onQrCodeDetected,
    onQrScannerError,
  };
}
