import {
  type AuthProvider,
  AuthProviderType,
  type SignInMethod,
} from "@/plugins/api/interfaces";

/** The sign-in methods as the server lists them in auth/providers. */
export const passwordMethod: AuthProvider = {
  provider_id: "builtin",
  provider_type: AuthProviderType.BUILTIN,
  requires_redirect: false,
};

export const homeAssistantMethod: AuthProvider = {
  provider_id: "homeassistant",
  provider_type: AuthProviderType.HOME_ASSISTANT,
  requires_redirect: true,
  name: "Home Assistant",
};

export const exampleId: AuthProvider = {
  provider_id: "oidc--one",
  provider_type: AuthProviderType.OIDC,
  requires_redirect: true,
  name: "Example ID",
};

export const familyId: AuthProvider = {
  ...exampleId,
  provider_id: "oidc--two",
  name: "Family ID",
};

/** A method as auth/signin_methods lists it, by default one that uses the browser. */
export const signInMethod = (
  overrides: Partial<SignInMethod> = {},
): SignInMethod => ({
  provider_id: "oidc--one",
  provider_type: AuthProviderType.OIDC,
  name: "Example ID",
  icon: "mdi-login",
  requires_redirect: true,
  available: true,
  unavailable_reason: null,
  supports_remote_app: true,
  ...overrides,
});

/** Signing in with a passkey, as auth/signin_methods lists it. */
export const passkeyMethod = signInMethod({
  provider_id: "passkey",
  provider_type: "passkey",
  name: "Passkey",
  icon: "mdi-fingerprint",
  requires_redirect: false,
  supports_remote_app: false,
});
