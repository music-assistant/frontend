import RoomCorrectionProfiles from "@/components/room-correction/RoomCorrectionProfiles.vue";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { ref } from "vue";
import { describe, expect, it, vi } from "vitest";

const profiles = ref<{ profile_id: string; name: string }[]>([]);
vi.mock("@/composables/room-correction/useRoomCorrectionProfiles", () => ({
  useRoomCorrectionProfiles: () => ({
    profiles,
    setting: ref(null),
    loaded: ref(true),
    failed: ref(false),
    activeProfile: ref(undefined),
  }),
}));
vi.mock("@/composables/useDSPApplying", () => ({
  useDSPApplying: () => ({ applying: ref(false) }),
}));

function mountPage() {
  return mount(RoomCorrectionProfiles, {
    props: { playerId: "player-1", playerName: "Living room" },
    global: {
      plugins: [i18n],
      stubs: {
        RcAppHandover: true,
        RcProfileList: true,
      },
    },
  });
}

const measureTitle = () =>
  mountPage().findAll('[data-slot="card-title"]').at(-1)?.text();

describe("RoomCorrectionProfiles", () => {
  it("asks to measure the room while nothing is saved", () => {
    profiles.value = [];

    expect(measureTitle()).toBe("Measure your room");
  });

  it("asks to measure again once a correction is saved", () => {
    profiles.value = [{ profile_id: "profile-1", name: "Sofa" }];

    expect(measureTitle()).toBe("Measure again");
  });
});
