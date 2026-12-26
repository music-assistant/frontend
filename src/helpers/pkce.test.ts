import { createCodeChallenge, createCodeVerifier } from "./pkce";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("pkce", () => {
  it("derives the S256 challenge of the RFC 7636 appendix B example", () => {
    expect(
      createCodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("creates a new unpadded base64url verifier of 43 characters", () => {
    const verifier = createCodeVerifier();

    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(createCodeVerifier()).not.toBe(verifier);
  });

  it("creates a challenge on a plain http page, which has no crypto.subtle", () => {
    vi.spyOn(crypto, "subtle", "get").mockReturnValue(
      undefined as unknown as SubtleCrypto,
    );

    expect(createCodeChallenge("abc")).toBe(
      "ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0",
    );
  });
});
