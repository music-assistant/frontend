import {
  canCreateCodeChallenge,
  createCodeChallenge,
  createCodeVerifier,
} from "./pkce";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("pkce", () => {
  it("derives the S256 challenge of the RFC 7636 appendix B example", async () => {
    expect(
      await createCodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("creates a new unpadded base64url verifier of 43 characters", () => {
    const verifier = createCodeVerifier();

    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(createCodeVerifier()).not.toBe(verifier);
  });

  it("can not create a challenge without crypto.subtle", () => {
    expect(canCreateCodeChallenge()).toBe(true);

    vi.spyOn(crypto, "subtle", "get").mockReturnValue(
      undefined as unknown as SubtleCrypto,
    );

    expect(canCreateCodeChallenge()).toBe(false);
  });
});
