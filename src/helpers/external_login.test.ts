import {
  canReturnExternalLogin,
  dropPendingExternalLogin,
  dropRemoteSignIn,
  getExternalLoginReturnPath,
  keepReturnedLink,
  listenForExternalLogin,
  type PendingExternalLogin,
  savePendingExternalLogin,
  saveRemoteSignIn,
  takeExternalLogin,
  takeExternalLoginReturn,
  takeRemoteSignIn,
  takeReturnedLink,
} from "./external_login";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const STATE = "w.0123456789abcdefghijABCDEFGHIJ";
const KEY = `ma.external_login.${STATE}`;
const NOW = Date.now();

function pending(
  overrides: Partial<PendingExternalLogin> = {},
): PendingExternalLogin {
  return {
    verifier: "v".repeat(43),
    remoteId: "ABCDEFGH1234512345ABCDEFGH",
    returnPath: "/stable/",
    createdAt: NOW,
    ...overrides,
  };
}

function setLocation(path: string, origin = "http://localhost:3000") {
  // setURL, as replaceState can not change the origin
  (
    window as unknown as { happyDOM: { setURL(url: string): void } }
  ).happyDOM.setURL(`${origin}${path}`);
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  setLocation("/");
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("canReturnExternalLogin", () => {
  it("only allows the origin of the callback page", () => {
    expect(canReturnExternalLogin()).toBe(false);

    setLocation("/stable/", "https://app.music-assistant.io");

    expect(canReturnExternalLogin()).toBe(true);
  });
});

describe("savePendingExternalLogin", () => {
  it("keeps the sign-in in this tab with a localStorage mirror", () => {
    savePendingExternalLogin(STATE, pending());

    expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual(pending());
    expect(localStorage.getItem(KEY)).toBe(sessionStorage.getItem(KEY));
  });

  it("drops expired sign-ins", () => {
    const expired = "ma.external_login.w.expired";
    localStorage.setItem(
      expired,
      JSON.stringify(pending({ createdAt: Date.now() - 11 * 60 * 1000 })),
    );

    savePendingExternalLogin(STATE, pending());

    expect(localStorage.getItem(expired)).toBeNull();
  });
});

describe("dropPendingExternalLogin", () => {
  it("forgets that sign-in only", () => {
    const other = "w.other";
    savePendingExternalLogin(STATE, pending());
    savePendingExternalLogin(other, pending());

    dropPendingExternalLogin(STATE);

    expect(sessionStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(sessionStorage.getItem(`ma.external_login.${other}`)).not.toBeNull();
    expect(localStorage.getItem(`ma.external_login.${other}`)).not.toBeNull();
  });
});

describe("takeExternalLogin", () => {
  const answer = {
    state: STATE,
    code: "the-code",
    error: null,
    error_description: null,
  };

  it("returns an answer with its pending sign-in, once", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    savePendingExternalLogin(STATE, pending());

    expect(takeExternalLogin(answer)).toEqual({
      state: STATE,
      pending: pending(),
      code: "the-code",
    });
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(takeExternalLogin(answer)).toBeNull();
  });

  it("leaves the address of the page alone", () => {
    savePendingExternalLogin(STATE, pending());
    setLocation("/?code=another&state=w.another");

    takeExternalLogin(answer);

    expect(window.location.search).toBe("?code=another&state=w.another");
  });
});

describe("getExternalLoginReturnPath", () => {
  it("returns the same-origin path without callback parameters", () => {
    setLocation("/stable/?remote=1&code=x&state=y#/settings");

    expect(getExternalLoginReturnPath()).toBe("/stable/?remote=1#/settings");
  });
});

describe("takeExternalLoginReturn", () => {
  it("returns the code with its pending sign-in, once", () => {
    savePendingExternalLogin(STATE, pending());
    setLocation(`/stable/?remote=1&code=the-code&state=${STATE}#/home`);

    expect(takeExternalLoginReturn()).toEqual({
      state: STATE,
      pending: pending(),
      code: "the-code",
    });
    expect(window.location.href).toBe(
      "http://localhost:3000/stable/?remote=1#/home",
    );
    expect(sessionStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();

    setLocation(`/stable/?code=the-code&state=${STATE}`);
    expect(takeExternalLoginReturn()).toBeNull();
  });

  it("returns why a sign-in was refused", () => {
    savePendingExternalLogin(STATE, pending());
    setLocation(
      `/?error=access_denied&error_description=Not+allowed&state=${STATE}`,
    );

    expect(takeExternalLoginReturn()).toEqual({
      state: STATE,
      pending: pending(),
      error: "access_denied",
      errorDescription: "Not allowed",
    });
    expect(window.location.search).toBe("");
  });

  it("leaves out the description of a refusal that has none", () => {
    savePendingExternalLogin(STATE, pending());
    setLocation(`/?error=access_denied&state=${STATE}`);

    expect(takeExternalLoginReturn()).toEqual({
      state: STATE,
      pending: pending(),
      error: "access_denied",
    });
  });

  it("returns a sign-in on a direct connection, which has no remote ID", () => {
    savePendingExternalLogin(STATE, pending({ remoteId: undefined }));
    setLocation(`/?code=the-code&state=${STATE}`);

    const result = takeExternalLoginReturn();

    expect(result).toMatchObject({ code: "the-code" });
    expect(result!.pending.remoteId).toBeUndefined();
  });

  it("uses the localStorage mirror for a sign-in from another tab", () => {
    localStorage.setItem(KEY, JSON.stringify(pending()));
    setLocation(`/?code=the-code&state=${STATE}`);

    expect(takeExternalLoginReturn()).toMatchObject({ code: "the-code" });
  });

  it("drops a state this browser didn't start, and strips its code", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    setLocation(`/?code=attacker-code&state=${STATE}`);

    expect(takeExternalLoginReturn()).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("drops an expired sign-in", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    savePendingExternalLogin(
      STATE,
      pending({ createdAt: Date.now() - 11 * 60 * 1000 }),
    );
    setLocation(`/?code=the-code&state=${STATE}`);

    expect(takeExternalLoginReturn()).toBeNull();
  });

  it("leaves a URL without state alone", () => {
    setLocation("/?code=legacy-token");

    expect(takeExternalLoginReturn()).toBeNull();
    expect(window.location.search).toBe("?code=legacy-token");
  });
});

describe("takeReturnedLink", () => {
  it("returns the link that was kept, once", () => {
    const result = {
      state: STATE,
      pending: pending({ purpose: "link" }),
      code: "the-code",
    };
    keepReturnedLink(result);

    expect(takeReturnedLink()).toEqual(result);
    expect(takeReturnedLink()).toBeNull();
  });
});

describe("takeRemoteSignIn", () => {
  const remoteId = "ABCDEFGH1234512345ABCDEFGH";

  it("gives the remote ID of the sign-in once", () => {
    saveRemoteSignIn(remoteId);

    expect(takeRemoteSignIn()).toBe(remoteId);
    expect(takeRemoteSignIn()).toBeNull();
  });

  it("gives nothing after ten minutes", () => {
    vi.useFakeTimers();
    saveRemoteSignIn(remoteId);

    vi.advanceTimersByTime(10 * 60 * 1000 + 1);

    expect(takeRemoteSignIn()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("gives nothing for a sign-in that was dropped", () => {
    saveRemoteSignIn(remoteId);

    dropRemoteSignIn();

    expect(takeRemoteSignIn()).toBeNull();
  });

  it("keeps the remote ID to this tab", () => {
    saveRemoteSignIn(remoteId);

    expect(localStorage.length).toBe(0);
  });
});

describe("listenForExternalLogin", () => {
  async function postFromCallbackPage(message: object) {
    const page = new BroadcastChannel("ma-external-login");
    const replies: unknown[] = [];
    page.onmessage = (event) => replies.push(event.data);
    page.postMessage(message);
    // BroadcastChannel delivers asynchronously, in both directions
    await new Promise((resolve) => setTimeout(resolve, 50));
    page.close();
    return replies;
  }

  it("takes and acknowledges a sign-in this tab started", async () => {
    savePendingExternalLogin(STATE, pending());
    const onResult = vi.fn();
    const stop = listenForExternalLogin(onResult);

    const replies = await postFromCallbackPage({
      type: "ma-external-login",
      state: STATE,
      code: "the-code",
    });
    stop();

    expect(replies).toEqual([{ type: "ack", state: STATE }]);
    expect(onResult).toHaveBeenCalledWith({
      state: STATE,
      pending: pending(),
      code: "the-code",
    });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("ignores a sign-in that only the localStorage mirror knows", async () => {
    localStorage.setItem(KEY, JSON.stringify(pending()));
    const onResult = vi.fn();
    const stop = listenForExternalLogin(onResult);

    const replies = await postFromCallbackPage({
      type: "ma-external-login",
      state: STATE,
      code: "the-code",
    });
    stop();

    expect(replies).toEqual([]);
    expect(onResult).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });
});
