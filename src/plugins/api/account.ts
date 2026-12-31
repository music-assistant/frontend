import type { CommandOptions } from "./commandOptions";
import type {
  AuthExchangeResult,
  AuthorizationChallenge,
  AuthPolicy,
  AuthProvider,
  AuthToken,
  AuthorizationStart,
  DeviceSignInRequest,
  PasskeyInfo,
  PasskeyRegistration,
  PasskeyRegistrationResponse,
  PasskeySignIn,
  PasskeySignInResponse,
  PasskeySignInResult,
  Role,
  SignInOptions,
  User,
  UserIdentity,
} from "./interfaces";

type SendCommand = <Result>(
  command: string,
  args?: Record<string, unknown>,
  options?: CommandOptions,
) => Promise<Result>;

export class AccountApi {
  constructor(
    private readonly sendCommand: SendCommand,
    private readonly getDeviceName: () => string,
  ) {}

  public async getCurrentUserInfo(): Promise<User | null> {
    // Get current authenticated user information
    try {
      const result = await this.sendCommand<User>("auth/me");
      return result;
    } catch (error) {
      console.error("Failed to get current user info:", error);
      return null;
    }
  }

  public async getUserTokens(userId?: string): Promise<AuthToken[]> {
    // Get all tokens for current user or specific user (admin only)
    const args = userId ? { user_id: userId } : undefined;
    const tokens = await this.sendCommand<AuthToken[]>("auth/tokens", args);
    return tokens || [];
  }

  public async createToken(name: string, userId?: string): Promise<string> {
    // Create a new long-lived token for current user or specific user (admin only)
    const args: { name: string; user_id?: string } = { name };
    if (userId) args.user_id = userId;
    const result = await this.sendCommand<
      { success?: boolean; token: string } | string
    >("auth/token/create", args);

    if (typeof result === "string") {
      return result;
    }

    if (result.success === false) {
      throw new Error("Failed to create token");
    }

    if (!result.token) {
      throw new Error("Failed to create token");
    }

    return result.token;
  }

  public async revokeToken(tokenId: string): Promise<boolean> {
    // Revoke a token
    try {
      const result = await this.sendCommand<
        { success?: boolean } | boolean | null | undefined
      >("auth/token/revoke", {
        token_id: tokenId,
      });

      if (typeof result === "boolean") {
        return result;
      }

      if (
        result == null ||
        (typeof result === "object" && Object.keys(result).length === 0)
      ) {
        return true;
      }

      if (
        typeof result === "object" &&
        "success" in result &&
        result.success === false
      ) {
        return false;
      }

      if (
        typeof result === "object" &&
        "success" in result &&
        result.success === true
      ) {
        return true;
      }

      return true;
    } catch (error) {
      console.error("Error revoking token:", error);
      return false;
    }
  }

  /**
   * Get the accounts a user signs in with, next to a password.
   *
   * :param userId: The user, by default the current one.
   */
  public getUserIdentities(userId?: string): Promise<UserIdentity[]> {
    return this.sendCommand<UserIdentity[]>(
      "auth/user/identities",
      userId ? { user_id: userId } : undefined,
    );
  }

  /**
   * Unlink an account a user signs in with.
   *
   * :param identityId: The identity_id of the account.
   * :param userId: The user it is linked to, by default the current one.
   */
  public unlinkIdentity(identityId: string, userId?: string): Promise<void> {
    return this.sendCommand(
      "auth/user/identity/unlink",
      { identity_id: identityId, ...(userId && { user_id: userId }) },
      // callers show the reason the server gives; avoid a duplicate global toast
      { suppressGlobalError: true },
    );
  }

  /**
   * Get the passkeys of a user.
   *
   * :param userId: The user, by default the current one.
   */
  public getPasskeys(userId?: string): Promise<PasskeyInfo[]> {
    return this.sendCommand<PasskeyInfo[]>(
      "auth/passkey/list",
      userId ? { user_id: userId } : undefined,
    );
  }

  /** Start adding a passkey to the current user. */
  public startPasskeyRegistration(): Promise<PasskeyRegistration> {
    return this.sendCommand<PasskeyRegistration>(
      "auth/passkey/register/options",
      undefined,
      // callers show the reason the server gives; avoid a duplicate global toast
      { suppressGlobalError: true },
    );
  }

  /**
   * Add the passkey that the browser created to the current user.
   *
   * :param challengeId: The challenge_id of the registration.
   * :param credential: The created passkey.
   * :param name: The name to show for it, 1 to 64 characters.
   */
  public finishPasskeyRegistration(
    challengeId: string,
    credential: PasskeyRegistrationResponse,
    name: string,
  ): Promise<PasskeyInfo> {
    return this.sendCommand<PasskeyInfo>(
      "auth/passkey/register/verify",
      { challenge_id: challengeId, credential, name },
      { suppressGlobalError: true },
    );
  }

  /** Get the addresses that passkeys of this server work on, as origins. */
  public getPasskeyAddresses(): Promise<string[]> {
    return this.sendCommand<string[]>("auth/passkey/addresses");
  }

  /** Start signing in with a passkey. */
  public startPasskeySignIn(): Promise<PasskeySignIn> {
    return this.sendCommand<PasskeySignIn>(
      "auth/passkey/login/options",
      undefined,
      // callers show the reason the server gives; avoid a duplicate global toast
      { suppressGlobalError: true },
    );
  }

  /**
   * Complete a sign-in with the answer of a passkey.
   *
   * :param challengeId: The challenge_id of the sign-in.
   * :param credential: The answer of the passkey.
   */
  public finishPasskeySignIn(
    challengeId: string,
    credential: PasskeySignInResponse,
  ): Promise<PasskeySignInResult> {
    return this.sendCommand<PasskeySignInResult>(
      "auth/passkey/login/verify",
      {
        challenge_id: challengeId,
        credential,
        device_name: this.getDeviceName(),
      },
      { suppressGlobalError: true },
    );
  }

  /**
   * Rename a passkey of the current user.
   *
   * :param credentialId: The credential_id of the passkey.
   * :param name: The new name, 1 to 64 characters.
   */
  public renamePasskey(credentialId: string, name: string): Promise<void> {
    return this.sendCommand(
      "auth/passkey/rename",
      { credential_id: credentialId, name },
      { suppressGlobalError: true },
    );
  }

  /**
   * Remove a passkey of a user.
   *
   * :param credentialId: The credential_id of the passkey.
   * :param userId: The user it belongs to, by default the current one.
   */
  public deletePasskey(credentialId: string, userId?: string): Promise<void> {
    return this.sendCommand(
      "auth/passkey/delete",
      { credential_id: credentialId, ...(userId && { user_id: userId }) },
      { suppressGlobalError: true },
    );
  }

  /**
   * Get the sign-in of a device that waits for the current user to decide on it.
   *
   * :param userCode: The code the device shows.
   */
  public getDeviceSignIn(userCode: string): Promise<DeviceSignInRequest> {
    return this.sendCommand<DeviceSignInRequest>(
      "auth/device/get",
      { user_code: userCode },
      // callers show the reason the server gives; avoid a duplicate global toast
      { suppressGlobalError: true },
    );
  }

  /**
   * Sign in a device as the current user. This decision is final.
   *
   * :param userCode: The code the device shows.
   */
  public approveDeviceSignIn(userCode: string): Promise<void> {
    return this.sendCommand(
      "auth/device/approve",
      { user_code: userCode },
      { suppressGlobalError: true },
    );
  }

  /**
   * Refuse the sign-in of a device. This decision is final.
   *
   * :param userCode: The code the device shows.
   */
  public denyDeviceSignIn(userCode: string): Promise<void> {
    return this.sendCommand(
      "auth/device/deny",
      { user_code: userCode },
      { suppressGlobalError: true },
    );
  }

  public async getAuthProviders(): Promise<AuthProvider[]> {
    // Get list of available authentication providers
    return await this.sendCommand<AuthProvider[]>("auth/providers");
  }

  /**
   * Get the sign-in methods and what the login page does with them right now.
   *
   * :param options: How to send the command.
   */
  public getSignInOptions(options?: CommandOptions): Promise<SignInOptions> {
    return this.sendCommand<SignInOptions>(
      "auth/signin_methods",
      undefined,
      options,
    );
  }

  /**
   * Get the sign-in policy as an administrator set it.
   *
   * :param options: How to send the command.
   */
  public getAuthPolicy(options?: CommandOptions): Promise<AuthPolicy> {
    return this.sendCommand<AuthPolicy>("auth/policy", undefined, options);
  }

  /**
   * Set the sign-in policy, which always takes both values.
   *
   * :param passwordLoginEnabled: Let everyone sign in with a password.
   * :param autoLaunchProviderId: The provider_id of the sign-in method that the
   *     login page opens right away, null for none.
   */
  public updateAuthPolicy(
    passwordLoginEnabled: boolean,
    autoLaunchProviderId: string | null,
  ): Promise<AuthPolicy> {
    return this.sendCommand<AuthPolicy>(
      "auth/policy/update",
      {
        password_login_enabled: passwordLoginEnabled,
        auto_launch_provider_id: autoLaunchProviderId,
      },
      // callers show the reason the server gives; avoid a duplicate global toast
      { suppressGlobalError: true },
    );
  }

  /**
   * Start a sign-in with a provider that redirects the browser.
   *
   * :param providerId: The login provider to sign in with.
   * :param returnUrl: The URL to come back to after signing in.
   * :param challenge: The challenge of a sign-in that the app completes itself
   *     with exchangeAuthCode. Without it the return URL gets the login token.
   */
  public async startAuthorization(
    providerId: string,
    returnUrl: string,
    challenge?: AuthorizationChallenge,
  ): Promise<AuthorizationStart> {
    return await this.sendCommand<AuthorizationStart>(
      "auth/authorization_url",
      {
        provider_id: providerId,
        return_url: returnUrl,
        ...(challenge && { ...challenge, code_challenge_method: "S256" }),
      },
    );
  }

  /**
   * Complete a sign-in that was started with a challenge.
   *
   * :param state: The state of the sign-in.
   * :param code: The code it returned with.
   * :param codeVerifier: The code verifier of the challenge it started with.
   */
  public async exchangeAuthCode(
    state: string,
    code: string,
    codeVerifier: string,
  ): Promise<AuthExchangeResult> {
    return await this.sendCommand<AuthExchangeResult>("auth/exchange", {
      state,
      code,
      code_verifier: codeVerifier,
      device_name: this.getDeviceName(),
    });
  }

  public async logout(): Promise<boolean> {
    // Logout current user by revoking the current token
    const result = await this.sendCommand<{ success: boolean }>("auth/logout");
    return result.success;
  }

  // User management functions/commands (admin only)

  public async getAllUsers(): Promise<User[]> {
    // Get all users (admin only)
    const users = await this.sendCommand<User[]>("auth/users");
    return users;
  }

  public getRoles(options?: CommandOptions): Promise<Role[]> {
    // Get all user roles: the builtin roles first, then the custom roles by name
    return this.sendCommand<Role[]>("auth/roles", undefined, options);
  }

  public createRole(name: string, scopes: string[]): Promise<Role> {
    // Create a custom user role (admin only)
    return this.sendCommand(
      "auth/role/create",
      { name, scopes },
      // callers show the reason the server gives; avoid a duplicate global toast
      { suppressGlobalError: true },
    );
  }

  public updateRole(
    roleId: string,
    updates: { name?: string; scopes?: string[] },
  ): Promise<Role> {
    // Change the name and/or the scopes of a custom user role (admin only)
    return this.sendCommand(
      "auth/role/update",
      { role_id: roleId, ...updates },
      { suppressGlobalError: true },
    );
  }

  public deleteRole(roleId: string): Promise<void> {
    // Delete a custom user role that no user holds (admin only)
    return this.sendCommand(
      "auth/role/delete",
      { role_id: roleId },
      { suppressGlobalError: true },
    );
  }

  public async createUser(
    username: string,
    // left out for a user who only signs in at an identity provider
    password: string | undefined,
    role: string,
    displayName?: string,
    email?: string,
    playerFilter?: string[],
    options?: CommandOptions,
  ): Promise<User> {
    // Create a new user (admin only)
    try {
      const result = await this.sendCommand<
        { success?: boolean; user?: User } | User | null | undefined
      >(
        "auth/user/create",
        {
          username,
          password,
          role,
          display_name: displayName,
          email,
          player_filter: playerFilter,
        },
        options,
      );

      if (result == null) {
        throw new Error("Failed to create user");
      }

      if (typeof result === "object" && "user_id" in result) {
        return result as User;
      }

      if (
        typeof result === "object" &&
        "success" in result &&
        result.success === false
      ) {
        throw new Error("Failed to create user");
      }

      if (typeof result === "object" && "user" in result && result.user) {
        return result.user;
      }

      if (typeof result === "object" && "user_id" in result) {
        return result as User;
      }

      throw new Error("Failed to create user");
    } catch (error) {
      console.error("Error creating user:", error);
      throw error;
    }
  }

  public async updateUser(
    userId: string,
    updates: {
      username?: string;
      displayName?: string;
      email?: string;
      avatarUrl?: string;
      role?: string;
      password?: string;
      preferences?: Record<string, unknown>;
      player_filter?: string[];
    },
    options?: CommandOptions,
  ): Promise<User> {
    // Update user using unified update command
    try {
      const args: Record<string, unknown> = { user_id: userId };

      if (updates.username) args.username = updates.username;
      // an empty display name, email or avatar url clears it on the account
      if (updates.displayName !== undefined)
        args.display_name = updates.displayName;
      if (updates.email !== undefined) args.email = updates.email;
      if (updates.avatarUrl !== undefined) args.avatar_url = updates.avatarUrl;
      if (updates.role) args.role = updates.role;
      if (updates.password) args.password = updates.password;
      if (updates.preferences != undefined)
        args.preferences = updates.preferences;
      if (updates.player_filter != undefined)
        args.player_filter = updates.player_filter;

      const result = await this.sendCommand<
        { success?: boolean; user?: User } | User | null | undefined
      >("auth/user/update", args, options);

      if (result == null) {
        throw new Error("Failed to update user");
      }

      if (typeof result === "object" && "user_id" in result) {
        return result as User;
      }

      if (
        typeof result === "object" &&
        "success" in result &&
        result.success === false
      ) {
        throw new Error("Failed to update user");
      }

      if (typeof result === "object" && "user" in result && result.user) {
        return result.user;
      }

      if (typeof result === "object" && "user_id" in result) {
        return result as User;
      }

      throw new Error("Failed to update user");
    } catch (error) {
      console.error("Error updating user:", error);
      throw error;
    }
  }

  public async enableUser(userId: string): Promise<boolean> {
    // Enable user (admin only)
    try {
      const result = await this.sendCommand<
        { success?: boolean } | boolean | null | undefined
      >("auth/user/enable", {
        user_id: userId,
      });

      if (typeof result === "boolean") {
        return result;
      }

      if (
        result == null ||
        (typeof result === "object" && Object.keys(result).length === 0)
      ) {
        return true;
      }

      if (
        typeof result === "object" &&
        "success" in result &&
        result.success === false
      ) {
        return false;
      }

      return true;
    } catch (error) {
      console.error("Error enabling user:", error);
      return false;
    }
  }

  public async deleteUser(userId: string): Promise<boolean> {
    // Delete user (admin only)
    try {
      const result = await this.sendCommand<
        { success?: boolean } | boolean | null | undefined
      >("auth/user/delete", {
        user_id: userId,
      });

      if (typeof result === "boolean") {
        return result;
      }

      if (
        result == null ||
        (typeof result === "object" && Object.keys(result).length === 0)
      ) {
        return true;
      }

      if (
        typeof result === "object" &&
        "success" in result &&
        result.success === false
      ) {
        return false;
      }

      return true;
    } catch (error) {
      console.error("Error deleting user:", error);
      return false;
    }
  }

  public async disableUser(userId: string): Promise<boolean> {
    // Disable user (admin only)
    try {
      const result = await this.sendCommand<
        { success?: boolean } | boolean | null | undefined
      >("auth/user/disable", {
        user_id: userId,
      });

      if (typeof result === "boolean") {
        return result;
      }

      if (
        result == null ||
        (typeof result === "object" && Object.keys(result).length === 0)
      ) {
        return true;
      }

      if (
        typeof result === "object" &&
        "success" in result &&
        result.success === false
      ) {
        return false;
      }

      return true;
    } catch (error) {
      console.error("Error disabling user:", error);
      return false;
    }
  }
}
