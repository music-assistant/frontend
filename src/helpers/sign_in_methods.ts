import {
  type AuthProvider,
  AuthProviderType,
  type User,
} from "@/plugins/api/interfaces";
import { canonicalizeLocale, i18n } from "@/plugins/i18n";

/** The entry of User.login_methods for a password. */
export const PASSWORD_LOGIN_METHOD = "password";

/** The provider_id of signing in with a passkey, also in User.login_methods. */
export const PASSKEY_LOGIN_METHOD = "passkey";

/**
 * The sign-in methods of identity providers. These find a user by its email
 * address at the first sign-in, which a password and Home Assistant don't.
 *
 * @param methods - The sign-in methods the server listed.
 */
export const identityProviderMethods = (
  methods: readonly AuthProvider[],
): AuthProvider[] =>
  methods.filter(
    ({ provider_type }) =>
      provider_type !== AuthProviderType.BUILTIN &&
      provider_type !== AuthProviderType.HOME_ASSISTANT,
  );

/**
 * The names of sign-in methods as a choice, such as "A, B or C".
 *
 * @param methods - The sign-in methods to name.
 */
export const formatMethodChoice = (methods: readonly AuthProvider[]): string =>
  new Intl.ListFormat(canonicalizeLocale(i18n.global.locale.value), {
    type: "disjunction",
  }).format(methods.map((method) => method.name ?? method.provider_id));

/**
 * The names of what a user signs in with next to a password, without the
 * sign-in methods the server no longer lists.
 *
 * @param user - The user, as the server listed it.
 * @param methods - The sign-in methods the server listed.
 */
export const linkedMethodNames = (
  user: User,
  methods: readonly AuthProvider[],
): string[] =>
  (user.login_methods ?? []).flatMap((methodId) => {
    const name =
      methods.find(({ provider_id }) => provider_id === methodId)?.name ??
      unlistedMethodName(methodId);
    return name ? [name] : [];
  });

/**
 * Whether a sign-in at an identity provider can only find the user by its
 * email address: nothing signs the user in right now.
 */
export const onlyFoundByEmail = (user: User): boolean =>
  !!user.email && user.login_methods?.length === 0;

function unlistedMethodName(methodId: string): string | undefined {
  // the Home Assistant app signs its accounts in without a listed method
  if (methodId === AuthProviderType.HOME_ASSISTANT) {
    return i18n.global.t("settings.home_assistant.title");
  }
  // no auth provider, so only the login page gets it listed
  if (methodId === PASSKEY_LOGIN_METHOD) return i18n.global.t("auth.passkey");
  return undefined;
}
