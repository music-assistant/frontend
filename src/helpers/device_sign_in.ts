import { splitCode } from "@/helpers/segmented_code";

/** Segment lengths the code of a device that signs in is grouped into: 4-4. */
export const DEVICE_CODE_GROUPS = [4, 4];

const DEVICE_CODE_PARAM = "user_code";

/** Format the code of a device that signs in as it is shown: XXXX-XXXX. */
export function formatDeviceCode(code: string): string {
  return splitCode(code, DEVICE_CODE_GROUPS).join("-");
}

/**
 * Take the code of a device that signs in out of the address, where the link
 * that the device shows as a QR code puts it.
 *
 * :return: The code, or null when the address has none.
 */
export function takeLinkedDeviceCode(): string | null {
  const url = new URL(window.location.href);
  const code = url.searchParams.get(DEVICE_CODE_PARAM);
  if (code === null) return null;
  url.searchParams.delete(DEVICE_CODE_PARAM);
  window.history.replaceState(window.history.state, "", url.href);
  return code;
}
