import { describe, expect, it } from "vitest";
import {
  ONBOARDING_SURVEY_PREFERENCE,
  ONBOARDING_SURVEY_URL,
  onboardingSurveyUrl,
  shouldOfferOnboardingSurvey,
  type SurveyInteraction,
} from "./onboarding_survey";

describe("offering the onboarding survey", () => {
  const NOW = Date.parse("2024-03-31T12:00:00Z");
  // well inside the window, so only the answer can keep the survey away
  const TEN_DAYS_OLD = "2024-03-21T12:00:00Z";

  it.each([
    ["just under five days old", "2024-03-26T12:00:01Z", false],
    ["exactly five days old", "2024-03-26T12:00:00Z", true],
    ["ten days old", TEN_DAYS_OLD, true],
    ["exactly thirty days old", "2024-03-01T12:00:00Z", true],
    ["just over thirty days old", "2024-03-01T11:59:59Z", false],
    ["created in the future", "2024-04-01T12:00:00Z", false],
  ])("offers it to an account %s: %s", (_case, createdAt, offered) => {
    expect(
      shouldOfferOnboardingSurvey(
        { created_at: createdAt, preferences: {} },
        NOW,
      ),
    ).toBe(offered);
  });

  it.each(["", "not a date", "2024-13-45"])(
    "never offers it over a creation date of %o",
    (createdAt) => {
      expect(
        shouldOfferOnboardingSurvey(
          { created_at: createdAt, preferences: {} },
          NOW,
        ),
      ).toBe(false);
    },
  );

  it.each<SurveyInteraction["action"]>(["opened", "dismissed"])(
    "never offers it again once it was %s",
    (action) => {
      const answer: SurveyInteraction = { date: TEN_DAYS_OLD, action };

      expect(
        shouldOfferOnboardingSurvey(
          {
            created_at: TEN_DAYS_OLD,
            preferences: { [ONBOARDING_SURVEY_PREFERENCE]: answer },
          },
          NOW,
        ),
      ).toBe(false);
    },
  );
});

describe("the onboarding survey's link", () => {
  it("leaves the version out when it is not known", () => {
    expect(onboardingSurveyUrl()).toBe(ONBOARDING_SURVEY_URL);
    expect(onboardingSurveyUrl("")).toBe(ONBOARDING_SURVEY_URL);
  });

  it("tells the survey which server version is answering", () => {
    const url = new URL(onboardingSurveyUrl("2.7.0"));

    expect(`${url.origin}${url.pathname}`).toBe(ONBOARDING_SURVEY_URL);
    expect(url.searchParams.get("version")).toBe("2.7.0");
  });

  it("encodes a version that needs it", () => {
    const link = onboardingSurveyUrl("2.8.0b1+dev &x=1");

    expect(link).toBe(
      `${ONBOARDING_SURVEY_URL}?version=2.8.0b1%2Bdev+%26x%3D1`,
    );
    expect(new URL(link).searchParams.get("version")).toBe("2.8.0b1+dev &x=1");
  });
});
