import { describe, expect, it, vi } from "vitest";
import type { CommandOptions } from "@/plugins/api/commandOptions";
import { AccountApi } from "@/plugins/api/account";
import type {
  PasskeyRegistrationResponse,
  PasskeySignInResponse,
} from "@/plugins/api/interfaces";

describe("account API", () => {
  it("sends role updates with the shared error-handling options", async () => {
    const calls: Array<{
      command: string;
      args?: Record<string, unknown>;
      options?: CommandOptions;
    }> = [];
    const api = new AccountApi(
      async <Result>(
        command: string,
        args?: Record<string, unknown>,
        options?: CommandOptions,
      ): Promise<Result> => {
        calls.push({ command, args, options });
        return { role_id: "custom" } as Result;
      },
      () => "test-device",
    );

    await api.updateRole("custom", { name: "Editors", scopes: ["read"] });

    expect(calls).toEqual([
      {
        command: "auth/role/update",
        args: { role_id: "custom", name: "Editors", scopes: ["read"] },
        options: { suppressGlobalError: true },
      },
    ]);
  });

  it.each(["server", "app"] as const)(
    "starts a sign-in with a challenge that returns to the %s",
    async (redirectTarget) => {
      const sendCommand = vi.fn().mockResolvedValue({});
      const api = new AccountApi(sendCommand, () => "test-device");

      await api.startAuthorization("oidc--1", "https://music.example.com/", {
        code_challenge: "the-challenge",
        redirect_target: redirectTarget,
      });

      expect(sendCommand).toHaveBeenCalledExactlyOnceWith(
        "auth/authorization_url",
        {
          provider_id: "oidc--1",
          return_url: "https://music.example.com/",
          code_challenge: "the-challenge",
          code_challenge_method: "S256",
          redirect_target: redirectTarget,
        },
      );
    },
  );

  it("starts a sign-in without a challenge", async () => {
    const sendCommand = vi.fn().mockResolvedValue({});
    const api = new AccountApi(sendCommand, () => "test-device");

    await api.startAuthorization("oidc--1", "http://192.168.1.2:8095/");

    expect(sendCommand).toHaveBeenCalledExactlyOnceWith(
      "auth/authorization_url",
      { provider_id: "oidc--1", return_url: "http://192.168.1.2:8095/" },
    );
  });

  it("starts a sign-in that links an account to the user", async () => {
    const sendCommand = vi.fn().mockResolvedValue({});
    const api = new AccountApi(sendCommand, () => "test-device");

    await api.startAuthorization("oidc--1", "https://music.example.com/", {
      code_challenge: "the-challenge",
      redirect_target: "server",
      purpose: "link",
    });

    expect(sendCommand.mock.calls[0][1]).toMatchObject({ purpose: "link" });
  });

  it("unlinks an account, leaving the reason of a refusal to its caller", async () => {
    const sendCommand = vi.fn().mockResolvedValue(null);
    const api = new AccountApi(sendCommand, () => "test-device");

    await api.unlinkIdentity("identity-1");

    expect(sendCommand).toHaveBeenCalledExactlyOnceWith(
      "auth/user/identity/unlink",
      { identity_id: "identity-1" },
      { suppressGlobalError: true },
    );
  });

  it("reads and unlinks the accounts of another user", async () => {
    const sendCommand = vi.fn().mockResolvedValue([]);
    const api = new AccountApi(sendCommand, () => "test-device");

    await api.getUserIdentities("user-1");
    await api.unlinkIdentity("identity-1", "user-1");

    expect(sendCommand.mock.calls.map((call) => call.slice(0, 2))).toEqual([
      ["auth/user/identities", { user_id: "user-1" }],
      [
        "auth/user/identity/unlink",
        { identity_id: "identity-1", user_id: "user-1" },
      ],
    ]);
  });

  it("manages the passkeys of the user, leaving the reason of a refusal to its caller", async () => {
    const sendCommand = vi.fn().mockResolvedValue(null);
    const api = new AccountApi(sendCommand, () => "test-device");
    const credential = { id: "credential-1" } as PasskeyRegistrationResponse;
    const quiet = { suppressGlobalError: true };

    await api.getPasskeys();
    await api.startPasskeyRegistration();
    await api.finishPasskeyRegistration("challenge-1", credential, "Laptop");
    await api.renamePasskey("credential-1", "Work");
    await api.deletePasskey("credential-1");

    expect(sendCommand.mock.calls).toEqual([
      ["auth/passkey/list", undefined],
      ["auth/passkey/register/options", undefined, quiet],
      [
        "auth/passkey/register/verify",
        { challenge_id: "challenge-1", credential, name: "Laptop" },
        quiet,
      ],
      [
        "auth/passkey/rename",
        { credential_id: "credential-1", name: "Work" },
        quiet,
      ],
      ["auth/passkey/delete", { credential_id: "credential-1" }, quiet],
    ]);
  });

  it("looks up and decides on the sign-in of a device, leaving the reason of a refusal to its caller", async () => {
    const sendCommand = vi.fn().mockResolvedValue(null);
    const api = new AccountApi(sendCommand, () => "test-device");
    const quiet = { suppressGlobalError: true };

    await api.getDeviceSignIn("RB4CSU66");
    await api.approveDeviceSignIn("RB4CSU66");
    await api.denyDeviceSignIn("RB4CSU66");

    expect(sendCommand.mock.calls).toEqual([
      ["auth/device/get", { user_code: "RB4CSU66" }, quiet],
      ["auth/device/approve", { user_code: "RB4CSU66" }, quiet],
      ["auth/device/deny", { user_code: "RB4CSU66" }, quiet],
    ]);
  });

  it("gets the addresses passkeys work on", async () => {
    const addresses = ["https://music.example.com:8443"];
    const sendCommand = vi.fn().mockResolvedValue(addresses);
    const api = new AccountApi(sendCommand, () => "test-device");

    await expect(api.getPasskeyAddresses()).resolves.toEqual(addresses);

    expect(sendCommand).toHaveBeenCalledExactlyOnceWith(
      "auth/passkey/addresses",
    );
  });

  it("signs in with a passkey, naming the device", async () => {
    const sendCommand = vi.fn().mockResolvedValue({});
    const api = new AccountApi(sendCommand, () => "test-device");
    const credential = { id: "credential-1" } as PasskeySignInResponse;
    const quiet = { suppressGlobalError: true };

    await api.startPasskeySignIn();
    await api.finishPasskeySignIn("challenge-1", credential);

    expect(sendCommand.mock.calls).toEqual([
      ["auth/passkey/login/options", undefined, quiet],
      [
        "auth/passkey/login/verify",
        {
          challenge_id: "challenge-1",
          credential,
          device_name: "test-device",
        },
        quiet,
      ],
    ]);
  });

  it("reads and removes the passkeys of another user", async () => {
    const sendCommand = vi.fn().mockResolvedValue([]);
    const api = new AccountApi(sendCommand, () => "test-device");

    await api.getPasskeys("user-1");
    await api.deletePasskey("credential-1", "user-1");

    expect(sendCommand.mock.calls.map((call) => call.slice(0, 2))).toEqual([
      ["auth/passkey/list", { user_id: "user-1" }],
      [
        "auth/passkey/delete",
        { credential_id: "credential-1", user_id: "user-1" },
      ],
    ]);
  });

  it("creates a user without a password", async () => {
    const sendCommand = vi.fn().mockResolvedValue({ user_id: "user-1" });
    const api = new AccountApi(sendCommand, () => "test-device");

    await api.createUser(
      "person",
      undefined,
      "user",
      undefined,
      "person@example.com",
    );

    const [command, args] = sendCommand.mock.calls[0];
    expect(command).toBe("auth/user/create");
    expect(JSON.parse(JSON.stringify(args))).toEqual({
      username: "person",
      role: "user",
      email: "person@example.com",
    });
  });

  it.each(["person@example.com", ""])(
    "sends the email address '%s' of a user, an empty one clears it",
    async (email) => {
      const sendCommand = vi.fn().mockResolvedValue({ user_id: "user-1" });
      const api = new AccountApi(sendCommand, () => "test-device");

      await api.updateUser("user-1", { email });

      expect(sendCommand.mock.calls[0].slice(0, 2)).toEqual([
        "auth/user/update",
        { user_id: "user-1", email },
      ]);
    },
  );

  it("preserves token creation response validation", async () => {
    const api = new AccountApi(
      async <Result>(): Promise<Result> => {
        return { success: false, token: "" } as Result;
      },
      () => "test-device",
    );

    await expect(api.createToken("app")).rejects.toThrow(
      "Failed to create token",
    );
  });
});
