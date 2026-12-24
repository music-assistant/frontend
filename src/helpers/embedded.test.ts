import { afterEach, describe, expect, it, vi } from "vitest";
import {
  claimHomeAssistantMainWindow,
  HA_MAIN_WINDOW_NAME,
  releaseHomeAssistantMainWindow,
} from "./embedded";

function frameInHost(): void {
  vi.spyOn(window, "top", "get").mockReturnValue({} as Window);
}

describe("Home Assistant main window name", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.name = "";
  });

  it("names a framed window as Home Assistant's main window", () => {
    frameInHost();

    claimHomeAssistantMainWindow();

    expect(window.name).toBe(HA_MAIN_WINDOW_NAME);
  });

  it("leaves a top-level window's name alone", () => {
    window.name = "own-name";

    claimHomeAssistantMainWindow();

    expect(window.name).toBe("own-name");
  });

  it("drops the name a sign-in left behind", () => {
    window.name = HA_MAIN_WINDOW_NAME;

    releaseHomeAssistantMainWindow();

    expect(window.name).toBe("");
  });

  it("keeps any other window name", () => {
    window.name = "own-name";

    releaseHomeAssistantMainWindow();

    expect(window.name).toBe("own-name");
  });
});
