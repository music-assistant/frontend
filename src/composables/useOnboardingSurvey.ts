import { setUserPreference } from "@/composables/userPreferences";
import { isAdminTrack } from "@/helpers/onboarding_access";
import {
  ONBOARDING_SURVEY_PREFERENCE,
  onboardingSurveyUrl,
  shouldOfferOnboardingSurvey,
  type SurveyAction,
  type SurveyInteraction,
} from "@/helpers/onboarding_survey";
import { openLinkInNewTab } from "@/helpers/utils";
import { api } from "@/plugins/api";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { toast } from "vue-sonner";

/** One invitation on screen at a time, however often the app initialises. */
const ONBOARDING_SURVEY_TOAST_ID = "onboarding-survey";

/**
 * Invite the admin to the onboarding survey when their account is due it,
 * and remember on the account whether they opened it or closed the invitation.
 */
export function offerOnboardingSurvey(): void {
  if (!isAdminTrack()) return;
  const account = store.currentUser;
  if (!account || !shouldOfferOnboardingSurvey(account)) return;

  // the toast can still be closed while it leaves after its action: the first
  // answer is the one that counts
  let answered = false;
  const answer = (action: SurveyAction) => {
    if (answered) return;
    answered = true;
    recordSurveyAnswer(action);
  };

  toast($t("onboarding.survey_title"), {
    id: ONBOARDING_SURVEY_TOAST_ID,
    description: $t("onboarding.survey_description"),
    duration: Infinity,
    action: {
      label: $t("onboarding.survey_action"),
      onClick: () => {
        openLinkInNewTab(
          onboardingSurveyUrl(api.serverInfo.value?.server_version),
        );
        answer("opened");
      },
    },
    onDismiss: () => answer("dismissed"),
  });
}

function recordSurveyAnswer(action: SurveyAction): void {
  const interaction: SurveyInteraction = {
    date: new Date().toISOString(),
    action,
  };
  void setUserPreference(ONBOARDING_SURVEY_PREFERENCE, interaction);
}
