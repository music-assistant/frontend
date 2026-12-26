import { config, flushPromises, shallowMount } from "@vue/test-utils";
import { nextTick, reactive, type Ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DSPConfig,
  DSPConfigPreset,
  DSPFilter,
  GainFilter,
  ParametricEQFilter,
  PlayerConfig,
  ToneControlFilter,
} from "@/plugins/api/interfaces";
import {
  AudioChannel,
  ChannelLayout,
  DSPFilterType,
  EventType,
  ProviderFeature,
} from "@/plugins/api/interfaces";
import type { MusicAssistantApi } from "@/plugins/api";
import EditPlayerDsp from "@/views/settings/EditPlayerDsp.vue";
import SettingsHeaderCard from "@/views/settings/SettingsHeaderCard.vue";
import { store } from "@/plugins/store";
import {
  eventbus,
  type DeleteConfirmationDialogEvent,
} from "@/plugins/eventbus";
import { WIDE_LAYOUTS } from "../fixtures/multiChannelLayouts";
import {
  SENDSPIN_OUTPUT_ID,
  playerSettingsConfig,
} from "../fixtures/playerSettingsConfig";

const apiMock = vi.hoisted(() => ({
  applyDSPPreset: vi.fn<MusicAssistantApi["applyDSPPreset"]>(),
  getDSPConfig: vi.fn<MusicAssistantApi["getDSPConfig"]>(),
  getMultiChannelLayouts: vi.fn<MusicAssistantApi["getMultiChannelLayouts"]>(),
  getPlayerConfig: vi.fn<MusicAssistantApi["getPlayerConfig"]>(),
  getProvider: vi.fn(),
  listeners: [] as {
    event: EventType;
    objectId: string;
    callback: (event: { data: unknown }) => void;
  }[],
  players: { "player-1": {} } as Record<
    string,
    {
      active_output_protocol?: string;
      channel_layout?: ChannelLayout;
      group_members?: string[];
      name?: string;
      provider?: string;
    }
  >,
  removeDSPPreset: vi.fn<MusicAssistantApi["removeDSPPreset"]>(),
  saveDSPConfig: vi.fn<MusicAssistantApi["saveDSPConfig"]>(),
  saveDSPPreset: vi.fn<MusicAssistantApi["saveDSPPreset"]>(),
  subscribe: vi.fn(),
}));
const routeMock = vi.hoisted(() => ({
  route: undefined as
    | { params: Record<string, string>; query: Record<string, string> }
    | undefined,
  replace: vi.fn(),
}));
const registryMock = vi.hoisted(() => ({
  presets: undefined as Ref<DSPConfigPreset[]> | undefined,
}));
vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
}));
vi.mock("@/composables/useDSPPresets", async () => {
  const { ref } = await import("vue");
  registryMock.presets = ref<DSPConfigPreset[]>([]);
  return {
    useDSPPresets: () => ({
      getPresetName: (presetId: string | null | undefined) =>
        getPresets().value.find((preset) => preset.preset_id === presetId)
          ?.name,
      presets: getPresets(),
    }),
  };
});
vi.mock("vue-router", () => ({
  useRoute: () => routeMock.route,
  useRouter: () => ({ replace: routeMock.replace }),
}));
// The view uses only getExternalLinkUrl from @/helpers/utils.
vi.mock("@/helpers/utils", () => ({
  getExternalLinkUrl: (url: string) => url,
}));
vi.mock("vue-i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-i18n")>();
  return {
    ...actual,
    useI18n: () => ({
      t: translate,
    }),
  };
});
const SwitchStub = {
  name: "Switch",
  props: ["modelValue"],
  emits: ["update:modelValue"],
  template:
    '<button class="dsp-switch" @click="$emit(\'update:modelValue\', !modelValue)" />',
};
const PipelineStub = {
  name: "DSPPipeline",
  emits: ["onSelect", "onDeleteFilter", "onAddFilter"],
  template:
    '<div><button class="select-filter" @click="$emit(\'onSelect\', 0)" /><button class="delete-first-filter" @click="$emit(\'onDeleteFilter\', 0)" /><button class="open-add-filter" @click="$emit(\'onAddFilter\')" /></div>',
};
const ToneControlStub = {
  name: "DSPToneControl",
  props: ["modelValue"],
  emits: ["update:modelValue"],
  template:
    '<button class="nested-edit" @click="$emit(\'update:modelValue\', { ...modelValue, bass_level: 9 })" />',
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  apiMock.listeners = [];
  apiMock.players = { "player-1": {} };
  routeMock.route = reactive({ params: { playerId: "player-1" }, query: {} });
  routeMock.replace.mockImplementation(
    ({ query }: { query: Record<string, string> }) => {
      routeMock.route!.query = query;
    },
  );
  apiMock.getDSPConfig.mockResolvedValue(makeConfig());
  apiMock.getPlayerConfig.mockResolvedValue(
    makePlayerConfig({ output_channels: "stereo" }),
  );
  apiMock.applyDSPPreset.mockResolvedValue(
    makeConfig({ preset_id: "preset-1" }),
  );
  apiMock.saveDSPConfig.mockResolvedValue(makeConfig());
  apiMock.saveDSPPreset.mockResolvedValue(makePreset());
  apiMock.removeDSPPreset.mockResolvedValue(undefined);
  apiMock.subscribe.mockImplementation(
    (
      event: EventType,
      callback: (event: { data: unknown }) => void,
      objectId = "*",
    ) => {
      const listener = { event, objectId, callback };
      apiMock.listeners.push(listener);
      return () => {
        apiMock.listeners = apiMock.listeners.filter(
          (item) => item !== listener,
        );
      };
    },
  );
  getPresets().value = [makePreset()];
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  store.forceMobileLayout = undefined;
  config.global.renderStubDefaultSlot = false;
});

describe("EditPlayerDsp preset identity", () => {
  it("renders the persisted preset name and updates it after a rename", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ preset_id: "preset-1" }),
    );
    const wrapper = await mountEditor();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
    expect(
      wrapper.get('[data-testid="selected-dsp-preset"]').attributes(),
    ).toMatchObject({
      "aria-label": "Preset: Living room",
      title: "Preset: Living room",
    });

    getPresets().value = [makePreset("preset-1", "Cinema")];
    await nextTick();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Cinema");
    expect(
      wrapper.get('[data-testid="selected-dsp-preset"]').attributes("title"),
    ).toBe("Preset: Cinema");
  });

  it("falls back after deletion and clears on the authoritative config event", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ preset_id: "preset-1" }),
    );
    const wrapper = await mountEditor();

    getPresets().value = [];
    await nextTick();
    expect(selectedPresetBadge(wrapper)).toBe("Preset: Custom");

    emitPlayerDSPUpdate(makeConfig());
    await nextTick();
    expect(selectedPresetBadge(wrapper)).toBeUndefined();
  });

  it("uses the configured parent instead of the active protocol or group path", async () => {
    apiMock.players["player-1"] = {
      active_output_protocol: "protocol-1",
      group_members: ["player-1", "player-2"],
    };
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ preset_id: "preset-1" }),
    );

    const wrapper = await mountEditor();

    expect(apiMock.getDSPConfig).toHaveBeenCalledWith("player-1");
    expect(apiMock.subscribe).toHaveBeenCalledWith(
      EventType.PLAYER_DSP_CONFIG_UPDATED,
      expect.any(Function),
      "player-1",
    );
    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
  });

  it("applies a preset without echo-saving or sharing the cached config", async () => {
    const cachedPreset = getPresets().value[0];
    const wrapper = await mountEditor();

    await wrapper.get(".preset-item").trigger("click");
    await flushPromises();

    expect(apiMock.applyDSPPreset).toHaveBeenCalledWith("player-1", "preset-1");
    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
    await vi.advanceTimersByTimeAsync(2100);
    expect(apiMock.saveDSPConfig).not.toHaveBeenCalled();

    await wrapper.get(".select-filter").trigger("click");
    await nextTick();
    await wrapper.get(".nested-edit").trigger("click");
    await nextTick();

    expect(selectedPresetBadge(wrapper)).toBeUndefined();
    expect(getToneControl(cachedPreset.config).bass_level).toBe(1);
    await vi.advanceTimersByTimeAsync(2100);
    expect(apiMock.saveDSPConfig).toHaveBeenCalledWith(
      "player-1",
      expect.objectContaining({
        preset_id: null,
        filters: [
          expect.objectContaining({
            bass_level: 9,
          }),
        ],
      }),
    );
  });

  it("keeps preset identity when DSP is switched off and on", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ preset_id: "preset-1" }),
    );
    const wrapper = await mountEditor();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
    await vi.advanceTimersByTimeAsync(2100);
    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: false,
        preset_id: "preset-1",
      }),
    );

    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
    await vi.advanceTimersByTimeAsync(2100);
    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: true,
        preset_id: "preset-1",
      }),
    );
  });

  it("sends the newest value of a drag about twice a second", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [{ type: DSPFilterType.GAIN, enabled: true, gain: 0 }],
      }),
    );
    const wrapper = await mountEditor();
    const slider = wrapper.getComponent({ name: "DSPSlider" });

    for (let step = 1; step <= 40; step++) {
      slider.vm.$emit("update:modelValue", -step / 4);
      await nextTick();
      await vi.advanceTimersByTimeAsync(50);
    }
    await vi.advanceTimersByTimeAsync(500);

    const sentGains = apiMock.saveDSPConfig.mock.calls.map(
      ([, config]) => (config.filters[0] as GainFilter).gain,
    );
    expect(sentGains).toEqual([-2.5, -5, -7.5, -10]);
  });

  it("shows a change as applying until the server tells it is heard", async () => {
    let resolveSave!: (config: DSPConfig) => void;
    apiMock.saveDSPConfig.mockReturnValueOnce(
      new Promise<DSPConfig>((resolve) => {
        resolveSave = resolve;
      }),
    );
    const wrapper = await mountEditor();
    expect(applying(wrapper)).toBe(false);

    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    expect(applying(wrapper)).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(apiMock.saveDSPConfig).toHaveBeenCalled();

    // the server tells before the save returns
    emitEvent(EventType.PLAYER_DSP_APPLIED, 1.5);
    await vi.advanceTimersByTimeAsync(1499);
    expect(applying(wrapper)).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(applying(wrapper)).toBe(false);

    resolveSave(makeConfig({ enabled: false }));
    await flushPromises();
    expect(applying(wrapper)).toBe(false);
  });

  it("shows a change another client saved as applying", async () => {
    const wrapper = await mountEditor();

    emitPlayerDSPUpdate(makeConfig({ enabled: false }));
    await nextTick();
    expect(applying(wrapper)).toBe(true);

    emitEvent(EventType.PLAYER_DSP_APPLIED, 0);
    await vi.advanceTimersByTimeAsync(0);
    expect(applying(wrapper)).toBe(false);
  });

  it("ignores the DSP events of another player", async () => {
    const wrapper = await mountEditor();

    emitEvent(EventType.PLAYER_DSP_CONFIG_UPDATED, makeConfig(), "player-2");
    await nextTick();
    expect(applying(wrapper)).toBe(false);

    await wrapper.get(".dsp-switch").trigger("click");
    await vi.advanceTimersByTimeAsync(500);
    emitEvent(EventType.PLAYER_DSP_APPLIED, 0, "player-2");
    await vi.advanceTimersByTimeAsync(1000);
    expect(applying(wrapper)).toBe(true);
  });

  it("shows a preset load as applying", async () => {
    apiMock.applyDSPPreset.mockReturnValueOnce(new Promise(() => {}));
    const wrapper = await mountEditor();

    await wrapper.get(".preset-item").trigger("click");
    await nextTick();

    expect(applying(wrapper)).toBe(true);
  });

  it("stops showing a change as applying when its save fails", async () => {
    apiMock.saveDSPConfig.mockRejectedValueOnce(new Error("Save failed"));
    const wrapper = await mountEditor();

    await wrapper.get(".dsp-switch").trigger("click");
    await vi.advanceTimersByTimeAsync(500);
    await flushPromises();

    expect(applying(wrapper)).toBe(false);
  });

  it("stops showing a preset load as applying when it fails", async () => {
    apiMock.applyDSPPreset.mockRejectedValueOnce(new Error("Apply failed"));
    const wrapper = await mountEditor();

    await wrapper.get(".preset-item").trigger("click");
    await flushPromises();

    expect(applying(wrapper)).toBe(false);
  });

  it("keeps showing a later change as applying when an earlier save fails", async () => {
    const saves: ((error: Error) => void)[] = [];
    apiMock.saveDSPConfig.mockImplementation(
      () =>
        new Promise<DSPConfig>((_, reject) => {
          saves.push(reject);
        }),
    );
    const wrapper = await mountEditor();

    await wrapper.get(".dsp-switch").trigger("click");
    await vi.advanceTimersByTimeAsync(500);
    await wrapper.get(".dsp-switch").trigger("click");
    await vi.advanceTimersByTimeAsync(500);
    expect(saves).toHaveLength(2);

    saves[0](new Error("Save failed"));
    await flushPromises();
    expect(applying(wrapper)).toBe(true);

    saves[1](new Error("Save failed"));
    await flushPromises();
    expect(applying(wrapper)).toBe(false);
  });

  it("keeps showing a change as applying when an earlier preset load fails", async () => {
    let rejectApply!: (error: Error) => void;
    apiMock.applyDSPPreset.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectApply = reject;
      }),
    );
    apiMock.saveDSPConfig.mockReturnValueOnce(new Promise(() => {}));
    const wrapper = await mountEditor();

    await wrapper.get(".preset-item").trigger("click");
    await nextTick();
    await wrapper.get(".dsp-switch").trigger("click");
    await vi.advanceTimersByTimeAsync(500);
    expect(apiMock.saveDSPConfig).toHaveBeenCalled();

    rejectApply(new Error("Apply failed"));
    await flushPromises();
    expect(applying(wrapper)).toBe(true);
  });

  it("stops showing a change as applying after 20 seconds without word", async () => {
    const wrapper = await mountEditor();

    await wrapper.get(".dsp-switch").trigger("click");
    await vi.advanceTimersByTimeAsync(500);
    await vi.advanceTimersByTimeAsync(19_999);
    expect(applying(wrapper)).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(applying(wrapper)).toBe(false);
  });

  it("retains server-provided identity without echo-saving", async () => {
    const wrapper = await mountEditor();
    apiMock.saveDSPConfig.mockClear();

    emitPlayerDSPUpdate(makeConfig({ preset_id: "preset-1" }));
    await nextTick();
    await vi.advanceTimersByTimeAsync(2100);

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
    expect(apiMock.saveDSPConfig).not.toHaveBeenCalled();
  });

  it("discards a stale apply response and event after a manual edit", async () => {
    let resolveApply!: (config: DSPConfig) => void;
    apiMock.applyDSPPreset.mockReturnValueOnce(
      new Promise<DSPConfig>((resolve) => {
        resolveApply = resolve;
      }),
    );
    const wrapper = await mountEditor();

    await wrapper.get(".preset-item").trigger("click");
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    emitPlayerDSPUpdate(makeConfig({ preset_id: "preset-1" }));
    resolveApply(makeConfig({ preset_id: "preset-1" }));
    await flushPromises();

    expect(selectedPresetBadge(wrapper)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(2100);
    expect(apiMock.saveDSPConfig).toHaveBeenCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: false,
        preset_id: null,
      }),
    );
  });

  it("flushes a pending save to its captured player before switching", async () => {
    const wrapper = await mountEditor();
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();

    apiMock.getDSPConfig.mockResolvedValueOnce(makeConfig());
    await wrapper.setProps({ playerId: "player-2" });
    await flushPromises();
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).toHaveBeenCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: false,
        preset_id: null,
      }),
    );
    expect(apiMock.saveDSPConfig).not.toHaveBeenCalledWith(
      "player-2",
      expect.anything(),
    );
  });

  it("ignores an older save event while a newer edit is pending", async () => {
    let resolveFirstSave!: (config: DSPConfig) => void;
    apiMock.saveDSPConfig
      .mockReturnValueOnce(
        new Promise<DSPConfig>((resolve) => {
          resolveFirstSave = resolve;
        }),
      )
      .mockResolvedValueOnce(makeConfig());
    const wrapper = await mountEditor();

    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    await vi.advanceTimersByTimeAsync(2100);
    const firstSavedConfig = apiMock.saveDSPConfig.mock.calls[0][1];

    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    emitPlayerDSPUpdate(firstSavedConfig);
    await nextTick();

    expect(wrapper.getComponent(SwitchStub).props("modelValue")).toBe(true);
    await vi.advanceTimersByTimeAsync(2100);
    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: true,
        preset_id: null,
      }),
    );

    resolveFirstSave(firstSavedConfig);
    await flushPromises();
  });

  it("cancels a nearly due manual save before applying a preset", async () => {
    const wrapper = await mountEditor();
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    await vi.advanceTimersByTimeAsync(250);

    await wrapper.get(".preset-item").trigger("click");
    await flushPromises();
    await vi.advanceTimersByTimeAsync(2200);

    expect(apiMock.applyDSPPreset).toHaveBeenCalledWith("player-1", "preset-1");
    expect(apiMock.saveDSPConfig).not.toHaveBeenCalled();
    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
  });

  it("restores a canceled manual save when preset application fails", async () => {
    apiMock.applyDSPPreset.mockRejectedValueOnce(new Error("Apply failed"));
    const wrapper = await mountEditor();
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    await vi.advanceTimersByTimeAsync(250);

    await wrapper.get(".preset-item").trigger("click");
    await flushPromises();
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).toHaveBeenCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: false,
        preset_id: null,
      }),
    );
  });

  it("carries manual-save recovery across overlapping preset attempts", async () => {
    let resolveFirstApply!: (config: DSPConfig) => void;
    getPresets().value = [makePreset(), makePreset("preset-2", "Bedroom")];
    apiMock.applyDSPPreset
      .mockReturnValueOnce(
        new Promise<DSPConfig>((resolve) => {
          resolveFirstApply = resolve;
        }),
      )
      .mockRejectedValueOnce(new Error("Second apply failed"));
    const wrapper = await mountEditor();
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    await vi.advanceTimersByTimeAsync(250);

    const presetItems = wrapper.findAll(".preset-item");
    await presetItems[0].trigger("click");
    await presetItems[1].trigger("click");
    await flushPromises();
    emitPlayerDSPUpdate(makeConfig({ preset_id: "preset-1" }));
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).toHaveBeenCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: false,
        preset_id: null,
      }),
    );

    resolveFirstApply(makeConfig({ preset_id: "preset-1" }));
    await flushPromises();
  });

  it("reloads authoritative state after the latest overlapping apply fails", async () => {
    let resolveFirstApply!: (config: DSPConfig) => void;
    getPresets().value = [makePreset(), makePreset("preset-2", "Bedroom")];
    apiMock.applyDSPPreset
      .mockReturnValueOnce(
        new Promise<DSPConfig>((resolve) => {
          resolveFirstApply = resolve;
        }),
      )
      .mockRejectedValueOnce(new Error("Second apply failed"));
    const wrapper = await mountEditor();
    apiMock.getDSPConfig.mockResolvedValueOnce(
      makeConfig({ preset_id: "preset-1" }),
    );

    const presetItems = wrapper.findAll(".preset-item");
    await presetItems[0].trigger("click");
    await presetItems[1].trigger("click");
    await flushPromises();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");

    resolveFirstApply(makeConfig({ preset_id: "preset-1" }));
    await flushPromises();
    emitPlayerDSPUpdate(makeConfig({ preset_id: "preset-2" }));
    await nextTick();
    expect(selectedPresetBadge(wrapper)).toBe("Preset: Bedroom");
  });

  it("hides the previous config while a new player config loads", async () => {
    let resolvePlayerConfig!: (config: DSPConfig) => void;
    apiMock.getDSPConfig
      .mockReset()
      .mockResolvedValueOnce(makeConfig())
      .mockReturnValueOnce(
        new Promise<DSPConfig>((resolve) => {
          resolvePlayerConfig = resolve;
        }),
      );
    const wrapper = await mountEditor();

    await wrapper.setProps({ playerId: "player-2" });
    await nextTick();

    expect(wrapper.find('[data-testid="dsp-editor"]').exists()).toBe(false);
    expect(wrapper.find(".dsp-switch").exists()).toBe(false);

    resolvePlayerConfig(makeConfig({ preset_id: "preset-1" }));
    await flushPromises();
    expect(wrapper.find('[data-testid="dsp-editor"]').exists()).toBe(true);
    expect(apiMock.saveDSPConfig).not.toHaveBeenCalled();
  });

  it("keeps a newer server event over a stale player config response", async () => {
    let resolvePlayerConfig!: (config: DSPConfig) => void;
    apiMock.getDSPConfig
      .mockReset()
      .mockResolvedValueOnce(makeConfig())
      .mockReturnValueOnce(
        new Promise<DSPConfig>((resolve) => {
          resolvePlayerConfig = resolve;
        }),
      );
    const wrapper = await mountEditor();

    await wrapper.setProps({ playerId: "player-2" });
    await nextTick();
    emitPlayerDSPUpdate(makeConfig({ preset_id: "preset-1" }), "player-2");
    resolvePlayerConfig(makeConfig());
    await flushPromises();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
    expect(apiMock.saveDSPConfig).not.toHaveBeenCalled();
  });

  it("restores a canceled save to its player after unmount", async () => {
    let rejectApply!: (error: Error) => void;
    apiMock.applyDSPPreset.mockReturnValueOnce(
      new Promise<DSPConfig>((_resolve, reject) => {
        rejectApply = reject;
      }),
    );
    const wrapper = await mountEditor();
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    await wrapper.get(".preset-item").trigger("click");

    wrapper.unmount();
    rejectApply(new Error("Apply failed"));
    await flushPromises();
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).toHaveBeenCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: false,
        preset_id: null,
      }),
    );
  });

  it("flushes a recent manual edit on unmount", async () => {
    const wrapper = await mountEditor();
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();

    wrapper.unmount();
    await flushPromises();

    expect(apiMock.saveDSPConfig).toHaveBeenCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: false,
        preset_id: null,
      }),
    );
  });

  it("keeps a newer server event over a failed-apply recovery fetch", async () => {
    let resolveRecovery!: (config: DSPConfig) => void;
    apiMock.getDSPConfig
      .mockReset()
      .mockResolvedValueOnce(makeConfig())
      .mockReturnValueOnce(
        new Promise<DSPConfig>((resolve) => {
          resolveRecovery = resolve;
        }),
      );
    apiMock.applyDSPPreset.mockRejectedValueOnce(new Error("Apply failed"));
    const wrapper = await mountEditor();

    await wrapper.get(".preset-item").trigger("click");
    await flushPromises();
    emitPlayerDSPUpdate(makeConfig({ preset_id: "preset-1" }));
    resolveRecovery(makeConfig());
    await flushPromises();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Living room");
  });

  it("keeps a newer server event over a pending apply response", async () => {
    let resolveApply!: (config: DSPConfig) => void;
    getPresets().value = [makePreset(), makePreset("preset-2", "Bedroom")];
    apiMock.applyDSPPreset.mockReturnValueOnce(
      new Promise<DSPConfig>((resolve) => {
        resolveApply = resolve;
      }),
    );
    const wrapper = await mountEditor();

    await wrapper.findAll(".preset-item")[0].trigger("click");
    emitPlayerDSPUpdate(makeConfig({ preset_id: "preset-2" }));
    resolveApply(makeConfig({ preset_id: "preset-1" }));
    await flushPromises();

    expect(selectedPresetBadge(wrapper)).toBe("Preset: Bedroom");
  });

  it("restores the newest edit across overlapping applies after unmount", async () => {
    let resolveFirstApply!: (config: DSPConfig) => void;
    let rejectSecondApply!: (error: Error) => void;
    getPresets().value = [makePreset(), makePreset("preset-2", "Bedroom")];
    apiMock.applyDSPPreset
      .mockReturnValueOnce(
        new Promise<DSPConfig>((resolve) => {
          resolveFirstApply = resolve;
        }),
      )
      .mockReturnValueOnce(
        new Promise<DSPConfig>((_resolve, reject) => {
          rejectSecondApply = reject;
        }),
      );
    const wrapper = await mountEditor();

    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    await wrapper.findAll(".preset-item")[0].trigger("click");
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    await wrapper.findAll(".preset-item")[1].trigger("click");

    wrapper.unmount();
    rejectSecondApply(new Error("Second apply failed"));
    await flushPromises();

    expect(apiMock.saveDSPConfig).toHaveBeenCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: true,
        preset_id: null,
      }),
    );

    resolveFirstApply(makeConfig({ preset_id: "preset-1" }));
    await flushPromises();
  });

  it("retains an in-flight save context when switching away and back", async () => {
    let resolveFirstSave!: (config: DSPConfig) => void;
    apiMock.getDSPConfig
      .mockReset()
      .mockResolvedValueOnce(makeConfig())
      .mockResolvedValueOnce(makeConfig())
      .mockResolvedValueOnce(makeConfig({ enabled: false }));
    apiMock.saveDSPConfig
      .mockReturnValueOnce(
        new Promise<DSPConfig>((resolve) => {
          resolveFirstSave = resolve;
        }),
      )
      .mockResolvedValueOnce(makeConfig({ enabled: true }));
    const wrapper = await mountEditor();

    await wrapper.get(".dsp-switch").trigger("click");
    await wrapper.setProps({ playerId: "player-2" });
    await flushPromises();
    const firstSavedConfig = apiMock.saveDSPConfig.mock.calls[0][1];

    await wrapper.setProps({ playerId: "player-1" });
    await flushPromises();
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    emitPlayerDSPUpdate(firstSavedConfig);
    await nextTick();

    expect(wrapper.getComponent(SwitchStub).props("modelValue")).toBe(true);
    await vi.advanceTimersByTimeAsync(2100);
    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith(
      "player-1",
      expect.objectContaining({ enabled: true }),
    );

    resolveFirstSave(firstSavedConfig);
    await flushPromises();
  });

  it("keeps an edit when its earlier save comes back filled in by the server", async () => {
    const config = makeConfig({
      filters: [
        { type: DSPFilterType.LOUDNESS, enabled: true, reference_volume: null },
      ],
    });
    apiMock.getDSPConfig.mockResolvedValue(config);
    apiMock.saveDSPConfig.mockReturnValue(new Promise<DSPConfig>(() => {}));
    const wrapper = await mountEditor();

    await wrapper.get(".dsp-switch").trigger("click");
    await vi.advanceTimersByTimeAsync(500);
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    emitPlayerDSPUpdate({
      ...apiMock.saveDSPConfig.mock.calls[0][1],
      filters: [
        { type: DSPFilterType.LOUDNESS, enabled: true, reference_volume: 40 },
      ],
    });
    await nextTick();

    expect(wrapper.getComponent(SwitchStub).props("modelValue")).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith(
      "player-1",
      expect.objectContaining({ enabled: true }),
    );
  });

  it("does not restore a timer canceled by a server update", async () => {
    apiMock.applyDSPPreset.mockRejectedValueOnce(new Error("Apply failed"));
    const wrapper = await mountEditor();
    await wrapper.get(".dsp-switch").trigger("click");
    await nextTick();
    emitPlayerDSPUpdate(makeConfig({ preset_id: "preset-1" }));
    await nextTick();

    await wrapper.get(".preset-item").trigger("click");
    await flushPromises();
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).not.toHaveBeenCalled();
  });
});

describe("EditPlayerDsp preset removal", () => {
  const nativeConfirm = vi.fn();

  beforeEach(() => {
    nativeConfirm.mockReset();
    // the test environment has no window.confirm, so a native popup would throw
    // here; the stub turns that into a readable assertion instead
    vi.stubGlobal("confirm", nativeConfirm);
    vi.spyOn(eventbus, "emit");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(eventbus.emit).mockRestore();
  });

  it("asks through the app's own dialog before removing a preset", async () => {
    const wrapper = await mountEditor();

    await wrapper.get(".preset-item button").trigger("click");
    const request = confirmationRequest();

    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(request?.message).toBe("settings.dsp.presets.remove_confirm");
    expect(apiMock.removeDSPPreset).not.toHaveBeenCalled();

    await request?.onConfirm();

    expect(apiMock.removeDSPPreset).toHaveBeenCalledWith("preset-1");
    // the trash button must not also load the preset it removes
    expect(apiMock.applyDSPPreset).not.toHaveBeenCalled();
  });
});

describe("EditPlayerDsp page header", () => {
  it("names the page and the player like the other player settings pages", async () => {
    apiMock.players = { "player-1": { name: "Kitchen" } };
    const wrapper = await mountEditor();

    expect(wrapper.getComponent(SettingsHeaderCard).props()).toMatchObject({
      title: "settings.category.dsp",
      description: "Kitchen",
      documentationUrl: "https://music-assistant.io/dsp/",
    });
  });

  it("resets the player to the default filters, switched off, after confirming", async () => {
    vi.spyOn(eventbus, "emit");
    const wrapper = await mountEditor();

    wrapper.getComponent(SettingsHeaderCard).vm.$emit("resetToDefaults");
    const request = confirmationRequest();
    expect(request?.message).toBe("settings.dsp.reset_confirm");
    expect(apiMock.saveDSPConfig).not.toHaveBeenCalled();

    await request?.onConfirm();
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith("player-1", {
      enabled: false,
      filters: [
        { enabled: true, type: DSPFilterType.GAIN, gain: 0 },
        { enabled: true, type: DSPFilterType.SAFETY_LIMITER, ceiling: -2.0 },
      ],
      input_gain: 0,
      output_gain: 0,
      preset_id: null,
    });
    vi.mocked(eventbus.emit).mockRestore();
  });
});

describe("EditPlayerDsp switched off", () => {
  it("keeps the editor in reach and undimmed, with the note above it", async () => {
    apiMock.getDSPConfig.mockResolvedValue(makeConfig({ enabled: false }));
    const wrapper = await mountEditor();

    const editor = wrapper.get('[data-testid="dsp-editor"]');
    const note = wrapper.get('[data-testid="dsp-disabled-note"]');
    expect(editor.attributes()).not.toHaveProperty("inert");
    expect(editor.classes()).not.toContain("opacity-50");
    expect(
      note.element.compareDocumentPosition(editor.element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("saves a filter change and leaves DSP switched off", async () => {
    // filters can be set up first and switched on in one go later
    apiMock.getDSPConfig.mockResolvedValue(makeConfig({ enabled: false }));
    const wrapper = await mountEditor();

    await wrapper.get(".select-filter").trigger("click");
    await nextTick();
    await wrapper.get(".nested-edit").trigger("click");
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith(
      "player-1",
      expect.objectContaining({
        enabled: false,
        filters: [expect.objectContaining({ bass_level: 9 })],
      }),
    );
  });

  it("drops the note once DSP is switched on", async () => {
    apiMock.getDSPConfig.mockResolvedValue(makeConfig({ enabled: false }));
    const wrapper = await mountEditor();

    await wrapper.get(".dsp-switch").trigger("click");

    expect(wrapper.find('[data-testid="dsp-disabled-note"]').exists()).toBe(
      false,
    );
  });
});

describe("EditPlayerDsp multi-channel player made of speakers", () => {
  const { FL, FR, FC, LFE, SL, SR } = AudioChannel;

  beforeEach(() => {
    apiMock.getProvider.mockReturnValue({
      supported_features: [ProviderFeature.CREATE_MULTI_CHANNEL_PLAYER],
    });
    apiMock.getMultiChannelLayouts.mockResolvedValue(
      WIDE_LAYOUTS as Awaited<
        ReturnType<MusicAssistantApi["getMultiChannelLayouts"]>
      >,
    );
  });

  it.each([
    [ChannelLayout.LAYOUT_3_0, [FL, FR, FC]],
    [ChannelLayout.LAYOUT_4_1, [FL, FR, LFE, SL, SR]],
  ])(
    "sets distances for the speakers a %s player has",
    async (layout, speakers) => {
      setPlayerLayout(layout);
      apiMock.getDSPConfig.mockResolvedValue(
        makeConfig({ filters: [speakerDistanceFilter()] }),
      );
      const wrapper = await mountEditor();

      expect(apiMock.getMultiChannelLayouts).toHaveBeenCalledExactlyOnceWith(
        "sendspin",
      );
      expect(
        wrapper.getComponent({ name: "DSPSpeakerDistance" }).props("speakers"),
      ).toEqual(speakers);
      expect(stereoNote(wrapper)).toBe(false);
    },
  );

  it("tells that a filter for two channels is skipped on the player", async () => {
    config.global.renderStubDefaultSlot = true;
    setPlayerLayout(ChannelLayout.LAYOUT_3_0);
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [balanceFilter()] }),
    );
    const wrapper = await mountEditor();

    expect(wrapper.get('[data-testid="dsp-multi-channel-note"]').text()).toBe(
      "settings.dsp.multi_channel_set_skipped",
    );
  });

  it.each([ChannelLayout.STEREO, ChannelLayout.LAYOUT_2_1])(
    "keeps left and right for a %s player, without asking for the layouts",
    async (layout) => {
      setPlayerLayout(layout);
      apiMock.getDSPConfig.mockResolvedValue(
        makeConfig({ filters: [speakerDistanceFilter()] }),
      );
      const wrapper = await mountEditor();

      expect(apiMock.getMultiChannelLayouts).not.toHaveBeenCalled();
      expect(
        wrapper.getComponent({ name: "DSPSpeakerDistance" }).props("speakers"),
      ).toEqual([FL, FR]);
    },
  );

  it("follows the output setting of a device that is a set of its own", async () => {
    setPlayerLayout(ChannelLayout.LAYOUT_5_1);
    apiMock.getProvider.mockReturnValue({ supported_features: [] });
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [speakerDistanceFilter()] }),
    );
    const wrapper = await mountEditor();

    expect(apiMock.getMultiChannelLayouts).not.toHaveBeenCalled();
    expect(
      wrapper.getComponent({ name: "DSPSpeakerDistance" }).props("speakers"),
    ).toEqual([FL, FR]);
  });

  it("sets the distances of its own speakers and keeps the stored ones of others", async () => {
    setPlayerLayout(ChannelLayout.LAYOUT_3_0);
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [
          {
            type: DSPFilterType.SPEAKER_DISTANCE,
            enabled: true,
            distances: { [SL]: 2 },
          },
        ],
      }),
    );
    const wrapper = await mountEditor({
      DSPSpeakerDistance: false,
      DSPSlider: false,
      Input: false,
    });
    expect(
      wrapper
        .findAllComponents({ name: "DSPSlider" })
        .map((slider) => slider.props("type").label),
    ).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.channels.front_center",
    ]);

    await wrapper
      .get('input[aria-label="settings.multi_channel.channels.front_left"]')
      .setValue("3.5");
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith(
      "player-1",
      expect.objectContaining({
        filters: [
          expect.objectContaining({ distances: { [FL]: 3.5, [SL]: 2 } }),
        ],
      }),
    );
  });

  it.each([
    [ChannelLayout.LAYOUT_5_1, true],
    [undefined, false],
  ])(
    "leaves out the impulse responses of other speakers only for a set of speakers (%s)",
    async (layout, onlySpeakers) => {
      setPlayerLayout(layout);
      apiMock.getDSPConfig.mockResolvedValue(
        makeConfig({
          filters: [
            {
              type: DSPFilterType.CONVOLUTION,
              enabled: true,
              ir_id: "",
              gain: 0,
              per_channel_irs: {},
            },
          ],
        }),
      );
      const wrapper = await mountEditor();

      expect(
        wrapper.getComponent({ name: "DSPConvolution" }).props("onlySpeakers"),
      ).toBe(onlySpeakers);
    },
  );

  function setPlayerLayout(layout?: ChannelLayout) {
    apiMock.players = {
      "player-1": { provider: "sendspin", channel_layout: layout },
    };
  }
});

describe("EditPlayerDsp multi-channel note", () => {
  it.each([
    DSPFilterType.BALANCE,
    DSPFilterType.STEREO_WIDTH,
    DSPFilterType.CROSSFEED,
  ])("tells that %s is skipped on a 5.1 or 7.1 output", async (type) => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [{ type, enabled: true } as DSPFilter] }),
    );
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();

    expect(apiMock.getPlayerConfig).toHaveBeenCalledWith("player-1");
    expect(multiChannelNote(wrapper)).toBe(true);
  });

  it("reads the setting of an output other than the native one", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [balanceFilter()] }),
    );
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({
        output_channels: "stereo",
        [`${SENDSPIN_OUTPUT_ID}||protocol||output_channels`]: "7.1",
      }),
    );
    const wrapper = await mountEditor();

    expect(multiChannelNote(wrapper)).toBe(true);
  });

  it("says nothing on a stereo output", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [balanceFilter()] }),
    );
    const wrapper = await mountEditor();

    expect(multiChannelNote(wrapper)).toBe(false);
  });

  it("says nothing on convolution, which plays per speaker there", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [
          {
            type: DSPFilterType.CONVOLUTION,
            enabled: true,
            ir_id: "",
            gain: 0,
            per_channel_irs: {},
          },
        ],
      }),
    );
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();

    expect(multiChannelNote(wrapper)).toBe(false);
  });

  it("says nothing on a filter that plays on every channel", async () => {
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();

    expect(multiChannelNote(wrapper)).toBe(false);
  });

  it("tells that speaker distance plays on a 5.1 or 7.1 output only", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [speakerDistanceFilter()] }),
    );
    const wrapper = await mountEditor();

    expect(stereoNote(wrapper)).toBe(true);
  });

  it("says nothing on speaker distance on a 5.1 output", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [speakerDistanceFilter()] }),
    );
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();

    expect(stereoNote(wrapper)).toBe(false);
  });
});

describe("EditPlayerDsp Equalizer APO import", () => {
  it("saves after a file for each speaker is imported in turn", async () => {
    stubEqualizerBrowserApis();
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [peqFilter()] }),
    );
    const wrapper = await mountEditor({ DSPParametricEQ: false });

    importApoFile(
      wrapper,
      "Channel: L\nFilter 1: ON PK Fc 100 Hz Gain -3 dB Q 1",
    );
    await vi.advanceTimersByTimeAsync(2100);
    importApoFile(
      wrapper,
      "Channel: R\nFilter 1: ON PK Fc 200 Hz Gain -2 dB Q 2",
    );
    await vi.advanceTimersByTimeAsync(2100);

    expect(apiMock.saveDSPConfig).toHaveBeenLastCalledWith(
      "player-1",
      expect.objectContaining({
        filters: [
          expect.objectContaining({
            bands: [
              expect.objectContaining({ channel: AudioChannel.FL }),
              expect.objectContaining({ channel: AudioChannel.FR }),
            ],
          }),
        ],
      }),
    );
  });
});

describe("EditPlayerDsp speakers", () => {
  const { FL, FR, FC, LFE, SL, SR, BL, BR } = AudioChannel;

  it.each([
    [{ output_channels: "stereo" }, [FL, FR]],
    [{ output_channels: "mono" }, [FL, FR]],
    [{ output_channels: "5.1" }, [FL, FR, FC, LFE, SL, SR]],
    [
      {
        output_channels: "5.1",
        [`${SENDSPIN_OUTPUT_ID}||protocol||output_channels`]: "7.1",
      },
      [FL, FR, FC, LFE, SL, SR, BL, BR],
    ],
  ])("gives the filters the speakers of %j", async (modes, speakers) => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [peqFilter()] }),
    );
    apiMock.getPlayerConfig.mockResolvedValue(makePlayerConfig(modes));
    const wrapper = await mountEditor();

    expect(peqSpeakers(wrapper)).toEqual(speakers);
  });

  it("reads the speakers again when the player's settings change, not on a player update", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [peqFilter()] }),
    );
    const wrapper = await mountEditor();
    expect(peqSpeakers(wrapper)).toEqual([FL, FR]);

    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    emitEvent(EventType.PLAYER_CONFIG_UPDATED, {});
    await flushPromises();

    expect(peqSpeakers(wrapper)).toEqual([FL, FR, FC, LFE, SL, SR]);
    expect(apiMock.getPlayerConfig).toHaveBeenCalledTimes(2);
    expect(
      apiMock.listeners.some(
        (listener) => listener.event === EventType.PLAYER_UPDATED,
      ),
    ).toBe(false);
  });

  it("keeps the layout of a newer read when an older one answers late", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [peqFilter()] }),
    );
    const firstRead = Promise.withResolvers<PlayerConfig>();
    apiMock.getPlayerConfig.mockReturnValueOnce(firstRead.promise);
    const wrapper = await mountEditor();

    apiMock.getPlayerConfig.mockResolvedValueOnce(
      makePlayerConfig({ output_channels: "7.1" }),
    );
    emitEvent(EventType.PLAYER_CONFIG_UPDATED, {});
    await flushPromises();
    firstRead.resolve(makePlayerConfig({ output_channels: "5.1" }));
    await flushPromises();

    expect(peqSpeakers(wrapper)).toEqual([FL, FR, FC, LFE, SL, SR, BL, BR]);
  });

  it("keeps the speakers it has when a read fails", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [peqFilter()] }),
    );
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();

    apiMock.getPlayerConfig.mockRejectedValueOnce(new Error("offline"));
    emitEvent(EventType.PLAYER_CONFIG_UPDATED, {});
    await flushPromises();

    expect(peqSpeakers(wrapper)).toEqual([FL, FR, FC, LFE, SL, SR]);
  });

  it("follows only the player it shows after a switch", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [peqFilter()] }),
    );
    const firstPlayerRead = Promise.withResolvers<PlayerConfig>();
    apiMock.getPlayerConfig.mockReturnValueOnce(firstPlayerRead.promise);
    const wrapper = await mountEditor();

    apiMock.getPlayerConfig.mockResolvedValueOnce(
      makePlayerConfig({ output_channels: "7.1" }),
    );
    await wrapper.setProps({ playerId: "player-2" });
    await flushPromises();
    firstPlayerRead.resolve(makePlayerConfig({ output_channels: "5.1" }));
    await flushPromises();

    expect(peqSpeakers(wrapper)).toEqual([FL, FR, FC, LFE, SL, SR, BL, BR]);
    expect(playerConfigListeners()).toEqual(["player-2"]);
  });

  it("stops following the player's settings once it closes", async () => {
    const wrapper = await mountEditor();
    expect(playerConfigListeners()).toEqual(["player-1"]);

    wrapper.unmount();

    expect(playerConfigListeners()).toEqual([]);
  });
});

describe("EditPlayerDsp add filter", () => {
  it("adds a filter ahead of a Safety Limiter that ends the list", async () => {
    config.global.renderStubDefaultSlot = true;
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [
          { type: DSPFilterType.GAIN, enabled: true, gain: 0 },
          { type: DSPFilterType.SAFETY_LIMITER, enabled: true, ceiling: -2 },
        ],
      }),
    );
    const wrapper = await mountEditor();

    await addButton(wrapper).trigger("click");
    await vi.advanceTimersByTimeAsync(2100);

    expect(
      apiMock.saveDSPConfig.mock.lastCall?.[1].filters.map(
        (filter) => filter.type,
      ),
    ).toEqual([
      DSPFilterType.GAIN,
      DSPFilterType.PARAMETRIC_EQ,
      DSPFilterType.SAFETY_LIMITER,
    ]);
    expect(stageHeading(wrapper)).toBe("Parametric EQ");
  });

  it("adds loudness ahead of the first Compressor", async () => {
    config.global.renderStubDefaultSlot = true;
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [gainFilter(), compressorFilter(), gainFilter()] }),
    );
    const wrapper = await mountEditor();

    await addFilterOfType(wrapper, DSPFilterType.LOUDNESS);
    await vi.advanceTimersByTimeAsync(500);

    expect(
      apiMock.saveDSPConfig.mock.lastCall?.[1].filters.map(
        (filter) => filter.type,
      ),
    ).toEqual([
      DSPFilterType.GAIN,
      DSPFilterType.LOUDNESS,
      DSPFilterType.COMPRESSOR,
      DSPFilterType.GAIN,
    ]);
  });

  it("preselects a filter that can still be added after adding loudness", async () => {
    config.global.renderStubDefaultSlot = true;
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [gainFilter()] }),
    );
    const wrapper = await mountEditor();

    await addFilterOfType(wrapper, DSPFilterType.LOUDNESS);
    await wrapper.get(".open-add-filter").trigger("click");
    await nextTick();

    expect(
      wrapper.getComponent({ name: "Select" }).props("modelValue"),
    ).not.toBe(DSPFilterType.LOUDNESS);
  });

  it("offers speaker distance as the only new filter type", async () => {
    config.global.renderStubDefaultSlot = true;
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();

    expect(addListTypes(wrapper)).toContain(DSPFilterType.SPEAKER_DISTANCE);
    expect(addListTypes(wrapper)).toHaveLength(13);
  });

  it("offers no speaker distance on a stereo output", async () => {
    config.global.renderStubDefaultSlot = true;
    const wrapper = await mountEditor();

    expect(addListTypes(wrapper)).not.toContain(DSPFilterType.SPEAKER_DISTANCE);
    expect(addListTypes(wrapper)).toHaveLength(12);
  });

  it("preselects another filter once the output turns stereo", async () => {
    config.global.renderStubDefaultSlot = true;
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();
    wrapper
      .getComponent({ name: "Select" })
      .vm.$emit("update:modelValue", DSPFilterType.SPEAKER_DISTANCE);

    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "stereo" }),
    );
    emitEvent(EventType.PLAYER_CONFIG_UPDATED, {});
    await flushPromises();
    await wrapper.get(".open-add-filter").trigger("click");
    await nextTick();

    expect(
      wrapper.getComponent({ name: "Select" }).props("modelValue"),
    ).not.toBe(DSPFilterType.SPEAKER_DISTANCE);
  });

  it("adds speaker distance without a distance for any speaker", async () => {
    config.global.renderStubDefaultSlot = true;
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [gainFilter()] }),
    );
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();

    await addFilterOfType(wrapper, DSPFilterType.SPEAKER_DISTANCE);
    await vi.advanceTimersByTimeAsync(500);

    expect(apiMock.saveDSPConfig.mock.lastCall?.[1].filters).toEqual([
      gainFilter(),
      { type: DSPFilterType.SPEAKER_DISTANCE, enabled: true, distances: {} },
    ]);
  });

  it("offers no second speaker distance filter, which the server rejects", async () => {
    config.global.renderStubDefaultSlot = true;
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({ filters: [speakerDistanceFilter()] }),
    );
    apiMock.getPlayerConfig.mockResolvedValue(
      makePlayerConfig({ output_channels: "5.1" }),
    );
    const wrapper = await mountEditor();

    const distanceItem = wrapper
      .findAllComponents({ name: "SelectItem" })
      .find((item) => item.props("value") === DSPFilterType.SPEAKER_DISTANCE);
    expect(distanceItem?.props("disabled")).toBe(true);
  });

  it("offers no second loudness filter, which the server rejects", async () => {
    config.global.renderStubDefaultSlot = true;
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [
          { type: DSPFilterType.LOUDNESS, enabled: true, reference_volume: 40 },
        ],
      }),
    );
    const wrapper = await mountEditor();

    const loudnessItem = wrapper
      .findAllComponents({ name: "SelectItem" })
      .find((item) => item.props("value") === DSPFilterType.LOUDNESS);
    expect(loudnessItem?.props("disabled")).toBe(true);
  });
});

describe("EditPlayerDsp filter removal", () => {
  beforeEach(() => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [
          ...makeConfig().filters,
          { type: DSPFilterType.GAIN, enabled: true, gain: -2 },
          { type: DSPFilterType.BALANCE, enabled: true, balance: 10 },
        ],
      }),
    );
  });

  it("keeps the open filter open when a filter above it is removed", async () => {
    routeMock.route!.query = { stage: "2" };
    const wrapper = await mountEditor();

    await wrapper.get(".delete-first-filter").trigger("click");
    await nextTick();

    expect(stageHeading(wrapper)).toBe("Balance");
  });

  it("opens the nearest filter when the open one is removed", async () => {
    routeMock.route!.query = { stage: "2" };
    const wrapper = await mountEditor();

    await deleteOpenFilter(wrapper);

    expect(stageHeading(wrapper)).toBe("Gain");
  });

  it("returns to the filter list on a phone when the open filter is removed", async () => {
    store.forceMobileLayout = true;
    routeMock.route!.query = { stage: "1" };
    const wrapper = await mountEditor();
    expect(stageHeading(wrapper)).toBe("Gain");

    await deleteOpenFilter(wrapper);

    expect(wrapper.find("h3").exists()).toBe(false);
    expect(wrapper.find(".select-filter").exists()).toBe(true);
  });

  it("shows no filter settings once the last filter is removed", async () => {
    apiMock.getDSPConfig.mockResolvedValue(makeConfig());
    const wrapper = await mountEditor();
    expect(stageHeading(wrapper)).toBe("Tone Control");

    await deleteOpenFilter(wrapper);

    expect(wrapper.find("h3").exists()).toBe(false);
  });
});

describe("EditPlayerDsp empty filter list", () => {
  const noFilters = () => makeConfig({ filters: [] });

  it("keeps the filter list on a phone layout after loading with no filters on desktop", async () => {
    apiMock.getDSPConfig.mockResolvedValue(noFilters());
    const wrapper = await mountEditor();

    store.forceMobileLayout = true;
    await nextTick();

    expect(wrapper.find(".select-filter").exists()).toBe(true);
  });

  it("keeps the filter list on a phone layout after the last filter is removed on desktop", async () => {
    const wrapper = await mountEditor();
    await deleteOpenFilter(wrapper);

    store.forceMobileLayout = true;
    await nextTick();
    store.forceMobileLayout = false;
    await nextTick();
    store.forceMobileLayout = true;
    await nextTick();

    expect(wrapper.find(".select-filter").exists()).toBe(true);
  });

  it("keeps the filter list on a phone layout after a preset with no filters loads", async () => {
    apiMock.applyDSPPreset.mockResolvedValue(
      makeConfig({ filters: [], preset_id: "preset-1" }),
    );
    const wrapper = await mountEditor();
    await wrapper.get(".preset-item").trigger("click");
    await flushPromises();

    store.forceMobileLayout = true;
    await nextTick();

    expect(wrapper.find(".select-filter").exists()).toBe(true);
  });

  it("keeps the filter list on a phone layout after another device removes every filter", async () => {
    const wrapper = await mountEditor();
    emitPlayerDSPUpdate(noFilters());
    await nextTick();

    store.forceMobileLayout = true;
    await nextTick();

    expect(wrapper.find(".select-filter").exists()).toBe(true);
  });

  it("opens the last filter when another device shortens the list past the open one", async () => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [
          ...makeConfig().filters,
          { type: DSPFilterType.GAIN, enabled: true, gain: -2 },
        ],
      }),
    );
    routeMock.route!.query = { stage: "1" };
    const wrapper = await mountEditor();
    expect(stageHeading(wrapper)).toBe("Gain");

    emitPlayerDSPUpdate(makeConfig());
    await nextTick();

    expect(stageHeading(wrapper)).toBe("Tone Control");
  });

  it("returns to the filter list on a phone when another device removes the open filter", async () => {
    store.forceMobileLayout = true;
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [
          ...makeConfig().filters,
          { type: DSPFilterType.GAIN, enabled: true, gain: -2 },
        ],
      }),
    );
    routeMock.route!.query = { stage: "1" };
    const wrapper = await mountEditor();
    expect(stageHeading(wrapper)).toBe("Gain");

    emitPlayerDSPUpdate(makeConfig());
    await nextTick();

    expect(wrapper.find(".select-filter").exists()).toBe(true);
  });
});

describe("EditPlayerDsp stage link", () => {
  beforeEach(() => {
    apiMock.getDSPConfig.mockResolvedValue(
      makeConfig({
        filters: [
          ...makeConfig().filters,
          { type: DSPFilterType.GAIN, enabled: true, gain: -2 },
        ],
      }),
    );
  });

  it("opens the stage the link asks for and drops it from the address", async () => {
    routeMock.route!.query = { stage: "1" };
    const wrapper = await mountEditor();

    expect(stageHeading(wrapper)).toBe("Gain");
    expect(routeMock.route!.query).toEqual({});
  });

  it("opens the stage once a newly linked player has loaded", async () => {
    const wrapper = await mountEditor();

    routeMock.route!.params = { playerId: "player-2" };
    routeMock.route!.query = { stage: "1" };
    await nextTick();
    await wrapper.setProps({ playerId: "player-2" });
    await flushPromises();

    expect(stageHeading(wrapper)).toBe("Gain");
    expect(routeMock.route!.query).toEqual({});
  });
});

function confirmationRequest() {
  // the emitter types its payload per event, which a call list cannot express
  const calls = vi.mocked(eventbus.emit).mock.calls as unknown as [
    string,
    DeleteConfirmationDialogEvent,
  ][];
  return calls.find(([event]) => event === "deleteConfirmationDialog")?.[1];
}

function editorStubs() {
  return {
    Badge: { template: "<span><slot /></span>" },
    Button: { template: "<button><slot /></button>" },
    Card: { template: "<div><slot /></div>" },
    DropdownMenu: { template: "<div><slot /></div>" },
    DropdownMenuContent: { template: "<div><slot /></div>" },
    DropdownMenuItem: {
      template: '<button class="preset-item"><slot /></button>',
    },
    DropdownMenuTrigger: { template: "<div><slot /></div>" },
    DSPParametricEQ: true,
    DSPPipeline: PipelineStub,
    DSPSlider: true,
    DSPToneControl: ToneControlStub,
    Switch: SwitchStub,
  };
}

async function mountEditor(stubs: Record<string, unknown> = {}) {
  const wrapper = shallowMount(EditPlayerDsp, {
    props: { playerId: "player-1" },
    global: {
      mocks: {
        $t: translate,
      },
      stubs: { ...editorStubs(), ...stubs },
    },
  });
  await flushPromises();
  await nextTick();
  return wrapper;
}

// the equalizer draws through the Web Audio API and reads files, which happy-dom lacks or
// runs on timers
function stubEqualizerBrowserApis(): void {
  vi.stubGlobal(
    "AudioContext",
    class {
      createBiquadFilter() {
        return {
          frequency: { value: 0 },
          Q: { value: 0 },
          gain: { value: 0 },
          getFrequencyResponse: () => undefined,
        };
      }
    },
  );
  vi.stubGlobal(
    "FileReader",
    class {
      onload: ((event: { target: { result: string } }) => void) | null = null;
      readAsText(file: { content: string }) {
        this.onload?.({ target: { result: file.content } });
      }
    },
  );
}

function importApoFile(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
  content: string,
): void {
  const input = wrapper.get<HTMLInputElement>('input[type="file"]');
  Object.defineProperty(input.element, "files", {
    value: [{ content }],
    configurable: true,
  });
  input.element.dispatchEvent(new Event("change"));
}

function peqFilter(): ParametricEQFilter {
  return {
    type: DSPFilterType.PARAMETRIC_EQ,
    enabled: true,
    preamp: 0,
    per_channel_preamp: {},
    bands: [],
  };
}

function peqSpeakers(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
): AudioChannel[] {
  return wrapper
    .getComponent({ name: "DSPParametricEQ" })
    .props("speakers") as AudioChannel[];
}

function playerConfigListeners(): string[] {
  return apiMock.listeners
    .filter((listener) => listener.event === EventType.PLAYER_CONFIG_UPDATED)
    .map((listener) => listener.objectId);
}

function addListTypes(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
): DSPFilterType[] {
  const types: string[] = Object.values(DSPFilterType);
  return wrapper
    .findAllComponents({ name: "SelectItem" })
    .map((item) => item.props("value") as DSPFilterType)
    .filter((value) => types.includes(value));
}

function selectedPresetBadge(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
): string | undefined {
  const badge = wrapper.find('[data-testid="selected-dsp-preset"]');
  return badge.exists() ? badge.text() : undefined;
}

function addButton(wrapper: Awaited<ReturnType<typeof mountEditor>>) {
  const button = wrapper
    .findAll("button")
    .find((item) => item.text() === "settings.dsp.filter.add");
  if (!button) throw new Error("Add filter button not found");
  return button;
}

async function addFilterOfType(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
  type: DSPFilterType,
): Promise<void> {
  wrapper.getComponent({ name: "Select" }).vm.$emit("update:modelValue", type);
  await nextTick();
  await addButton(wrapper).trigger("click");
  await nextTick();
}

function multiChannelNote(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
): boolean {
  return wrapper.find('[data-testid="dsp-multi-channel-note"]').exists();
}

function stereoNote(wrapper: Awaited<ReturnType<typeof mountEditor>>): boolean {
  return wrapper.find('[data-testid="dsp-stereo-note"]').exists();
}

function speakerDistanceFilter(): DSPFilter {
  return { type: DSPFilterType.SPEAKER_DISTANCE, enabled: true, distances: {} };
}

function balanceFilter(): DSPFilter {
  return { type: DSPFilterType.BALANCE, enabled: true, balance: 0 };
}

function gainFilter(): DSPFilter {
  return { type: DSPFilterType.GAIN, enabled: true, gain: 0 };
}

function compressorFilter(): DSPFilter {
  return {
    type: DSPFilterType.COMPRESSOR,
    enabled: true,
    threshold: -20,
    ratio: 4,
    attack: 10,
    release: 100,
    knee: 2,
    makeup: 0,
  };
}

async function deleteOpenFilter(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
): Promise<void> {
  await wrapper
    .get('[aria-label="settings.dsp.delete_filter"]')
    .trigger("click");
  await nextTick();
}

function applying(wrapper: Awaited<ReturnType<typeof mountEditor>>): boolean {
  return !wrapper.get("[data-testid='dsp-applying']").classes("invisible");
}

function stageHeading(
  wrapper: Awaited<ReturnType<typeof mountEditor>>,
): string {
  return wrapper.get("h3").text();
}

function emitPlayerDSPUpdate(config: DSPConfig, objectId?: string): void {
  emitEvent(EventType.PLAYER_DSP_CONFIG_UPDATED, config, objectId);
}

function emitEvent(
  event: EventType,
  data: unknown,
  objectId = "player-1",
): void {
  const listeners = apiMock.listeners.filter((item) => item.event === event);
  if (listeners.length === 0) {
    throw new Error(`No listener for ${event}`);
  }
  for (const listener of listeners) {
    if (listener.objectId === "*" || listener.objectId === objectId) {
      listener.callback({ data });
    }
  }
}

function getPresets(): Ref<DSPConfigPreset[]> {
  if (!registryMock.presets) {
    throw new Error("Preset registry mock was not initialized");
  }
  return registryMock.presets;
}

function getToneControl(config: DSPConfig): ToneControlFilter {
  const filter = config.filters[0];
  if (filter.type !== DSPFilterType.TONE_CONTROL) {
    throw new Error("Expected tone control filter");
  }
  return filter;
}

function makeConfig(overrides: Partial<DSPConfig> = {}): DSPConfig {
  return {
    enabled: true,
    filters: [
      {
        type: DSPFilterType.TONE_CONTROL,
        enabled: true,
        bass_level: 1,
        mid_level: 0,
        treble_level: 0,
      },
    ],
    input_gain: 0,
    output_gain: 0,
    preset_id: null,
    ...overrides,
  };
}

// the player's settings as the server sends them, with these output channel modes
function makePlayerConfig(
  outputChannels: Record<string, string>,
): PlayerConfig {
  const config = playerSettingsConfig({ player_id: "player-1" });
  for (const [key, value] of Object.entries(outputChannels)) {
    config.values[key].value = value;
  }
  return config;
}

function makePreset(
  presetId = "preset-1",
  name = "Living room",
): DSPConfigPreset {
  return {
    preset_id: presetId,
    name,
    config: makeConfig(),
  };
}

function translate(key: string, params?: unknown): string {
  if (key === "settings.dsp.presets.load") return "Load DSP Preset";
  if (key === "settings.dsp.presets.custom") return "Custom";
  if (key === "settings.dsp.presets.selected" && Array.isArray(params)) {
    return `Preset: ${params[0]}`;
  }
  return key;
}
