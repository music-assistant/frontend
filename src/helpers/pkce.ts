/**
 * PKCE (RFC 7636) helpers for sign-ins that the app completes itself.
 */

import { sha256 } from "@noble/hashes/sha2.js";

/**
 * Return a new random code verifier of 43 characters.
 */
export function createCodeVerifier(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/**
 * Return the S256 code challenge of a code verifier.
 *
 * :param verifier: The code verifier.
 */
export function createCodeChallenge(verifier: string): string {
  // not crypto.subtle, which is missing on a plain http page
  return toBase64Url(sha256(new TextEncoder().encode(verifier)));
}

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
