import type {
  RoomCorrectionOptions,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { useAdvancedSettings } from "@/composables/room-correction/useAdvancedSettings";
import { ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { roomCorrectionResult } from "../fixtures/roomCorrection";

function advanced(
  changes: RoomCorrectionOptions = {},
  selected: RoomCorrectionVariant = "parametric",
) {
  const result = roomCorrectionResult();
  const options = ref({ ...result.default_options, ...changes });
  const variant = ref(selected);
  const apply = vi.fn();
  const settings = useAdvancedSettings(
    () => result,
    () => options.value,
    variant,
    apply,
  );
  return { options, variant, apply, ...settings };
}

describe("useAdvancedSettings", () => {
  it("counts each changed option, and the precision steps as one setting", () => {
    const { options, variant, changed, atDefaults } = advanced();
    expect(changed.value).toBe(0);
    expect(atDefaults.value).toBe(true);

    options.value = { ...options.value, strong_correction: true };
    expect(changed.value).toBe(1);
    options.value = { ...options.value, ignore_mic_limits: true };
    variant.value = "full_timing";
    expect(changed.value).toBe(3);
    expect(atDefaults.value).toBe(false);
  });

  it("resets only what differs from the recommended settings", () => {
    const { apply, reset } = advanced({ strong_correction: true }, "detailed");

    reset();

    expect(apply.mock.calls).toEqual([
      [{ strong_correction: false }, "parametric"],
    ]);
  });

  it("neither counts nor resets virtual bass, which is no advanced setting", () => {
    const result = roomCorrectionResult({
      available_options: ["strong_correction", "virtual_bass"],
    });
    result.default_options.virtual_bass = true;
    const apply = vi.fn();
    const { changed, reset } = useAdvancedSettings(
      () => result,
      () => ({ ...result.default_options, virtual_bass: false }),
      ref("detailed"),
      apply,
    );
    // the version
    expect(changed.value).toBe(1);

    reset();

    expect(apply.mock.calls).toEqual([[{}, "parametric"]]);
  });

  it("leaves out an option that changes nothing for the result", () => {
    // the result offers no pair_cancel
    const { apply, changed, reset } = advanced(
      { pair_cancel: true },
      "detailed",
    );
    expect(changed.value).toBe(1);

    reset();

    expect(apply.mock.calls).toEqual([[{}, "parametric"]]);
  });
});
