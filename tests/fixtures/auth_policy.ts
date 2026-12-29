import type { AuthPolicy } from "@/plugins/api/interfaces";

/** The sign-in policy of a server, on which passwords can be turned off. */
export const authPolicy = (
  overrides: Partial<AuthPolicy> = {},
): AuthPolicy => ({
  password_login_enabled: true,
  auto_launch_provider_id: null,
  can_disable_password_login: true,
  cannot_disable_reason: null,
  ...overrides,
});

/** What the policy says while no administrator can sign in without a password. */
export const withoutLinkedAdmin = {
  can_disable_password_login: false,
  cannot_disable_reason: "policy_no_admin_identity",
} satisfies Partial<AuthPolicy>;
