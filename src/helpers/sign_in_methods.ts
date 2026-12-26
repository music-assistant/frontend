import {
  type AuthProvider,
  AuthProviderType,
  type User,
} from "@/plugins/api/interfaces";
import { canonicalizeLocale, i18n } from "@/plugins/i18n";

/** The entry of User.login_methods for a password. */
export const PASSWORD_LOGIN_METHOD = "password";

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
 * The sign-in methods a user signs in with next to a password, without the ones
 * the server no longer lists.
 *
 * @param user - The user, as the server listed it.
 * @param methods - The sign-in methods the server listed.
 */
export const linkedMethods = (
  user: User,
  methods: readonly AuthProvider[],
): AuthProvider[] =>
  methods.filter(
    ({ name, provider_id }) =>
      name && user.login_methods?.includes(provider_id),
  );

/** Whether the user waits for its first sign-in at an identity provider. */
export const awaitsFirstSignIn = (user: User): boolean =>
  !!user.email && user.login_methods?.length === 0;
