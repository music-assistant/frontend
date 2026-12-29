import {
  getRefusedSignInText,
  getSignInErrorText,
} from "@/helpers/sign_in_errors";
import { i18n } from "@/plugins/i18n";
import { afterEach, describe, expect, it } from "vitest";

describe("getSignInErrorText", () => {
  afterEach(() => {
    i18n.global.locale.value = "en";
  });

  it("translates a key it knows", () => {
    i18n.global.setLocaleMessage("nl", {
      login: { sign_in_errors: { idp_refused: "Geweigerd." } },
    } as never);
    i18n.global.locale.value = "nl" as never;

    expect(getSignInErrorText("idp_refused", "Refused")).toBe("Geweigerd.");
  });

  it("shows a known key in English in a language without it", () => {
    i18n.global.setLocaleMessage("nl", {} as never);
    i18n.global.locale.value = "nl" as never;

    expect(getSignInErrorText("idp_refused", "Refused")).toBe(
      "The sign-in was cancelled or refused at the identity provider.",
    );
  });

  it.each(["access_denied", undefined])(
    "shows the reason as it is for the key %s",
    (key) => {
      expect(getSignInErrorText(key, "Ask {admin} | me@example.com")).toBe(
        "Ask {admin} | me@example.com",
      );
    },
  );
});

describe("getRefusedSignInText", () => {
  it.each([
    {
      reason: "the text of a key it knows",
      refusal: { error: "sign_in_expired", errorDescription: "Expired" },
      text: "This sign-in has expired or was already used. Please sign in again.",
    },
    {
      reason: "the description of any other key",
      refusal: { error: "access_denied", errorDescription: "Not allowed" },
      text: "Not allowed",
    },
    {
      reason: "a sentence without a description",
      refusal: { error: "access_denied" },
      text: "The sign-in was cancelled or refused at the identity provider.",
    },
  ])("returns $reason", ({ refusal, text }) => {
    expect(getRefusedSignInText(refusal)).toBe(text);
  });
});
