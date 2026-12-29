import { offerPasskey, usePasskeyOffer } from "@/composables/usePasskeyOffer";
import { canUsePasskeys } from "@/helpers/passkeys";
import { canOpenUnaskedDialog } from "@/helpers/shown_elements";
import type { MusicAssistantApi } from "@/plugins/api";
import {
  type PasskeyInfo,
  type SignInOptions,
  UserRole,
} from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { user } from "../fixtures/user";

const { api } = vi.hoisted(() => ({
  api: {
    getPasskeys: vi.fn<MusicAssistantApi["getPasskeys"]>(),
    getSignInOptions: vi.fn<MusicAssistantApi["getSignInOptions"]>(),
    serverInfo: { value: { server_id: "server-a" } },
  },
}));

vi.mock("@/plugins/api", () => ({ api }));
vi.mock("@/plugins/store", () => ({ store: {} }));
vi.mock("@/helpers/passkeys", () => ({ canUsePasskeys: vi.fn() }));
vi.mock("@/helpers/shown_elements", () => ({ canOpenUnaskedDialog: vi.fn() }));

const HOST = "music.example.com";
const passkeyOn = (address: string): PasskeyInfo => ({
  credential_id: "credential-1",
  user_id: "user-id",
  rp_id: address,
  name: "Laptop",
  usable: true,
  created_at: "2024-01-01T00:00:00Z",
  last_used_at: null,
});

describe("offering to add a passkey", () => {
  const { open, decline } = usePasskeyOffer();

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    open.value = false;
    store.currentUser = user({ user_id: "user-1" });
    api.serverInfo.value.server_id = "server-a";
    api.getSignInOptions.mockResolvedValue({
      passkey_rp_id: HOST,
    } as SignInOptions);
    api.getPasskeys.mockResolvedValue([]);
    vi.mocked(canUsePasskeys).mockReturnValue(true);
    vi.mocked(canOpenUnaskedDialog).mockReturnValue(true);
  });

  it("opens for a user without a passkey, where one can be added", async () => {
    await offerPasskey();

    expect(open.value).toBe(true);
    expect(canUsePasskeys).toHaveBeenCalledWith(HOST);
  });

  it("opens for a user whose passkey is for another address", async () => {
    api.getPasskeys.mockResolvedValue([passkeyOn("old.example.com")]);

    await offerPasskey();

    expect(open.value).toBe(true);
  });

  it.each([
    [
      "the user has a passkey for this address",
      () =>
        api.getPasskeys.mockResolvedValue([
          passkeyOn("old.example.com"),
          passkeyOn(HOST),
        ]),
    ],
    [
      "no passkey can be added on this page",
      () => vi.mocked(canUsePasskeys).mockReturnValue(false),
    ],
    [
      "something else keeps the screen",
      () => vi.mocked(canOpenUnaskedDialog).mockReturnValue(false),
    ],
    [
      "the user can have no passkey",
      () => (store.currentUser = user({ role: UserRole.SERVICE })),
    ],
  ])("stays closed when %s", async (_when, arrange) => {
    arrange();

    await offerPasskey();

    expect(open.value).toBe(false);
  });

  it("stays closed when the server doesn't answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.getPasskeys.mockRejectedValue(new Error("connection lost"));

    await offerPasskey();

    expect(open.value).toBe(false);
  });

  it("does not come back once that user turned it down on that server", async () => {
    await offerPasskey();
    decline();
    expect(open.value).toBe(false);

    await offerPasskey();
    expect(open.value).toBe(false);
    expect(api.getSignInOptions).toHaveBeenCalledOnce();

    store.currentUser = user({ user_id: "user-2" });
    await offerPasskey();
    expect(open.value).toBe(true);

    open.value = false;
    store.currentUser = user({ user_id: "user-1" });
    api.serverInfo.value.server_id = "server-b";
    await offerPasskey();
    expect(open.value).toBe(true);
  });
});
