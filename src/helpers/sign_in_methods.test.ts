import {
  formatMethodChoice,
  identityProviderMethods,
  linkedMethodNames,
  onlyFoundByEmail,
} from "@/helpers/sign_in_methods";
import { AuthProviderType } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { describe, expect, it } from "vitest";
import {
  exampleId,
  familyId,
  homeAssistantMethod,
  passwordMethod,
} from "../../tests/fixtures/sign_in_methods";
import { user } from "../../tests/fixtures/user";

const methods = [passwordMethod, homeAssistantMethod, exampleId, familyId];

describe("identityProviderMethods", () => {
  it("leaves out the password and Home Assistant", () => {
    expect(identityProviderMethods(methods)).toEqual([exampleId, familyId]);
  });

  it("keeps a type of identity provider the app does not know", () => {
    const other = { ...exampleId, provider_type: "other" as AuthProviderType };

    expect(identityProviderMethods([passwordMethod, other])).toEqual([other]);
  });
});

describe("formatMethodChoice", () => {
  it("names the methods as a choice", () => {
    expect(formatMethodChoice([exampleId])).toBe("Example ID");
    expect(formatMethodChoice([exampleId, familyId])).toBe(
      "Example ID or Family ID",
    );
  });
});

describe("linkedMethodNames", () => {
  it("names the methods the user signs in with, without the password", () => {
    const login_methods = ["password", "homeassistant", "oidc--one"];

    expect(linkedMethodNames(user({ login_methods }), methods)).toEqual([
      "Home Assistant",
      "Example ID",
    ]);
  });

  it("names Home Assistant when the server lists no method for it", () => {
    const login_methods = ["homeassistant"];

    expect(
      linkedMethodNames(user({ login_methods }), [passwordMethod, exampleId]),
    ).toEqual([i18n.global.t("settings.home_assistant.title")]);
  });

  it("names a passkey, which the server lists on the login page only", () => {
    const login_methods = ["password", "passkey"];

    expect(linkedMethodNames(user({ login_methods }), methods)).toEqual([
      "Passkey",
    ]);
  });

  it("leaves out a method the server no longer lists", () => {
    expect(
      linkedMethodNames(user({ login_methods: ["oidc--gone"] }), methods),
    ).toEqual([]);
  });

  it("finds none when the server does not send them", () => {
    expect(linkedMethodNames(user(), methods)).toEqual([]);
  });
});

describe("onlyFoundByEmail", () => {
  const email = "person@example.com";

  it.each([
    ["an email address and nothing to sign in with", email, [], true],
    ["a way to sign in", email, ["password"], false],
    ["no email address", null, [], false],
    ["login methods the server does not send", email, undefined, false],
  ])("reads a user with %s", (_, address, login_methods, expected) => {
    expect(onlyFoundByEmail(user({ email: address, login_methods }))).toBe(
      expected,
    );
  });
});
