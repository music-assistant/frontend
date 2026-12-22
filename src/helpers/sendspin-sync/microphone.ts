/**
 * Why this browser cannot open a microphone at all, or `null` when it can try.
 *
 * Both are true or false for the life of the page, and both can be read without
 * asking for anything.
 */
export function getMicrophoneBlock(): "insecure" | "no_api" | null {
  if (!window.isSecureContext) return "insecure";
  if (typeof navigator.mediaDevices?.getUserMedia !== "function") {
    return "no_api";
  }
  return null;
}
