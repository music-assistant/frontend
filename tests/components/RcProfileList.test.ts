import RcProfileList from "@/components/room-correction/RcProfileList.vue";
import type { RoomCorrectionProfile } from "@/composables/room-correction/types";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock } = vi.hoisted(() => ({
  apiMock: { isRemoteConnection: { value: false } },
}));
vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));

const passthroughStub = { template: "<div><slot /></div>" };

const profile = (
  profileId: string,
  equalizerApo: boolean,
  recordingsKept = false,
  virtualBass = false,
): RoomCorrectionProfile => ({
  profile_id: profileId,
  name: profileId,
  created_at: 0,
  session_id: "session-1",
  variant: "parametric",
  sound: { preset: "neutral", bass_db: 0, treble_db: 0 },
  options: { virtual_bass: virtualBass },
  equalizer_apo: equalizerApo,
  recordings_kept: recordingsKept,
});

function mountList(
  equalizerApo: boolean,
  recordingsKept = false,
  virtualBass = false,
  unavailable = false,
) {
  return mount(RcProfileList, {
    props: {
      profiles: [profile("sofa", equalizerApo, recordingsKept, virtualBass)],
      activeId: undefined,
      unavailable,
    },
    global: {
      plugins: [i18n],
      stubs: {
        DropdownMenu: passthroughStub,
        DropdownMenuContent: passthroughStub,
        DropdownMenuTrigger: true,
        DropdownMenuItem: {
          template: '<button data-testid="menu-item"><slot /></button>',
        },
      },
    },
  });
}

function menuOf(
  equalizerApo: boolean,
  recordingsKept = false,
  virtualBass = false,
): string[] {
  return mountList(equalizerApo, recordingsKept, virtualBass)
    .findAll('[data-testid="menu-item"]')
    .map((item) => item.text());
}

describe("RcProfileList", () => {
  beforeEach(() => {
    apiMock.isRemoteConnection.value = false;
  });

  it("offers the Equalizer APO file of a profile that has one", () => {
    expect(menuOf(true)).toEqual([
      "Adjust",
      "Rename",
      "Download the correction (WAV)",
      "Download for Equalizer APO",
      "Delete",
    ]);
  });

  it("offers only the impulse response of a profile without one", () => {
    expect(menuOf(false)).toEqual([
      "Adjust",
      "Rename",
      "Download the correction (WAV)",
      "Delete",
    ]);
  });

  it("offers the recordings of a measurement that kept them", () => {
    expect(menuOf(false, true)).toEqual([
      "Adjust",
      "Rename",
      "Download the correction (WAV)",
      "Download recordings",
      "Delete",
    ]);
  });

  it("tells beside each file of a correction that it lacks virtual bass", () => {
    expect(menuOf(true, true, true)).toEqual([
      "Adjust",
      "Rename",
      "Download the correction (WAV) Without virtual bass",
      "Download for Equalizer APO Without virtual bass",
      "Download recordings",
      "Delete",
    ]);
  });

  it("offers no downloads over a remote connection", () => {
    apiMock.isRemoteConnection.value = true;

    expect(menuOf(true, true)).toEqual(["Adjust", "Rename", "Delete"]);
  });

  it("offers no adjusting while the player cannot play a correction", () => {
    const adjust = (unavailable: boolean) =>
      mountList(false, false, false, unavailable).get(
        '[data-testid="menu-item"]',
      );

    expect(adjust(false).attributes("disabled")).toBeUndefined();
    expect(adjust(true).attributes("disabled")).toBeDefined();
  });

  it("marks the selected correction as not active while the player cannot play it", () => {
    const marks = (unavailable: boolean) =>
      mount(RcProfileList, {
        props: {
          profiles: [profile("sofa", false), profile("desk", false)],
          activeId: "sofa",
          unavailable,
        },
        global: { plugins: [i18n], stubs: { DropdownMenu: true } },
      })
        .findAll('[data-slot="radio-group-item"]')
        .map((radio) => [
          radio.attributes("value"),
          radio.element.parentElement
            ?.querySelector('[data-slot="badge"]')
            ?.textContent?.trim() ?? null,
        ]);

    expect(marks(true)).toEqual([
      ["off", null],
      ["sofa", "Not active"],
      ["desk", null],
    ]);
    expect(marks(false)).toEqual([
      ["off", null],
      ["sofa", null],
      ["desk", null],
    ]);
  });
});
