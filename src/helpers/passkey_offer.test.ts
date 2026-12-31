import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { declinePasskeyOffer, isPasskeyOfferDeclined } from "./passkey_offer";

const STORAGE_KEY = "ma_passkey_offer_declined";

describe("turning down the offer to add a passkey", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("is remembered for that user on that server only", () => {
    expect(isPasskeyOfferDeclined("server-a", "user-1")).toBe(false);

    declinePasskeyOffer("server-a", "user-1");

    expect(isPasskeyOfferDeclined("server-a", "user-1")).toBe(true);
    expect(isPasskeyOfferDeclined("server-a", "user-2")).toBe(false);
    expect(isPasskeyOfferDeclined("server-b", "user-1")).toBe(false);
  });

  it("keeps what was remembered before, each once", () => {
    declinePasskeyOffer("server-a", "user-1");
    declinePasskeyOffer("server-b", "user-2");
    declinePasskeyOffer("server-a", "user-1");

    expect(isPasskeyOfferDeclined("server-a", "user-1")).toBe(true);
    expect(isPasskeyOfferDeclined("server-b", "user-2")).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toHaveLength(2);
  });

  it.each(["not json", "null", "{}", '"server-a/user-1"'])(
    "starts over from a stored value of %s",
    (stored) => {
      localStorage.setItem(STORAGE_KEY, stored);
      expect(isPasskeyOfferDeclined("server-a", "user-1")).toBe(false);

      declinePasskeyOffer("server-a", "user-1");

      expect(isPasskeyOfferDeclined("server-a", "user-1")).toBe(true);
    },
  );
});
