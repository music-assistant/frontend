import { ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
import type {
  PasskeyInfo,
  PasskeyRegistrationResponse,
} from "@/plugins/api/interfaces";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  canUsePasskeys,
  getPasskeyAddress,
  getPasskeyObstacle,
  PASSKEY_NAME_MAX_LENGTH,
  registerPasskey,
} from "./passkeys";

const mocks = vi.hoisted(() => ({
  isCompanionApp: vi.fn(),
  serverInfo: { value: null as { external_url: string | null } | null },
  startPasskeyRegistration:
    vi.fn<MusicAssistantApi["startPasskeyRegistration"]>(),
  finishPasskeyRegistration:
    vi.fn<MusicAssistantApi["finishPasskeyRegistration"]>(),
}));

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api: mocks,
}));
vi.mock("@/plugins/companion", () => ({
  isCompanionApp: mocks.isCompanionApp,
}));

const HOST = "music.example.com";

// every value has a - and a _ in base64url, and needs padding in plain base64
const CHALLENGE = [0xfb, 0xff, 0xfe, 0x01];
const USER_ID = [0xff, 0xef, 0xbe, 0x02];
const EXCLUDED_ID = [0xfb, 0xef, 0xff, 0x03, 0x04];
const RAW_ID = [0xfb, 0xff, 0xfe, 0x05];
const CLIENT_DATA = [0xff, 0xef, 0xbe, 0x06, 0x07];
const ATTESTATION = [0xfb, 0xef, 0xff, 0x08];

const jsonOptions: PublicKeyCredentialCreationOptionsJSON = {
  rp: { id: HOST, name: "Music Assistant" },
  user: { id: "_---Ag", name: "me", displayName: "Me" },
  challenge: "-__-AQ",
  pubKeyCredParams: [{ type: "public-key", alg: -7 }],
  timeout: 300000,
  excludeCredentials: [
    { id: "--__AwQ", type: "public-key", transports: ["internal"] },
  ],
};
const credentialJson: PasskeyRegistrationResponse = {
  id: "-__-BQ",
  rawId: "-__-BQ",
  type: "public-key",
  response: {
    clientDataJSON: "_---Bgc",
    attestationObject: "--__CA",
    transports: ["hybrid", "internal"],
  },
  authenticatorAttachment: "platform",
  clientExtensionResults: { credProps: { rk: true } },
};
const passkey: PasskeyInfo = {
  credential_id: "credential-1",
  user_id: "user-id",
  rp_id: HOST,
  name: "My phone",
  usable: true,
  created_at: "2024-01-01T00:00:00Z",
  last_used_at: null,
};

const createCredential = vi.fn();

const buffer = (bytes: number[]) => Uint8Array.from(bytes).buffer;
const bytes = (source: BufferSource) => [
  ...new Uint8Array(source as ArrayBuffer),
];

// as a password manager hands it over: the browser's toJSON refuses it
function createdCredential() {
  return {
    id: "-__-BQ",
    rawId: buffer(RAW_ID),
    type: "public-key",
    authenticatorAttachment: "platform" as string | null,
    response: {
      clientDataJSON: buffer(CLIENT_DATA),
      attestationObject: buffer(ATTESTATION),
      getTransports: (() => ["hybrid", "internal"]) as unknown,
    },
    getClientExtensionResults: () => ({ credProps: { rk: true } }),
    toJSON: () => {
      throw new TypeError("Illegal invocation");
    },
  };
}

function openPage(url: string, isSecureContext = true) {
  vi.stubGlobal("location", new URL(url));
  vi.stubGlobal("isSecureContext", isSecureContext);
}

beforeEach(() => {
  openPage(`https://${HOST}/`);
  // without the static methods that convert JSON, as in an older browser
  vi.stubGlobal("PublicKeyCredential", class {});
  vi.stubGlobal("navigator", { credentials: { create: createCredential } });
  mocks.isCompanionApp.mockReturnValue(false);
  mocks.serverInfo.value = null;
  createCredential.mockResolvedValue(createdCredential());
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
  it("does on the address of the server, with the port of its External URL", () => {
    mocks.serverInfo.value = { external_url: `https://${HOST}:8443/music` };
    openPage(`https://${HOST}:8443/music/#/profile`);

    expect(getPasskeyObstacle(HOST)).toBeNull();
    expect(canUsePasskeys(HOST)).toBe(true);
  });

  it.each([
    [`https://${HOST}:8443`, `https://${HOST}/`],
    [`https://${HOST}`, `https://${HOST}:8443/`],
  ])(
    "does not on another port than the External URL %s has",
    (externalUrl, page) => {
      mocks.serverInfo.value = { external_url: externalUrl };
      openPage(page);

      expect(getPasskeyObstacle(HOST)).toBe("other_address");
      expect(canUsePasskeys(HOST)).toBe(false);
    },
  );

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

  it("does not in a companion app, whose webview can't create one", () => {
    mocks.isCompanionApp.mockReturnValue(true);

    expect(getPasskeyObstacle(HOST)).toBe("other_address");
  });

  it.each([
    ["PublicKeyCredential", undefined],
    ["navigator", {}],
  ])("does not in a browser without passkeys in its %s", (name, value) => {
    vi.stubGlobal(name, value);

    expect(getPasskeyObstacle(HOST)).toBe("unsupported_browser");
    expect(canUsePasskeys(HOST)).toBe(false);
  });
});

describe("the address to open for passkeys", () => {
  it.each([
    ["with its port", "https://music.example.com:8443"],
    ["with its path", "https://music.example.com/music"],
  ])("is the External URL of the server, %s", (_what, externalUrl) => {
    mocks.serverInfo.value = { external_url: externalUrl };

    expect(getPasskeyAddress(HOST)).toBe(externalUrl);
  });

  it.each([
    ["no External URL is known", null],
    [
      "the External URL is on another address",
      "https://other.example.com:8443",
    ],
    ["the External URL is not secure", "http://music.example.com:8095"],
  ])("is the host name of the passkeys when %s", (_when, externalUrl) => {
    mocks.serverInfo.value = { external_url: externalUrl };

    expect(getPasskeyAddress(HOST)).toBe("https://music.example.com");
  });
});

describe("adding a passkey", () => {
  it("sends the passkey the browser creates back to the server", async () => {
    await expect(registerPasskey("My phone")).resolves.toEqual(passkey);

    expect(mocks.finishPasskeyRegistration).toHaveBeenCalledExactlyOnceWith(
      "challenge-1",
      credentialJson,
      "My phone",
    );
  });

  it("hands the browser the options with their binary values as bytes", async () => {
    await registerPasskey("My phone");

    const { challenge, user, excludeCredentials, ...others } = createCredential
      .mock.calls[0][0].publicKey as PublicKeyCredentialCreationOptions;
    expect(challenge).toBeInstanceOf(ArrayBuffer);
    expect(bytes(challenge)).toEqual(CHALLENGE);
    expect(bytes(user.id)).toEqual(USER_ID);
    expect(user).toMatchObject({ name: "me", displayName: "Me" });
    expect(excludeCredentials).toHaveLength(1);
    expect(bytes(excludeCredentials![0].id)).toEqual(EXCLUDED_ID);
    expect(excludeCredentials![0]).toMatchObject({
      type: "public-key",
      transports: ["internal"],
    });
    expect(others).toEqual({
      rp: jsonOptions.rp,
      pubKeyCredParams: jsonOptions.pubKeyCredParams,
      timeout: 300000,
    });
  });

  it("leaves out what the browser doesn't tell about the passkey", async () => {
    const credential = createdCredential();
    credential.authenticatorAttachment = null;
    credential.response.getTransports = undefined;
    createCredential.mockResolvedValue(credential);

    await registerPasskey("My phone");

    const sent = mocks.finishPasskeyRegistration.mock.calls[0][1];
    expect(sent).not.toHaveProperty("authenticatorAttachment");
    expect(sent.response).not.toHaveProperty("transports");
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
