import { type AuthProvider, AuthProviderType } from "@/plugins/api/interfaces";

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
