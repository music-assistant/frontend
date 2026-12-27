import { ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
import type { PasskeyInfo } from "@/plugins/api/interfaces";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  canUsePasskeys,
  getPasskeyObstacle,
  PASSKEY_NAME_MAX_LENGTH,
  registerPasskey,
} from "./passkeys";

const mocks = vi.hoisted(() => ({
  startPasskeyRegistration:
    vi.fn<MusicAssistantApi["startPasskeyRegistration"]>(),
  finishPasskeyRegistration:
    vi.fn<MusicAssistantApi["finishPasskeyRegistration"]>(),
}));

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api: mocks,
}));

const HOST = "music.example.com";

const jsonOptions = {
  challenge: "Y2hhbGxlbmdl",
} as PublicKeyCredentialCreationOptionsJSON;
const parsedOptions = {} as PublicKeyCredentialCreationOptions;
const credentialJson = { id: "credential-1" } as RegistrationResponseJSON;
const passkey: PasskeyInfo = {
  credential_id: "credential-1",
  user_id: "user-id",
  rp_id: HOST,
  name: "My phone",
  usable: true,
  created_at: "2024-01-01T00:00:00Z",
  last_used_at: null,
};

const parseCreationOptionsFromJSON = vi.fn();
const createCredential = vi.fn();

function openPage(url: string, isSecureContext = true) {
  vi.stubGlobal("location", new URL(url));
  vi.stubGlobal("isSecureContext", isSecureContext);
}

beforeEach(() => {
  openPage(`https://${HOST}/`);
  vi.stubGlobal("PublicKeyCredential", {
    parseCreationOptionsFromJSON,
    parseRequestOptionsFromJSON: vi.fn(),
  });
  vi.stubGlobal("navigator", { credentials: { create: createCredential } });
  parseCreationOptionsFromJSON.mockReturnValue(parsedOptions);
  createCredential.mockResolvedValue({ toJSON: () => credentialJson });
  mocks.startPasskeyRegistration.mockResolvedValue({
    challenge_id: "challenge-1",
    options: jsonOptions,
  });
  mocks.finishPasskeyRegistration.mockResolvedValue(passkey);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("whether passkeys work on this page", () => {
  it("does on the address of the server, whatever its port", () => {
    openPage(`https://${HOST}:8443/#/profile`);

    expect(getPasskeyObstacle(HOST)).toBeNull();
    expect(canUsePasskeys(HOST)).toBe(true);
  });

  it("does not without an address that passkeys work on", () => {
    expect(getPasskeyObstacle(null)).toBe("no_secure_address");
    expect(canUsePasskeys(null)).toBe(false);
  });

  it("does not on another address", () => {
    openPage("https://app.example.com/");

    expect(getPasskeyObstacle(HOST)).toBe("other_address");
    expect(canUsePasskeys(HOST)).toBe(false);
  });

  it("does not on an insecure page, where the browser has no passkeys either", () => {
    openPage(`http://${HOST}/`, false);
    vi.stubGlobal("PublicKeyCredential", undefined);

    expect(getPasskeyObstacle(HOST)).toBe("other_address");
  });

  it("does not on a page inside another one", () => {
    vi.spyOn(window, "top", "get").mockReturnValue({} as Window);

    expect(getPasskeyObstacle(HOST)).toBe("other_address");
  });

  it.each([
    ["any passkeys", undefined],
    ["creating one from JSON", { parseRequestOptionsFromJSON: vi.fn() }],
    ["using one from JSON", { parseCreationOptionsFromJSON: vi.fn() }],
  ])("does not in a browser without %s", (_, credentialClass) => {
    vi.stubGlobal("PublicKeyCredential", credentialClass);

    expect(getPasskeyObstacle(HOST)).toBe("unsupported_browser");
    expect(canUsePasskeys(HOST)).toBe(false);
  });
});

describe("adding a passkey", () => {
  it("sends the passkey the browser creates back to the server", async () => {
    await expect(registerPasskey("My phone")).resolves.toEqual(passkey);

    expect(parseCreationOptionsFromJSON).toHaveBeenCalledExactlyOnceWith(
      jsonOptions,
    );
    expect(createCredential.mock.calls[0][0].publicKey).toBe(parsedOptions);
    expect(mocks.finishPasskeyRegistration).toHaveBeenCalledExactlyOnceWith(
      "challenge-1",
      credentialJson,
      "My phone",
    );
  });

  it("cuts off a name the server would refuse", async () => {
    await registerPasskey("x".repeat(PASSKEY_NAME_MAX_LENGTH + 1));

    expect(mocks.finishPasskeyRegistration.mock.calls[0][2]).toBe(
      "x".repeat(PASSKEY_NAME_MAX_LENGTH),
    );
  });

  it("adds nothing when the user closes the prompt", async () => {
    createCredential.mockRejectedValue(
      new DOMException("Not allowed", "NotAllowedError"),
    );

    await expect(registerPasskey("My phone")).resolves.toBeNull();

    expect(mocks.finishPasskeyRegistration).not.toHaveBeenCalled();
  });

  it("passes on any other failure of the browser", async () => {
    const failure = new DOMException("Already there", "InvalidStateError");
    createCredential.mockRejectedValue(failure);

    await expect(registerPasskey("My phone")).rejects.toBe(failure);
  });

  it("opens no prompt when the server refuses", async () => {
    const refusal = new ApiCommandError("No secure address", 3);
    mocks.startPasskeyRegistration.mockRejectedValue(refusal);

    await expect(registerPasskey("My phone")).rejects.toBe(refusal);

    expect(createCredential).not.toHaveBeenCalled();
  });
});
