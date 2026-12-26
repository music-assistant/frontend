import { $t, i18n } from "@/plugins/i18n";

/**
 * Return why a sign-in with an identity provider failed, in the language of the user.
 *
 * :param key: The key the server gives the reason, if any.
 * :param reason: The reason in English, for a key without a translation.
 */
export function getSignInErrorText(
  key: string | undefined,
  reason: string | undefined,
): string | undefined {
  const translationKey = `login.sign_in_errors.${key}`;
  // English holds every key, other languages fall back to it
  return i18n.global.te(translationKey, "en") ? $t(translationKey) : reason;
}
