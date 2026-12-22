import { describe, expect, it } from "vitest";
import { AudioChannel } from "@/plugins/api/interfaces";
import {
  apoExportName,
  apoImportChannel,
  channelsForLayout,
  channelsIncludingStored,
  layoutHasLfe,
  speakersForLayout,
} from "@/helpers/dspChannels";

describe("channelsForLayout", () => {
  it("keeps stereo on All, Left and Right", () => {
    expect(channelsForLayout("off")).toEqual([
      AudioChannel.ALL,
      AudioChannel.FL,
      AudioChannel.FR,
    ]);
  });

  it("adds the back pair on 4.0 and leaves centre out", () => {
    expect(speakersForLayout("4.0")).toEqual([
      AudioChannel.FL,
      AudioChannel.FR,
      AudioChannel.BL,
      AudioChannel.BR,
    ]);
    expect(layoutHasLfe("4.0")).toBe(false);
  });

  it("adds centre and LFE on 5.1, then the sides on 7.1", () => {
    expect(speakersForLayout("5.1")).toContain(AudioChannel.FC);
    expect(speakersForLayout("5.1")).not.toContain(AudioChannel.SL);
    expect(speakersForLayout("7.1")).toContain(AudioChannel.SL);
    expect(layoutHasLfe("5.1")).toBe(true);
  });

  it("maps a combined-set 2.1 layout to Left, Right and LFE", () => {
    expect(speakersForLayout("2.1")).toEqual([
      AudioChannel.FL,
      AudioChannel.FR,
      AudioChannel.LFE,
    ]);
  });
});

describe("channelsIncludingStored", () => {
  it("keeps a stored centre selectable after the layout shrinks to stereo", () => {
    expect(
      channelsIncludingStored(channelsForLayout("off"), [AudioChannel.FC]),
    ).toEqual([
      AudioChannel.ALL,
      AudioChannel.FL,
      AudioChannel.FR,
      AudioChannel.FC,
    ]);
  });
});

describe("APO channel names", () => {
  it("exports Left and Right as L and R", () => {
    expect(apoExportName(AudioChannel.FL)).toBe("L");
    expect(apoExportName(AudioChannel.FR)).toBe("R");
    expect(apoExportName(AudioChannel.FC)).toBe("C");
  });

  it("imports APO and FLAC names", () => {
    expect(apoImportChannel("L")).toBe(AudioChannel.FL);
    expect(apoImportChannel("SUB")).toBe(AudioChannel.LFE);
    expect(apoImportChannel("BL")).toBe(AudioChannel.BL);
  });

  it("imports the numbered APO channels between Left and the sides", () => {
    expect(apoImportChannel("3")).toBe(AudioChannel.FC);
    expect(apoImportChannel("4")).toBe(AudioChannel.LFE);
    expect(apoImportChannel("5")).toBe(AudioChannel.BL);
  });
});
