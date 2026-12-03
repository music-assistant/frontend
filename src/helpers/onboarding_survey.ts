import type { User } from "@/plugins/api/interfaces";

/**
 * The onboarding survey: a one-time invitation, a few days after an account
 * was created, to tell us how getting started with Music Assistant went.
 */

/**
 * User preference holding the answer to the invitation. Its presence is the
 * whole answer: an account is invited once, whatever it answered.
 */
export const ONBOARDING_SURVEY_PREFERENCE = "surveys.onboarding";

/** Where the survey lives. */
export const ONBOARDING_SURVEY_URL = "https://usabi.li/do/bx0oirgcfglo/06pegf";

/** Whether the survey was opened, or its invitation closed without it. */
export type SurveyAction = "opened" | "dismissed";

/** The answer to the invitation, as stored on the account. */
export interface SurveyInteraction {
  date: string;
  action: SurveyAction;
}

/**
 * How old an account is when it is invited: old enough to have found its way
 * around, young enough to still remember getting started.
 */
const SURVEY_MIN_AGE_DAYS = 5;
const SURVEY_MAX_AGE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const SURVEY_MIN_AGE_MS = SURVEY_MIN_AGE_DAYS * DAY_MS;
const SURVEY_MAX_AGE_MS = SURVEY_MAX_AGE_DAYS * DAY_MS;

/**
 * Whether an account is due its invitation to the survey: it has not answered
 * it yet and is between five and thirty days old. A creation date that cannot
 * be read, or lies in the future, never is.
 */
export const shouldOfferOnboardingSurvey = (
  account: Pick<User, "created_at" | "preferences">,
  now = Date.now(),
): boolean => {
  if (account.preferences?.[ONBOARDING_SURVEY_PREFERENCE] != null) return false;
  const age = now - Date.parse(account.created_at);
  // an unreadable date (NaN) and a future one (negative) fail both bounds
  return age >= SURVEY_MIN_AGE_MS && age <= SURVEY_MAX_AGE_MS;
};

/** The survey's link, telling it which server version is answering. */
export const onboardingSurveyUrl = (serverVersion?: string): string => {
  const url = new URL(ONBOARDING_SURVEY_URL);
  if (serverVersion) url.searchParams.set("version", serverVersion);
  return url.toString();
};
