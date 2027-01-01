import {
  config,
  flushPromises,
  shallowMount,
  type VueWrapper,
} from "@vue/test-utils";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  ConfigEntryType,
  FlowStepType,
  type ProviderManifest,
  ProviderTier,
  ProviderType,
  REPORT_ISSUE_STEP_ID,
  Scope,
  SILENT_FINISH_STEP_ID,
  TROUBLESHOOT_SENDSPIN_SYNC_STEP_ID,
  type ConfigEntry,
  type SetupFlowStep,
} from "@/plugins/api/interfaces";
import type { MusicAssistantApi } from "@/plugins/api";
import type { SetupFlowDialogEvent } from "@/plugins/eventbus";
import SetupFlowDialog from "@/components/SetupFlowDialog.vue";
import { CircleCheck, Info, LifeBuoy } from "@lucide/vue";
import { providerManifest } from "../fixtures/providerManifest";

const {
  apiMock,
  authMock,
  copyToClipboardMock,
  eventbusMock,
  providerAddMock,
  routerMock,
  saveFileMock,
  setUserPreferenceMock,
  storeMock,
  toastMock,
} = vi.hoisted(() => ({
  apiMock: {
    abortSetupFlow: vi.fn<MusicAssistantApi["abortSetupFlow"]>(),
    players: {
      "player-1": { name: "Living Room", provider: "chromecast--1" },
    },
    providerManifests: {},
    providers: {
      "spotify--test": {
        domain: "spotify",
        name: "Spotify",
      },
    },
    reconfigureProvider: vi.fn<MusicAssistantApi["reconfigureProvider"]>(),
    sendCommand: vi.fn<MusicAssistantApi["sendCommand"]>(),
    serverInfo: { value: { server_version: "2.10.0b5" } },
    setupProvider: vi.fn<MusicAssistantApi["setupProvider"]>(),
    getProviderManifest: vi.fn<MusicAssistantApi["getProviderManifest"]>(),
    setupPlayer: vi.fn<MusicAssistantApi["setupPlayer"]>(),
    state: {
      value: "authenticated",
    },
    submitSetupFlow: vi.fn<MusicAssistantApi["submitSetupFlow"]>(),
    subscribeSetupFlow: vi.fn<MusicAssistantApi["subscribeSetupFlow"]>(),
    troubleshoot: vi.fn<MusicAssistantApi["troubleshoot"]>(),
  },
  authMock: {
    hasScope: vi.fn<(scope: string) => boolean>(),
  },
  copyToClipboardMock: vi.fn(),
  eventbusMock: {
    off: vi.fn(),
    on: vi.fn(),
  },
  providerAddMock: {
    getAddableDependents: vi.fn(),
  },
  routerMock: {
    push: vi.fn(),
    // the hooks the dialog follows the page with, for a test to call
    hooks: [] as ((to: { path: string }, from: { path: string }) => void)[],
    afterEach: vi.fn(),
  },
  saveFileMock: vi.fn(),
  setUserPreferenceMock: vi.fn(async () => true),
  storeMock: {
    dialogActive: false,
    currentUser: undefined as
      { preferences: Record<string, unknown> } | undefined,
  },
  toastMock: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

let launchSetupFlow:
  ((event: SetupFlowDialogEvent) => Promise<void>) | undefined;

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  ConnectionState: {
    AUTHENTICATED: "authenticated",
  },
}));

vi.mock("@/plugins/eventbus", () => ({
  eventbus: eventbusMock,
}));

vi.mock("@/plugins/auth", () => ({
  authManager: authMock,
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, args?: unknown[]) =>
    args?.length ? `${key}:${args.join(",")}` : key,
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

vi.mock("@/composables/userPreferences", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/composables/userPreferences")>()),
  setUserPreference: setUserPreferenceMock,
}));

vi.mock("@/helpers/utils", async (importOriginal) => {
  const { getExternalLinkUrl, isEmbeddedImage } =
    await importOriginal<typeof import("@/helpers/utils")>();
  return {
    copyToClipboard: copyToClipboardMock,
    getExternalLinkUrl,
    isEmbeddedImage,
  };
});

vi.mock("@/helpers/save_file", () => ({
  saveFile: saveFileMock,
}));

vi.mock("@/helpers/provider_add", () => providerAddMock);

vi.mock("@/views/settings/ConfigEntryRow.vue", () => ({
  default: {
    name: "ConfigEntryRow",
    props: ["confEntry", "disabled", "error", "inlineHelp"],
    template: "<div />",
  },
}));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRouter: () => routerMock,
  };
});

vi.mock("vue-sonner", () => ({
  toast: toastMock,
}));

// shallowMount would stub the step copy away; render it as plain text instead
// so the assertions below keep seeing it
const originalStubs = config.global.stubs;
config.global.stubs = {
  ...originalStubs,
  MarkdownText: {
    props: ["text"],
    template: "<div>{{ text }}</div>",
  },
};

afterAll(() => {
  config.global.stubs = originalStubs;
});

beforeEach(() => {
  vi.clearAllMocks();
  launchSetupFlow = undefined;
  storeMock.currentUser = { preferences: { expert_mode: false } };
  routerMock.hooks = [];
  routerMock.afterEach.mockImplementation(
    (hook: (typeof routerMock.hooks)[number]) => {
      routerMock.hooks.push(hook);
      return vi.fn();
    },
  );
  apiMock.subscribeSetupFlow.mockReturnValue(vi.fn());
  authMock.hasScope.mockReturnValue(true);
  providerAddMock.getAddableDependents.mockResolvedValue([]);
  eventbusMock.on.mockImplementation(
    (event: string, callback: typeof launchSetupFlow) => {
      if (event === "setupFlowDialog") {
        launchSetupFlow = callback;
      }
    },
  );
});

describe("SetupFlowDialog", () => {
  it.each([FlowStepType.FINISH, FlowStepType.ABORT])(
    "notifies reconfigure callers when the flow ends with %s",
    async (type) => {
      apiMock.reconfigureProvider.mockResolvedValue(terminalStep(type));
      const onFlowEnded = vi.fn();
      shallowMount(SetupFlowDialog);

      await launchSetupFlow?.({
        kind: "reconfigure",
        instanceId: "spotify--test",
        onFlowEnded,
      });
      await flushPromises();

      expect(onFlowEnded).toHaveBeenCalledOnce();
    },
  );

  it.each([
    { type: FlowStepType.FINISH, finished: true },
    { type: FlowStepType.ABORT, finished: false },
  ])(
    "reports finished=$finished when a player flow ends with $type",
    async ({ type, finished }) => {
      apiMock.setupPlayer.mockResolvedValue(terminalStep(type));
      const onFlowEnded = vi.fn();
      shallowMount(SetupFlowDialog);

      await launchSetupFlow?.({
        kind: "player",
        playerId: "player-1",
        onFlowEnded,
      });
      await flushPromises();

      expect(onFlowEnded).toHaveBeenCalledExactlyOnceWith(finished);
    },
  );

  it.each([
    [
      "player",
      { kind: "player", playerId: "player-1" },
      "settings.setup_flow.setup_title:Living Room",
    ],
    [
      "reconfigure",
      { kind: "reconfigure", instanceId: "spotify--test" },
      "settings.setup_flow.reconfigure_title:Spotify",
    ],
  ] as [string, SetupFlowDialogEvent, string][])(
    "heads a %s flow with the name of what it sets up",
    async (_kind, event, expected) => {
      const wrapper = await mountHeader(event);

      expect(headerText(wrapper, "dialog-title-stub")).toBe(expected);
    },
  );

  // the id is all the launch event carries, so an unknown target must still read sanely
  it("heads a player flow with an unnamed title when the player is unknown", async () => {
    const wrapper = await mountHeader({
      kind: "player",
      playerId: "player-gone",
    });

    expect(headerText(wrapper, "dialog-title-stub")).toBe(
      "settings.setup_flow.setup_player_title",
    );
  });

  it("heads a reconfigure flow with the name it was given when the source is not loaded", async () => {
    const wrapper = await mountHeader({
      kind: "reconfigure",
      instanceId: "spotify--gone",
      name: "My Spotify",
    });

    expect(headerText(wrapper, "dialog-title-stub")).toBe(
      "settings.setup_flow.reconfigure_title:My Spotify",
    );
  });

  it("puts the step's own title under the flow title", async () => {
    const wrapper = await mountHeader(
      { kind: "player", playerId: "player-1" },
      { ...formStep(), title: "Enter the pairing code" },
    );

    expect(headerText(wrapper, "dialog-description-stub")).toBe(
      "Enter the pairing code",
    );
  });

  it.each([
    ["form", { ...formStep(), description: "Register https://example.com/cb" }],
    ["external", { ...terminalStep(FlowStepType.EXTERNAL), description: "Go" }],
    ["progress", progressStep("Waiting for the device")],
    ["finish", { ...terminalStep(FlowStepType.FINISH), description: "Done" }],
    ["abort", { ...terminalStep(FlowStepType.ABORT), reason: "Token expired" }],
  ] as [string, SetupFlowStep][])(
    "lets the user select the text of a %s step",
    async (_type, step) => {
      const wrapper = await mountHeader(
        { kind: "reconfigure", instanceId: "spotify--test" },
        step,
      );
      const text = step.description ?? step.progress_text ?? step.reason;

      const body = wrapper
        .findAll("div")
        .find((el) => el.element.childElementCount === 0 && el.text() === text);
      expect(body?.classes()).toEqual(
        expect.arrayContaining(["select-text", "[&_*]:select-text"]),
      );
    },
  );

  it.each([
    ["an embedded", "data:image/png;base64,iVBORw0KGgo=", true],
    ["a remote", "https://example.com/qr.png", false],
  ])(
    "draws %s step image only when it is embedded",
    async (_kind, image, drawn) => {
      const wrapper = await mountHeader(
        { kind: "reconfigure", instanceId: "spotify--test" },
        { ...progressStep("Scan the code"), image },
      );

      expect(wrapper.find("img").exists()).toBe(drawn);
    },
  );

  it("leaves the subtitle out when the step brings no title", async () => {
    const wrapper = await mountHeader({ kind: "player", playerId: "player-1" });

    expect(
      wrapper
        .find("dialog-header-stub")
        .find("dialog-description-stub")
        .exists(),
    ).toBe(false);
  });

  it("copies an external step's copy text", async () => {
    copyToClipboardMock.mockResolvedValue(true);
    apiMock.setupPlayer.mockResolvedValue({
      ...terminalStep(FlowStepType.EXTERNAL),
      copy_text: "123456",
    });
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });

    await launchSetupFlow?.({ kind: "player", playerId: "player-1" });
    await wrapper
      .get('[aria-label="settings.setup_flow.copy"]')
      .trigger("click");

    expect(copyToClipboardMock).toHaveBeenCalledExactlyOnceWith("123456");
    expect(toastMock.success).toHaveBeenCalledOnce();
  });

  it("copies a form step's copy text", async () => {
    copyToClipboardMock.mockResolvedValue(true);
    apiMock.setupPlayer.mockResolvedValue({
      ...terminalStep(FlowStepType.FORM),
      copy_text: "https://example.com/auth",
      entries: [],
    });
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });

    await launchSetupFlow?.({ kind: "player", playerId: "player-1" });
    await wrapper
      .get('[aria-label="settings.setup_flow.copy"]')
      .trigger("click");

    expect(copyToClipboardMock).toHaveBeenCalledExactlyOnceWith(
      "https://example.com/auth",
    );
    expect(toastMock.success).toHaveBeenCalledOnce();
  });

  it("shows an error toast when copying an external step's copy text fails", async () => {
    copyToClipboardMock.mockResolvedValue(false);
    apiMock.setupPlayer.mockResolvedValue({
      ...terminalStep(FlowStepType.EXTERNAL),
      copy_text: "123456",
    });
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });

    await launchSetupFlow?.({ kind: "player", playerId: "player-1" });
    await wrapper
      .get('[aria-label="settings.setup_flow.copy"]')
      .trigger("click");

    expect(copyToClipboardMock).toHaveBeenCalledExactlyOnceWith("123456");
    expect(toastMock.error).toHaveBeenCalledExactlyOnceWith(
      "settings.setup_flow.copy_failed",
    );
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("closes without an abort when a flow finishes silently", async () => {
    apiMock.setupPlayer.mockResolvedValue({
      ...terminalStep(FlowStepType.FINISH),
      step_id: SILENT_FINISH_STEP_ID,
    });
    const onFlowEnded = vi.fn();
    shallowMount(SetupFlowDialog);

    await launchSetupFlow?.({
      kind: "player",
      playerId: "player-1",
      onFlowEnded,
    });
    await flushPromises();

    expect(onFlowEnded).toHaveBeenCalledExactlyOnceWith(true);
    expect(storeMock.dialogActive).toBe(false);
    expect(apiMock.abortSetupFlow).not.toHaveBeenCalled();
  });

  it("keeps the pushed step when a stale submit response lands after it", async () => {
    apiMock.reconfigureProvider.mockResolvedValue(formStep());
    let resolveSubmit: (step: SetupFlowStep) => void = () => {};
    apiMock.submitSetupFlow.mockReturnValue(
      new Promise<SetupFlowStep>((resolve) => {
        resolveSubmit = resolve;
      }),
    );
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });

    await launchSetupFlow?.({
      kind: "reconfigure",
      instanceId: "spotify--test",
      onFlowEnded: vi.fn(),
    });
    await flushPromises();

    const pushStep = apiMock.subscribeSetupFlow.mock.calls[0][1] as (
      step: SetupFlowStep,
    ) => void;
    await wrapper.find("form").trigger("submit");

    // the server pushes the follow-up step before the submit call comes back
    pushStep(progressStep("pushed"));
    await flushPromises();
    resolveSubmit(progressStep("submitted"));
    await flushPromises();

    expect(wrapper.text()).toContain("pushed");
    expect(wrapper.text()).not.toContain("submitted");
  });

  it("still applies the submit response when the same step is re-served", async () => {
    apiMock.reconfigureProvider.mockResolvedValue(formStep());
    let resolveSubmit: (step: SetupFlowStep) => void = () => {};
    apiMock.submitSetupFlow.mockReturnValue(
      new Promise<SetupFlowStep>((resolve) => {
        resolveSubmit = resolve;
      }),
    );
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });

    await launchSetupFlow?.({
      kind: "reconfigure",
      instanceId: "spotify--test",
      onFlowEnded: vi.fn(),
    });
    await flushPromises();

    const pushStep = apiMock.subscribeSetupFlow.mock.calls[0][1] as (
      step: SetupFlowStep,
    ) => void;
    await wrapper.find("form").trigger("submit");

    // a reconcile re-serving the current step must not count as moving on
    pushStep(formStep());
    await flushPromises();
    resolveSubmit(progressStep("submitted"));
    await flushPromises();

    expect(wrapper.text()).toContain("submitted");
  });

  it("hides an alert while its dependency is unmet, but keeps the input", async () => {
    apiMock.reconfigureProvider.mockResolvedValue(
      formStep([
        entry({ key: "enable_feature", type: ConfigEntryType.BOOLEAN }),
        entry({
          key: "feature_warning",
          type: ConfigEntryType.ALERT,
          depends_on: "enable_feature",
          depends_on_value: true,
        }),
        entry({
          key: "feature_detail",
          type: ConfigEntryType.STRING,
          depends_on: "enable_feature",
          depends_on_value: true,
        }),
      ]),
    );
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });

    await launchSetupFlow?.({
      kind: "reconfigure",
      instanceId: "spotify--test",
      onFlowEnded: vi.fn(),
    });
    await flushPromises();

    const rows = wrapper.findAllComponents({ name: "ConfigEntryRow" });
    expect(
      rows.map((row) => (row.props("confEntry") as ConfigEntry).key),
    ).toEqual(["enable_feature", "feature_detail"]);
    expect(rows[0].props("disabled")).toBe(false);
    expect(rows[1].props("disabled")).toBe(true);
  });

  it("gates an entry whose dependency key is not in the step", async () => {
    apiMock.reconfigureProvider.mockResolvedValue(
      formStep([
        entry({
          key: "feature_warning",
          type: ConfigEntryType.ALERT,
          depends_on: "typo_in_this_key",
        }),
        entry({
          key: "feature_detail",
          type: ConfigEntryType.STRING,
          depends_on: "typo_in_this_key",
        }),
      ]),
    );
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });

    await launchSetupFlow?.({
      kind: "reconfigure",
      instanceId: "spotify--test",
      onFlowEnded: vi.fn(),
    });
    await flushPromises();

    const rows = wrapper.findAllComponents({ name: "ConfigEntryRow" });
    expect(
      rows.map((row) => (row.props("confEntry") as ConfigEntry).key),
    ).toEqual(["feature_detail"]);
    expect(rows[0].props("disabled")).toBe(true);
  });

  it("offers the next step despite a required entry behind an unmet dependency", async () => {
    const wrapper = await mountFormStep([
      entry({ key: "use_proxy", type: ConfigEntryType.BOOLEAN, value: false }),
      entry({
        key: "proxy_url",
        type: ConfigEntryType.STRING,
        required: true,
        depends_on: "use_proxy",
      }),
    ]);

    expect(submitDisabled(wrapper)).toBe(false);
  });

  it("withholds the next step once that dependency is met", async () => {
    const wrapper = await mountFormStep([
      entry({ key: "use_proxy", type: ConfigEntryType.BOOLEAN, value: true }),
      entry({
        key: "proxy_url",
        type: ConfigEntryType.STRING,
        required: true,
        depends_on: "use_proxy",
      }),
    ]);

    expect(submitDisabled(wrapper)).toBe(true);
  });

  it("submits a lone choice step as soon as an option is picked", async () => {
    apiMock.submitSetupFlow.mockResolvedValue(progressStep("submitted"));
    const wrapper = await mountFormStep([choiceEntry()]);

    await pickOption(wrapper, "b");

    expect(apiMock.submitSetupFlow).toHaveBeenCalledWith("flow-1", {
      method: "b",
    });
  });

  it("still auto-advances past a label sitting beside the choice", async () => {
    apiMock.submitSetupFlow.mockResolvedValue(progressStep("submitted"));
    const wrapper = await mountFormStep([
      entry({ key: "intro", type: ConfigEntryType.LABEL }),
      choiceEntry(),
    ]);

    await pickOption(wrapper, "b");

    expect(apiMock.submitSetupFlow).toHaveBeenCalledOnce();
  });

  it("drops the confirm button from a step that submits on pick", async () => {
    const wrapper = await mountFormStep([choiceEntry()]);

    expect(stepFooterLabels(wrapper)).toEqual(["cancel"]);
  });

  it("shows progress while a step that submits on pick is in flight", async () => {
    apiMock.submitSetupFlow.mockReturnValue(
      new Promise<SetupFlowStep>(() => {}),
    );
    const wrapper = await mountFormStep([choiceEntry()]);

    await pickOption(wrapper, "b");

    expect(
      wrapper.find("dialog-footer-stub").findAll("spinner-stub"),
    ).toHaveLength(1);
  });

  it("leaves an optional choice to the confirm button", async () => {
    const wrapper = await mountFormStep([
      { ...choiceEntry(), required: false },
    ]);

    await pickOption(wrapper, "b");

    expect(apiMock.submitSetupFlow).not.toHaveBeenCalled();
    expect(stepFooterLabels(wrapper)).toEqual([
      "cancel",
      "settings.setup_flow.next",
    ]);
  });

  it("ignores a hidden field when deciding to submit on pick", async () => {
    apiMock.submitSetupFlow.mockResolvedValue(progressStep("submitted"));
    const wrapper = await mountFormStep([
      entry({ key: "token", type: ConfigEntryType.STRING, hidden: true }),
      choiceEntry(),
    ]);

    await pickOption(wrapper, "b");

    expect(apiMock.submitSetupFlow).toHaveBeenCalledOnce();
  });

  it("waits for the button when a second field shares the form", async () => {
    const wrapper = await mountFormStep([
      choiceEntry(),
      entry({ key: "note", type: ConfigEntryType.STRING }),
    ]);

    await pickOption(wrapper, "b");

    expect(apiMock.submitSetupFlow).not.toHaveBeenCalled();
  });
});

describe("SetupFlowDialog guidance", () => {
  afterEach(() => {
    apiMock.getProviderManifest.mockReset();
  });

  it("writes the help of its fields out and hands each its own error", async () => {
    const wrapper = await mountStep({
      ...formStep([
        entry({ key: "server", type: ConfigEntryType.STRING }),
        entry({ key: "token", type: ConfigEntryType.SECURE_STRING }),
      ]),
      errors: { token: "Refused" },
    });

    const rows = wrapper.findAllComponents({ name: "ConfigEntryRow" });
    expect(rows.map((row) => row.props("inlineHelp"))).toEqual(["", ""]);
    expect(rows.map((row) => row.props("error"))).toEqual([
      undefined,
      "Refused",
    ]);
    // the field shows it, so the dialog does not repeat it
    expect(wrapper.text()).not.toContain("Refused");
  });

  it("explains a progress step above its image", async () => {
    const wrapper = await mountStep({
      ...progressStep("Waiting for the scan"),
      title: "Scan to sign in",
      description: "Scan the code with the app.",
      image: "data:image/png;base64,iVBORw0KGgo=",
    });

    expect(headerText(wrapper, "dialog-description-stub")).toBe(
      "Scan to sign in",
    );
    const body = wrapper.html();
    const positions = [
      "Scan the code with the app.",
      "<img",
      "Waiting for the scan",
    ].map((part) => body.indexOf(part));
    expect(positions).not.toContain(-1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("leaves the explanation out of a progress step without one", async () => {
    const wrapper = await mountStep(progressStep("Waiting for the scan"));

    expect(wrapper.findAllComponents({ name: "MarkdownText" })).toHaveLength(0);
    expect(wrapper.text().split("Waiting for the scan")).toHaveLength(2);
  });

  it.each([FlowStepType.FORM, FlowStepType.EXTERNAL, FlowStepType.ABORT])(
    "links to the documentation of the provider on a %s step",
    async (type) => {
      apiMock.getProviderManifest.mockReturnValue(documentedManifest());

      const wrapper = await mountStep(terminalStep(type));

      expect(docsLink(wrapper).attributes("href")).toBe(
        "https://example.com/docs",
      );
      expect(docsLink(wrapper).attributes("target")).toBe("_blank");
      expect(apiMock.getProviderManifest).toHaveBeenCalledWith("spotify");
    },
  );

  it.each([FlowStepType.PROGRESS, FlowStepType.FINISH])(
    "leaves the documentation out of a %s step",
    async (type) => {
      apiMock.getProviderManifest.mockReturnValue(documentedManifest());

      const wrapper = await mountStep(terminalStep(type));

      expect(docsLink(wrapper).exists()).toBe(false);
    },
  );

  it("links to the documentation while a provider is added", async () => {
    apiMock.getProviderManifest.mockReturnValue(documentedManifest());
    apiMock.setupProvider.mockResolvedValue(formStep());
    const wrapper = mountDocumented();

    await launchSetupFlow?.({ kind: "provider", domain: "tidal" });
    await flushPromises();

    expect(docsLink(wrapper).exists()).toBe(true);
    expect(apiMock.getProviderManifest).toHaveBeenCalledWith("tidal");
  });

  it("links to the documentation of a provider that is not loaded", async () => {
    apiMock.getProviderManifest.mockImplementation((domain) =>
      domain === "tidal" ? documentedManifest() : undefined,
    );
    apiMock.reconfigureProvider.mockResolvedValue(formStep());
    const wrapper = mountDocumented();

    await launchSetupFlow?.({ kind: "reconfigure", instanceId: "tidal--gone" });
    await flushPromises();

    expect(docsLink(wrapper).exists()).toBe(true);
  });

  it("leaves the documentation out for a provider without any", async () => {
    apiMock.getProviderManifest.mockReturnValue(providerManifest());

    const wrapper = await mountStep(formStep());

    expect(docsLink(wrapper).exists()).toBe(false);
  });

  it("leaves the documentation out of the troubleshooter", async () => {
    apiMock.getProviderManifest.mockReturnValue(documentedManifest());
    apiMock.troubleshoot.mockResolvedValue(formStep());
    const wrapper = mountDocumented();

    await launchSetupFlow?.({
      kind: "troubleshoot",
      instanceId: "spotify--test",
    });
    await flushPromises();

    expect(docsLink(wrapper).exists()).toBe(false);
  });

  it("starts a new step at its text, with the focus in the first field", async () => {
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    const next = {
      ...formStep([entry({ key: "token", type: ConfigEntryType.STRING })]),
      step_id: "token",
    };
    apiMock.submitSetupFlow.mockResolvedValue(next);
    const wrapper = await mountStep(
      formStep([entry({ key: "server", type: ConfigEntryType.STRING })]),
      { ConfigEntryRow: { template: "<input />" } },
    );
    const body = wrapper.get(".overflow-y-auto").element;
    body.scrollTop = 200;
    focus.mockClear();

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(body.scrollTop).toBe(0);
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(focus.mock.contexts[0]).toBe(wrapper.get("input").element);
    focus.mockRestore();
  });

  it.each([FlowStepType.EXTERNAL, FlowStepType.PROGRESS])(
    "shows the text of a following %s step from the top",
    async (type) => {
      apiMock.submitSetupFlow.mockResolvedValue({
        ...formStep(),
        step_id: "next",
        type,
      });
      const wrapper = await mountStep(
        formStep([entry({ key: "server", type: ConfigEntryType.STRING })]),
      );
      const body = wrapper.get(".overflow-y-auto").element;
      body.scrollTop = 200;

      await wrapper.get("form").trigger("submit");
      await flushPromises();

      expect(wrapper.find("form").exists()).toBe(false);
      expect(body.scrollTop).toBe(0);
    },
  );

  it("focuses the first field of a step that is pushed ahead of the response", async () => {
    let push: (step: SetupFlowStep) => void = () => {};
    apiMock.subscribeSetupFlow.mockImplementation((_flowId, callback) => {
      push = callback;
      return vi.fn();
    });
    const next = {
      ...formStep([entry({ key: "token", type: ConfigEntryType.STRING })]),
      step_id: "token",
    };
    let respond: (step: SetupFlowStep) => void = () => {};
    apiMock.submitSetupFlow.mockReturnValue(
      new Promise((resolve) => (respond = resolve)),
    );
    const wrapper = await mountStep(
      formStep([entry({ key: "server", type: ConfigEntryType.STRING })]),
      {
        ConfigEntryRow: {
          props: ["disabled"],
          template: "<input :disabled='disabled' />",
        },
      },
    );
    // a disabled field can not take the focus
    const focused: boolean[] = [];
    const focus = vi
      .spyOn(HTMLElement.prototype, "focus")
      .mockImplementation(function (this: HTMLElement) {
        focused.push(!(this as HTMLInputElement).disabled);
      });

    await wrapper.get("form").trigger("submit");
    push(next);
    await flushPromises();
    expect(focused).toEqual([false]);

    respond(next);
    await flushPromises();
    expect(focused).toEqual([false, true]);
    focus.mockRestore();
  });

  it("leaves another setup alone when the response of a closed one arrives", async () => {
    let respond: (step: SetupFlowStep) => void = () => {};
    apiMock.submitSetupFlow.mockReturnValue(
      new Promise((resolve) => (respond = resolve)),
    );
    const step = formStep([
      entry({ key: "server", type: ConfigEntryType.STRING }),
    ]);
    const wrapper = await mountStep(step, {
      ConfigEntryRow: { template: "<input />" },
    });
    await wrapper.get("form").trigger("submit");

    apiMock.abortSetupFlow.mockResolvedValue(undefined);
    apiMock.setupProvider.mockResolvedValue({ ...step, flow_id: "flow-2" });
    await launchSetupFlow?.({ kind: "provider", domain: "spotify" });
    await flushPromises();
    const body = wrapper.get(".overflow-y-auto").element;
    body.scrollTop = 200;
    const focus = vi.spyOn(HTMLElement.prototype, "focus");

    respond({ ...step, step_id: "next" });
    await flushPromises();

    expect(body.scrollTop).toBe(200);
    expect(focus).not.toHaveBeenCalled();
    focus.mockRestore();
  });

  it("stays where it is when the step comes back with an error", async () => {
    const step = formStep([
      entry({ key: "server", type: ConfigEntryType.STRING }),
    ]);
    apiMock.submitSetupFlow.mockResolvedValue({
      ...step,
      errors: { server: "Refused" },
    });
    const wrapper = await mountStep(step);
    const body = wrapper.get(".overflow-y-auto").element;
    body.scrollTop = 200;

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(body.scrollTop).toBe(200);
  });

  describe("a press in the step", () => {
    // whether the field that has the focus loses it to what is pressed
    const leavesField = (element: Element) => {
      const press = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
      });
      element.dispatchEvent(press);
      return !press.defaultPrevented;
    };

    const mountPressable = () => {
      apiMock.getProviderManifest.mockReturnValue(documentedManifest());
      return mountStep(
        {
          ...formStep([advancedEntry()]),
          description: "Get a token",
          copy_text: "https://example.com/callback",
        },
        {
          MarkdownText: {
            template:
              "<p data-testid='text'>Get a <a href='https://example.com'><b>token</b></a></p>",
          },
        },
      );
    };

    it.each([
      ["a link in the text", "[data-testid='text'] b"],
      ["the documentation", "[data-testid='setup-flow-documentation']"],
      ["the copy button", "[aria-label='settings.setup_flow.copy']"],
      ["the advanced button", "[data-testid='setup-flow-advanced']"],
    ])("on %s keeps the focus in the field", async (_name, selector) => {
      const wrapper = await mountPressable();

      expect(leavesField(wrapper.get(selector).element)).toBe(false);
    });

    // whether an empty field notices that it loses the focus
    const noticesBlur = async (options: {
      pressed: boolean;
      value?: string;
      next: (wrapper: VueWrapper) => Element | null;
    }) => {
      const onBlur = vi.fn();
      const wrapper = await mountStep(
        formStep([entry({ key: "server", type: ConfigEntryType.STRING })]),
        {
          ConfigEntryRow: {
            setup: () => ({ value: options.value ?? "" }),
            template: "<div><input :value='value' /></div>",
          },
        },
      );
      // no pointer to press with here, so say what the browser would
      vi.spyOn(
        wrapper.get(".overflow-y-auto").element,
        "matches",
      ).mockReturnValue(options.pressed);
      const { element } = wrapper.get("input");
      element.addEventListener("blur", onBlur);
      element.dispatchEvent(
        new FocusEvent("blur", { relatedTarget: options.next(wrapper) }),
      );
      return onBlur.mock.calls.length === 1;
    };
    const dialogItself = (wrapper: VueWrapper) =>
      wrapper.get("dialog-content-stub").element;

    it.each([
      ["the dialog", dialogItself],
      ["nothing", () => null],
    ])(
      "on the text is no reason to flag an empty field when %s takes the focus",
      async (_name, next) => {
        expect(await noticesBlur({ pressed: true, next })).toBe(false);
      },
    );

    it.each([
      [
        "another control takes the focus",
        {
          pressed: true,
          next: (wrapper: VueWrapper) => wrapper.get("button").element,
        },
      ],
      [
        "the press was outside the step",
        { pressed: false, next: dialogItself },
      ],
      [
        "the field holds a value",
        { pressed: true, value: "abc", next: dialogItself },
      ],
    ])("leaves the field when %s", async (_name, options) => {
      expect(await noticesBlur(options)).toBe(true);
    });

    it.each([
      ["the text, which can be selected", "[data-testid='text']"],
      ["the text to copy, which can be selected", "code"],
    ])("on %s goes its usual way", async (_name, selector) => {
      const wrapper = await mountPressable();

      expect(leavesField(wrapper.get(selector).element)).toBe(true);
    });
  });
});

describe("SetupFlowDialog advanced entries", () => {
  const server = () => entry({ key: "server", type: ConfigEntryType.STRING });

  it.each([
    { expert_mode: false },
    { expert_mode: true },
    { "settings.showAdvancedSettings": true },
  ])(
    "tucks them away until a user with %j asks for them",
    async (preferences) => {
      storeMock.currentUser = { preferences };
      const wrapper = await mountFormStep([advancedEntry(), server()]);
      expect(renderedKeys(wrapper)).toEqual(["server"]);
      expect(stepFooterLabels(wrapper)).toContain("settings.advanced");

      await showAdvanced(wrapper);

      expect(renderedKeys(wrapper)).toEqual(["port", "server"]);
      expect(advancedButton(wrapper).exists()).toBe(false);
      expect(setUserPreferenceMock).not.toHaveBeenCalled();
    },
  );

  it("keeps them shown when the step comes back with an error", async () => {
    const step = formStep([server(), advancedEntry()]);
    apiMock.submitSetupFlow.mockResolvedValue({
      ...step,
      errors: { server: "Refused" },
    });
    const wrapper = await mountStep(step);
    await showAdvanced(wrapper);

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(renderedKeys(wrapper)).toEqual(["server", "port"]);
    expect(advancedButton(wrapper).exists()).toBe(false);
  });

  it("tucks those of the next step away again", async () => {
    const step = formStep([server(), advancedEntry()]);
    apiMock.submitSetupFlow.mockResolvedValue({ ...step, step_id: "next" });
    const wrapper = await mountStep(step);
    await showAdvanced(wrapper);

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(renderedKeys(wrapper)).toEqual(["server"]);
    expect(advancedButton(wrapper).exists()).toBe(true);
  });

  it("offers those that are left when one shows by itself", async () => {
    const wrapper = await mountFormStep([
      advancedEntry({ key: "path" }),
      server(),
      advancedEntry({ required: true }),
    ]);
    expect(renderedKeys(wrapper)).toEqual(["server", "port"]);

    await showAdvanced(wrapper);

    expect(renderedKeys(wrapper)).toEqual(["path", "server", "port"]);
  });

  it.each([
    ["none", []],
    ["only a hidden one", [advancedEntry({ hidden: true })]],
  ])("offers no button with %s", async (_name, extra) => {
    const wrapper = await mountFormStep([server(), ...extra]);

    expect(advancedButton(wrapper).exists()).toBe(false);
  });

  it.each([
    ["moves the focus on to the first revealed field", true, "port"],
    ["leaves the focus where it is after a press", false, "server"],
  ])("%s", async (_name, buttonFocused, focusedKey) => {
    const wrapper = await mountStep(formStep([server(), advancedEntry()]), {
      Button: { template: "<button><slot /></button>" },
      ConfigEntryRow: {
        props: ["confEntry"],
        template: "<div><input :name='confEntry.key' /></div>",
      },
    });
    document.body.append(wrapper.element);
    const field = wrapper.get<HTMLInputElement>("input[name='server']");
    const from = buttonFocused ? advancedButton(wrapper) : field;
    (from.element as HTMLElement).focus();

    await showAdvanced(wrapper);

    expect(document.activeElement?.getAttribute("name")).toBe(focusedKey);
    wrapper.element.remove();
  });

  it("submits the value of one that is tucked away", async () => {
    apiMock.submitSetupFlow.mockResolvedValue(progressStep("submitted"));
    const wrapper = await mountFormStep([
      server(),
      advancedEntry({ value: 8096 }),
    ]);

    await wrapper.get("form").trigger("submit");

    expect(apiMock.submitSetupFlow).toHaveBeenCalledExactlyOnceWith(
      "flow-1",
      expect.objectContaining({ port: 8096 }),
    );
  });

  it.each([
    ["the server refused", { value: 1 }, { port: "Refused" }],
    ["must be filled in", { required: true }, {}],
    [
      "must be filled in and holds an empty text",
      { required: true, type: ConfigEntryType.STRING, value: "" },
      {},
    ],
  ] as [string, Partial<ConfigEntry>, Record<string, string>][])(
    "always shows one that %s",
    async (_name, overrides, errors) => {
      const wrapper = await mountStep({
        ...formStep([server(), advancedEntry(overrides)]),
        errors,
      });

      expect(renderedKeys(wrapper)).toEqual(["server", "port"]);
      expect(advancedButton(wrapper).exists()).toBe(false);
    },
  );

  it.each([
    ["a default", { default_value: 8095 }],
    ["a value", { value: 8095 }],
  ])("tucks a required one with %s away", async (_name, overrides) => {
    const wrapper = await mountFormStep([
      server(),
      advancedEntry({ required: true, ...overrides }),
    ]);

    expect(renderedKeys(wrapper)).toEqual(["server"]);
  });

  it("keeps a required one in place while it is filled in", async () => {
    const wrapper = await mountFormStep([
      server(),
      advancedEntry({ required: true }),
    ]);

    updateValue(wrapper, "port", 8095);
    await flushPromises();

    expect(renderedKeys(wrapper)).toEqual(["server", "port"]);
  });

  it("still submits a lone choice on pick while another is tucked away", async () => {
    apiMock.submitSetupFlow.mockResolvedValue(progressStep("submitted"));
    const wrapper = await mountFormStep([
      choiceEntry(),
      advancedEntry({ value: 8096 }),
    ]);

    await pickOption(wrapper, "b");

    expect(apiMock.submitSetupFlow).toHaveBeenCalledExactlyOnceWith("flow-1", {
      method: "b",
      port: 8096,
    });
  });

  it("waits for the button once the advanced ones share the form", async () => {
    const wrapper = await mountFormStep([choiceEntry(), advancedEntry()]);
    expect(stepFooterLabels(wrapper)).not.toContain("settings.setup_flow.next");
    await showAdvanced(wrapper);

    await pickOption(wrapper, "b");

    expect(apiMock.submitSetupFlow).not.toHaveBeenCalled();
    expect(stepFooterLabels(wrapper)).toContain("settings.setup_flow.next");
  });
});

describe("SetupFlowDialog with dependent providers", () => {
  const MANIFESTS: Record<string, ProviderManifest> = {
    plex: providerManifest({ domain: "plex", name: "Plex" }),
    plex_connect: providerManifest({
      domain: "plex_connect",
      name: "Plex Connect",
      type: ProviderType.PLUGIN,
      description: "Play from the Plex apps.",
      depends_on: "plex",
    }),
  };
  const DEPENDENCY_NOTICE = "[data-testid='setup-flow-dependency-notice']";

  beforeEach(() => {
    apiMock.getProviderManifest.mockImplementation(
      (domain) => MANIFESTS[domain],
    );
  });

  afterEach(() => {
    apiMock.getProviderManifest.mockReset();
    apiMock.setupProvider.mockReset();
    apiMock.submitSetupFlow.mockReset();
  });

  async function launchProvider(event: SetupFlowDialogEvent) {
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });
    await launchSetupFlow?.(event);
    await flushPromises();
    return wrapper;
  }

  const launchPlexFor = (onFlowEnded?: () => void) =>
    launchProvider({
      kind: "provider",
      domain: "plex",
      continueWith: { domain: "plex_connect", onFlowEnded },
    });

  it("continues with the provider that needs it once it is set up", async () => {
    const onFlowEnded = vi.fn();
    apiMock.setupProvider.mockImplementation(async (domain) =>
      domain === "plex" ? formStep() : { ...formStep(), flow_id: "flow-2" },
    );
    apiMock.submitSetupFlow.mockResolvedValue(finishStep("plex--1"));
    const wrapper = await launchPlexFor(onFlowEnded);

    expect(wrapper.find(DEPENDENCY_NOTICE).text()).toBe(
      "settings.setup_flow.dependency_first:Plex Connect,Plex",
    );

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(apiMock.setupProvider.mock.calls).toEqual([
      ["plex"],
      ["plex_connect"],
    ]);
    // the flow of the provider that needs it stands in for the success screen
    expect(headerText(wrapper, "dialog-title-stub")).toBe(
      "settings.setup_flow.setup_title:Plex Connect",
    );
    expect(wrapper.find("h3").exists()).toBe(false);
    expect(wrapper.find(DEPENDENCY_NOTICE).exists()).toBe(false);
    expect(storeMock.dialogActive).toBe(true);
    expect(apiMock.abortSetupFlow).not.toHaveBeenCalled();
    expect(onFlowEnded).not.toHaveBeenCalled();
  });

  it("continues past a provider that is set up in one step, and tells the launch when that flow ends", async () => {
    const onFlowEnded = vi.fn();
    apiMock.setupProvider.mockImplementation(async (domain) =>
      finishStep(`${domain}--1`),
    );

    const wrapper = await launchPlexFor(onFlowEnded);

    expect(apiMock.setupProvider.mock.calls).toEqual([
      ["plex"],
      ["plex_connect"],
    ]);
    expect(wrapper.find("h3").text()).toBe("settings.setup_flow.success_title");
    expect(onFlowEnded).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("ends when the setup of the provider it needs is cancelled", async () => {
    const onFlowEnded = vi.fn();
    apiMock.setupProvider.mockResolvedValue(terminalStep(FlowStepType.ABORT));

    const wrapper = await launchPlexFor(onFlowEnded);

    expect(apiMock.setupProvider).toHaveBeenCalledExactlyOnceWith("plex");
    expect(wrapper.find("h3").text()).toBe("settings.setup_flow.aborted_title");
    expect(wrapper.find(DEPENDENCY_NOTICE).exists()).toBe(false);
    expect(onFlowEnded).not.toHaveBeenCalled();
  });

  it("offers the providers that need it once it is set up", async () => {
    providerAddMock.getAddableDependents.mockResolvedValue([
      MANIFESTS.plex_connect,
    ]);
    apiMock.setupProvider.mockImplementation(async (domain) =>
      domain === "plex" ? finishStep("plex--1") : formStep(),
    );
    const wrapper = await launchProvider({ kind: "provider", domain: "plex" });

    expect(
      providerAddMock.getAddableDependents,
    ).toHaveBeenCalledExactlyOnceWith("plex");
    const offer = wrapper.find("[data-testid='setup-flow-dependents']");
    expect(offer.text()).toContain("settings.setup_flow.dependents_title:Plex");
    expect(offer.text()).toContain("Plex Connect");
    expect(offer.text()).toContain("Play from the Plex apps.");

    await offer
      .find("[data-testid='setup-flow-add-dependent']")
      .trigger("click");
    await flushPromises();

    expect(apiMock.setupProvider).toHaveBeenLastCalledWith("plex_connect");
    expect(headerText(wrapper, "dialog-title-stub")).toBe(
      "settings.setup_flow.setup_title:Plex Connect",
    );
    expect(wrapper.find("[data-testid='setup-flow-dependents']").exists()).toBe(
      false,
    );
  });

  it("offers nothing after a flow that does not add a provider", async () => {
    apiMock.reconfigureProvider.mockResolvedValue(finishStep("plex--1"));

    await launchProvider({ kind: "reconfigure", instanceId: "plex--1" });

    expect(providerAddMock.getAddableDependents).not.toHaveBeenCalled();
  });
});

describe("SetupFlowDialog launched with initial values", () => {
  const localFilesEntries = () => [
    entry({
      key: "content_type",
      type: ConfigEntryType.STRING,
      required: true,
      expanded_options: true,
      options: [
        { title: "Music", value: "music" },
        { title: "Audiobooks", value: "audiobooks" },
      ],
      value: "music",
    }),
    entry({
      key: "path",
      type: ConfigEntryType.FOLDER,
      default_value: "/media",
    }),
  ];

  async function launchLocalFiles() {
    const wrapper = shallowMount(SetupFlowDialog, {
      global: { renderStubDefaultSlot: true },
    });
    await launchSetupFlow?.({
      kind: "provider",
      domain: "filesystem_local",
      initialValues: { path: "/media/nas_music", not_in_step: "ignored" },
    });
    await flushPromises();
    return wrapper;
  }

  it("fills the first form step in by entry key, leaving the rest as served", async () => {
    apiMock.setupProvider.mockResolvedValue(formStep(localFilesEntries()));

    const wrapper = await launchLocalFiles();

    expect(apiMock.setupProvider).toHaveBeenCalledWith("filesystem_local");
    expect(entryValues(wrapper)).toEqual({
      content_type: "music",
      path: "/media/nas_music",
    });
    // shown for the user to confirm, not sent on their behalf
    expect(apiMock.submitSetupFlow).not.toHaveBeenCalled();
  });

  it("leaves a later form step as the server serves it", async () => {
    apiMock.setupProvider.mockResolvedValue(formStep(localFilesEntries()));
    apiMock.submitSetupFlow.mockResolvedValue({
      ...formStep([
        entry({ key: "path", type: ConfigEntryType.STRING, value: "/music" }),
      ]),
      step_id: "second",
    });
    const wrapper = await launchLocalFiles();

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(apiMock.submitSetupFlow).toHaveBeenCalledWith("flow-1", {
      content_type: "music",
      path: "/media/nas_music",
    });
    expect(entryValues(wrapper)).toEqual({ path: "/music" });
  });

  it.each([
    ["that showed its form", true],
    ["whose form is still on its way", false],
  ])(
    "shows the server's values to a launch without values, right after one with values %s",
    async (_case, firstAnswered) => {
      apiMock.abortSetupFlow.mockResolvedValue();
      apiMock.setupProvider
        .mockReturnValueOnce(
          firstAnswered
            ? Promise.resolve(formStep(localFilesEntries()))
            : new Promise<SetupFlowStep>(() => undefined),
        )
        .mockResolvedValueOnce(formStep(localFilesEntries()));
      const wrapper = shallowMount(SetupFlowDialog, {
        global: { renderStubDefaultSlot: true },
      });
      void launchSetupFlow?.({
        kind: "provider",
        domain: "filesystem_local",
        initialValues: { path: "/media/nas_music" },
      });
      await flushPromises();

      await launchSetupFlow?.({ kind: "provider", domain: "filesystem_local" });
      await flushPromises();

      expect(entryValues(wrapper)).toEqual({
        content_type: "music",
        path: "/media",
      });
    },
  );

  it.each([
    [
      "ends the flow when a link takes the user to another page",
      "/settings/system/storage",
      true,
    ],
    ["stays open while the page stays the same", "/discover", false],
  ])("%s", async (_case, to, ends) => {
    apiMock.abortSetupFlow.mockResolvedValue();
    apiMock.setupProvider.mockResolvedValue(formStep(localFilesEntries()));
    shallowMount(SetupFlowDialog);
    await launchSetupFlow?.({ kind: "provider", domain: "filesystem_local" });
    await flushPromises();

    for (const hook of routerMock.hooks)
      hook({ path: to }, { path: "/discover" });

    expect(apiMock.abortSetupFlow).toHaveBeenCalledTimes(ends ? 1 : 0);
    expect(storeMock.dialogActive).toBe(!ends);
  });

  it("tells a provider flow that it finished", async () => {
    apiMock.setupProvider.mockResolvedValue(terminalStep(FlowStepType.FINISH));
    const onFlowEnded = vi.fn();
    shallowMount(SetupFlowDialog);

    await launchSetupFlow?.({
      kind: "provider",
      domain: "filesystem_local",
      onFlowEnded,
    });
    await flushPromises();

    expect(onFlowEnded).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe("SetupFlowDialog troubleshooting", () => {
  const REPORT_RESULT = {
    player_id: "player-1",
    domain: "chromecast",
    instance_id: "",
    problem: "pause_between_tracks",
    summary: "A pause or stop between tracks",
    details: "Device: Google Nest Mini\nPlays through: Chromecast",
    description: "",
    ai_analysis: "",
  };

  beforeEach(() => {
    apiMock.getProviderManifest.mockImplementation((domain) =>
      domain === "chromecast" || domain === "chromecast--1"
        ? providerManifest({ domain: "chromecast", name: "Chromecast" })
        : undefined,
    );
  });

  afterEach(() => {
    apiMock.getProviderManifest.mockReset();
    vi.unstubAllGlobals();
  });

  it.each([
    [
      "a player",
      { playerId: "player-1" },
      { player_id: "player-1" },
      "settings.setup_flow.troubleshoot_title:Living Room",
    ],
    [
      "a provider",
      { instanceId: "spotify--test" },
      { instance_id: "spotify--test" },
      "settings.setup_flow.troubleshoot_title:Spotify",
    ],
    [
      "a provider that is not loaded",
      { instanceId: "spotify--gone", name: "My Spotify" },
      { instance_id: "spotify--gone" },
      "settings.setup_flow.troubleshoot_title:My Spotify",
    ],
    [
      "picking a player",
      { area: "player" },
      { area: "player" },
      "settings.troubleshoot",
    ],
    ["what the problem is about", {}, {}, "settings.troubleshoot"],
  ] as [string, Partial<SetupFlowDialogEvent>, object, string][])(
    "starts the troubleshooter at %s",
    async (_start, start, args, title) => {
      const wrapper = await mountTroubleshooter(formStep(), start);

      expect(apiMock.troubleshoot).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining(args),
      );
      expect(
        Object.values(apiMock.troubleshoot.mock.calls[0][0] ?? {}).filter(
          Boolean,
        ),
      ).toHaveLength(Object.keys(args).length);
      expect(headerText(wrapper, "dialog-title-stub")).toBe(title);
    },
  );

  it("shows the icon of a provider that is not loaded by its id", async () => {
    const wrapper = await mountTroubleshooter(formStep(), {
      instanceId: "spotify--gone",
    });

    expect(
      wrapper.findComponent({ name: "ProviderIcon" }).props("domain"),
    ).toBe("spotify");
  });

  it("leaves out a step title that repeats the dialog title", async () => {
    const wrapper = await mountTroubleshooter(
      { ...formStep(), step_id: "area", title: "settings.troubleshoot" },
      {},
    );

    expect(
      wrapper
        .find("dialog-header-stub")
        .find("dialog-description-stub")
        .exists(),
    ).toBe(false);
  });

  it("hands a provider that needs a new sign-in over to its reconfigure flow", async () => {
    const onFlowEnded = vi.fn();
    apiMock.reconfigureProvider.mockResolvedValue(formStep());
    apiMock.submitSetupFlow.mockResolvedValue({
      ...terminalStep(FlowStepType.FINISH),
      step_id: "reconfigure",
      result: { instance_id: "spotify--test" },
    });
    const wrapper = await mountTroubleshooter(formStep([choiceEntry()]), {
      instanceId: "spotify--test",
      name: "My Spotify",
      onFlowEnded,
    });

    await pickOption(wrapper, "a");
    await flushPromises();

    expect(apiMock.reconfigureProvider).toHaveBeenCalledExactlyOnceWith(
      "spotify--test",
    );
    expect(headerText(wrapper, "dialog-title-stub")).toBe(
      "settings.setup_flow.reconfigure_title:My Spotify",
    );
    // the reconfigure flow reports to the launch once it ends
    expect(onFlowEnded).not.toHaveBeenCalled();
  });

  it("hands a player that is out of sync over to the Sendspin Sync page", async () => {
    const onFlowEnded = vi.fn();
    apiMock.submitSetupFlow.mockResolvedValue(sendspinSyncStep());
    const wrapper = await mountTroubleshooter(
      { ...formStep([choiceEntry()]), step_id: "choose_fix" },
      { playerId: "player-1", onFlowEnded },
    );

    await pickOption(wrapper, "a");
    await flushPromises();

    expect(routerMock.push).toHaveBeenCalledExactlyOnceWith({
      name: "sendspin-sync",
    });
    expect(storeMock.dialogActive).toBe(false);
    expect(wrapper.find("h3").exists()).toBe(false);
    expect(apiMock.abortSetupFlow).not.toHaveBeenCalled();
    // it ended like the endings that explain how things stand, with nothing saved
    expect(onFlowEnded).toHaveBeenCalledExactlyOnceWith(true);
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("goes straight on to the other option where Sendspin Sync can not run", async () => {
    allowMicrophone(false);
    const delayStep = { ...formStep(), step_id: "change_settings" };
    apiMock.submitSetupFlow
      .mockResolvedValueOnce(syncChoiceStep())
      .mockResolvedValueOnce(delayStep);
    const wrapper = await mountTroubleshooter(formStep([choiceEntry()]));
    const pushStep = apiMock.subscribeSetupFlow.mock.calls[0][1] as (
      step: SetupFlowStep,
    ) => void;

    await pickOption(wrapper, "a");
    // the server pushes the step as well, which is answered already
    pushStep(syncChoiceStep());
    await flushPromises();

    expect(apiMock.submitSetupFlow).toHaveBeenCalledTimes(2);
    expect(apiMock.submitSetupFlow).toHaveBeenLastCalledWith("flow-1", {
      troubleshoot_out_of_sync_fix: "change_settings",
    });
    expect(entryValues(wrapper)).toEqual({});
    expect(routerMock.push).not.toHaveBeenCalled();
  });

  it("offers Sendspin Sync where the browser can open a microphone", async () => {
    allowMicrophone(true);
    apiMock.submitSetupFlow.mockResolvedValueOnce(syncChoiceStep());
    const wrapper = await mountTroubleshooter(formStep([choiceEntry()]));

    await pickOption(wrapper, "a");

    expect(apiMock.submitSetupFlow).toHaveBeenCalledTimes(1);
    expect(entryValues(wrapper)).toEqual({
      troubleshoot_out_of_sync_fix: null,
    });
  });

  it("shows the Sendspin Sync step of a flow that is not the troubleshooter", async () => {
    const wrapper = await mountHeader(
      { kind: "player", playerId: "player-1" },
      sendspinSyncStep(),
    );

    expect(routerMock.push).not.toHaveBeenCalled();
    expect(storeMock.dialogActive).toBe(true);
    expect(wrapper.text()).toContain("Open it from the settings.");
  });

  it.each([
    ["saved", "success", CircleCheck],
    ["provider_saved", "success", CircleCheck],
    ["fixed", "success", CircleCheck],
    ["rate_limited", "neutral", Info],
    ["sync_retried", "neutral", Info],
    ["sync_running", "neutral", Info],
    [REPORT_ISSUE_STEP_ID, "neutral", LifeBuoy],
  ])(
    "ends on %s with the server's text and a %s icon",
    async (stepId, _kind, icon) => {
      const wrapper = await mountTroubleshooter({
        ...terminalStep(FlowStepType.FINISH),
        step_id: stepId,
        title: "Too many requests for now",
        description: "This clears by itself.",
        result: stepId === REPORT_ISSUE_STEP_ID ? REPORT_RESULT : {},
      });

      expect(wrapper.find("h3").text()).toBe("Too many requests for now");
      expect(wrapper.text()).toContain("This clears by itself.");
      const icons = [CircleCheck, Info, LifeBuoy];
      expect(
        icons.filter((candidate) => wrapper.findComponent(candidate).exists()),
      ).toEqual([icon]);
    },
  );

  it("offers to download the diagnostics and to report the problem on GitHub", async () => {
    const wrapper = await mountTroubleshooter(reportStep(REPORT_RESULT));

    const diagnostics = wrapper.get(
      '[data-testid="problem-report-diagnostics"]',
    );
    expect(diagnostics.text()).toBe("settings.download_diagnostics");
    expect(wrapper.get('[data-testid="problem-report-privacy"]').text()).toBe(
      "settings.download_diagnostics_privacy",
    );
    const github = wrapper.get('[data-testid="problem-report-github"]');
    expect(github.text()).toBe("settings.setup_flow.report_on_github");
    expect(github.attributes()).toMatchObject({
      target: "_blank",
      rel: "noopener noreferrer",
    });
    const url = new URL(github.attributes("href") ?? "");
    expect(`${url.origin}${url.pathname}`).toBe(
      "https://github.com/music-assistant/support/issues/new",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: "1_bug_report.yml",
      labels: "triage,chromecast",
      title: "Chromecast: A pause or stop between tracks",
      version: "2.10.0b5",
      additional: REPORT_RESULT.details,
    });
    expect(stepFooterLabels(wrapper)).toEqual(["settings.setup_flow.done"]);
    expect(
      wrapper.find('[data-testid="problem-report-maintainer"]').exists(),
    ).toBe(false);
  });

  it("reports a problem with a community provider to its maintainer", async () => {
    apiMock.getProviderManifest.mockReturnValue(
      providerManifest({
        domain: "chromecast",
        name: "Chromecast",
        tier: ProviderTier.COMMUNITY,
        support_url: "https://github.com/someone/chromecast/issues",
      }),
    );
    const wrapper = await mountTroubleshooter(reportStep(REPORT_RESULT));

    expect(
      wrapper.get('[data-testid="problem-report-github"]').attributes("href"),
    ).toBe("https://github.com/someone/chromecast/issues");
    expect(
      wrapper.get('[data-testid="problem-report-maintainer"]').text(),
    ).toBe("settings.setup_flow.report_to_maintainer:Chromecast");
  });

  it("reports the problem in the user's own words with the AI analysis", async () => {
    const wrapper = await mountTroubleshooter(
      reportStep({
        ...REPORT_RESULT,
        problem: "",
        summary: "",
        description: "Het stopt na elk nummer",
        ai_analysis: "Flow mode is off.",
      }),
    );

    const url = new URL(
      wrapper.get('[data-testid="problem-report-github"]').attributes("href") ??
        "",
    );
    expect(url.searchParams.get("what_happened")).toBe(
      "Het stopt na elk nummer",
    );
    expect(url.searchParams.get("ai_analysis")).toBe("Flow mode is off.");
  });

  it("reports a problem about no provider to the support repository", async () => {
    const wrapper = await mountTroubleshooter(
      reportStep({
        ...REPORT_RESULT,
        player_id: "",
        domain: "",
        problem: "",
        summary: "",
        details: "",
      }),
    );

    const url = new URL(
      wrapper.get('[data-testid="problem-report-github"]').attributes("href") ??
        "",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: "1_bug_report.yml",
      labels: "triage",
      title: "",
      version: "2.10.0b5",
      additional: "",
    });
  });

  it("leaves the diagnostics out for a user who may not manage the server", async () => {
    authMock.hasScope.mockImplementation(
      (scope) => scope !== Scope.SYSTEM_MANAGE,
    );
    const wrapper = await mountTroubleshooter(reportStep(REPORT_RESULT));

    expect(
      wrapper.find('[data-testid="problem-report-diagnostics"]').exists(),
    ).toBe(false);
    expect(wrapper.find('[data-testid="problem-report-github"]').exists()).toBe(
      true,
    );
  });

  it("downloads the diagnostics from the report", async () => {
    apiMock.sendCommand.mockResolvedValue({} as never);
    const wrapper = await mountTroubleshooter(reportStep(REPORT_RESULT));

    await wrapper
      .get('[data-testid="problem-report-diagnostics"]')
      .trigger("click");
    await flushPromises();

    expect(apiMock.sendCommand).toHaveBeenCalledExactlyOnceWith(
      "diagnostics/get",
      { include_log_tail: true },
    );
    expect(saveFileMock).toHaveBeenCalledOnce();
  });

  it("shows the saved step without the report", async () => {
    const wrapper = await mountTroubleshooter({
      ...terminalStep(FlowStepType.FINISH),
      step_id: "saved",
      result: { player_id: "player-1" },
    });

    expect(
      wrapper.find('[data-testid="problem-report-diagnostics"]').exists(),
    ).toBe(false);
    expect(wrapper.find('[data-testid="problem-report-github"]').exists()).toBe(
      false,
    );
  });

  async function mountTroubleshooter(
    step: SetupFlowStep,
    start: Partial<SetupFlowDialogEvent> = { playerId: "player-1" },
  ) {
    apiMock.troubleshoot.mockResolvedValue(step);
    const wrapper = shallowMount(SetupFlowDialog, {
      global: {
        renderStubDefaultSlot: true,
        stubs: { SetupFlowProblemReport: false },
      },
    });

    await launchSetupFlow?.({
      kind: "troubleshoot",
      ...start,
    } as SetupFlowDialogEvent);
    await flushPromises();

    return wrapper;
  }

  /** The step that asks to pick between Sendspin Sync and the settings. */
  function syncChoiceStep(): SetupFlowStep {
    return {
      ...formStep([
        entry({
          key: "troubleshoot_out_of_sync_fix",
          type: ConfigEntryType.STRING,
          required: true,
          expanded_options: true,
          options: [
            { title: "Measure it", value: TROUBLESHOOT_SENDSPIN_SYNC_STEP_ID },
            { title: "Set the delay by hand", value: "change_settings" },
          ],
        }),
      ]),
      step_id: "choose_fix",
    };
  }

  function allowMicrophone(allowed: boolean) {
    vi.stubGlobal("isSecureContext", allowed);
    vi.stubGlobal(
      "navigator",
      Object.create(navigator, {
        mediaDevices: { value: { getUserMedia: vi.fn() } },
      }),
    );
  }

  function sendspinSyncStep(): SetupFlowStep {
    return {
      ...terminalStep(FlowStepType.FINISH),
      step_id: TROUBLESHOOT_SENDSPIN_SYNC_STEP_ID,
      title: "Measure it with Sendspin Sync",
      description: "Open it from the settings.",
      result: { player_id: "player-1" },
    };
  }

  function reportStep(result: Record<string, string>): SetupFlowStep {
    return {
      ...terminalStep(FlowStepType.FINISH),
      step_id: REPORT_ISSUE_STEP_ID,
      title: "Report the problem",
      result,
    };
  }
});

/** The values of the form's entries by key, as the dialog hands them to the rows. */
function entryValues(wrapper: VueWrapper) {
  return Object.fromEntries(
    wrapper.findAllComponents({ name: "ConfigEntryRow" }).map((row) => {
      const confEntry = row.props("confEntry") as ConfigEntry;
      return [confEntry.key, confEntry.value];
    }),
  );
}

function renderedKeys(wrapper: VueWrapper) {
  return wrapper
    .findAllComponents({ name: "ConfigEntryRow" })
    .map((row) => (row.props("confEntry") as ConfigEntry).key);
}

function updateValue(wrapper: VueWrapper, key: string, value: unknown) {
  const row = wrapper
    .findAllComponents({ name: "ConfigEntryRow" })
    .find(
      (candidate) => (candidate.props("confEntry") as ConfigEntry).key === key,
    );
  if (!row) throw new Error(`entry ${key} not rendered`);
  row.vm.$emit("update:value", value);
}

async function pickOption(wrapper: VueWrapper, value: string) {
  updateValue(wrapper, "method", value);
  await flushPromises();
}

function advancedButton(wrapper: VueWrapper) {
  return wrapper.find("[data-testid='setup-flow-advanced']");
}

async function showAdvanced(wrapper: VueWrapper) {
  await advancedButton(wrapper).trigger("click");
  await flushPromises();
}

function docsLink(wrapper: VueWrapper) {
  return wrapper.find("[data-testid='setup-flow-documentation']");
}

function documentedManifest() {
  return providerManifest({ documentation: "https://example.com/docs" });
}

function mountDocumented(stubs: Record<string, object> = {}) {
  return shallowMount(SetupFlowDialog, {
    global: {
      renderStubDefaultSlot: true,
      stubs: { SetupFlowDocsLink: false, ...stubs },
    },
  });
}

// a step of the reconfigure flow of a provider
async function mountStep(step: SetupFlowStep, stubs?: Record<string, object>) {
  apiMock.reconfigureProvider.mockResolvedValue(step);
  const wrapper = mountDocumented(stubs);

  await launchSetupFlow?.({
    kind: "reconfigure",
    instanceId: "spotify--test",
  });
  await flushPromises();

  return wrapper;
}

async function mountHeader(
  event: SetupFlowDialogEvent,
  step: SetupFlowStep = formStep(),
) {
  apiMock.setupPlayer.mockResolvedValue(step);
  apiMock.reconfigureProvider.mockResolvedValue(step);
  const wrapper = shallowMount(SetupFlowDialog, {
    global: { renderStubDefaultSlot: true },
  });

  await launchSetupFlow?.(event);
  await flushPromises();

  return wrapper;
}

// the step title renders in the dialog header, so read it from there
function headerText(wrapper: VueWrapper, stub: string) {
  return wrapper.find("dialog-header-stub").find(stub).text();
}

async function mountFormStep(entries: ConfigEntry[]) {
  apiMock.reconfigureProvider.mockResolvedValue(formStep(entries));
  const wrapper = shallowMount(SetupFlowDialog, {
    global: { renderStubDefaultSlot: true },
  });

  await launchSetupFlow?.({
    kind: "reconfigure",
    instanceId: "spotify--test",
    onFlowEnded: vi.fn(),
  });
  await flushPromises();

  return wrapper;
}

// the step's action buttons render in the dialog footer, so read them from there
function stepFooterLabels(wrapper: VueWrapper) {
  return wrapper
    .find("dialog-footer-stub")
    .findAll("button-stub")
    .map((btn) => btn.text());
}

function submitDisabled(wrapper: VueWrapper) {
  const button = wrapper
    .findAll("button-stub")
    .find((btn) => btn.text() === "settings.setup_flow.next");
  if (!button) throw new Error("submit button not rendered");
  return button.attributes("disabled") === "true";
}

function terminalStep(type: FlowStepType): SetupFlowStep {
  return {
    entries: [],
    errors: {},
    flow_id: "flow-1",
    step_id: type,
    type,
  };
}

function finishStep(instanceId: string): SetupFlowStep {
  return {
    ...terminalStep(FlowStepType.FINISH),
    step_id: "finish",
    result: { instance_id: instanceId },
  };
}

function formStep(entries: ConfigEntry[] = []): SetupFlowStep {
  return {
    entries,
    errors: {},
    flow_id: "flow-1",
    step_id: "form",
    type: FlowStepType.FORM,
  };
}

function advancedEntry(overrides: Partial<ConfigEntry> = {}): ConfigEntry {
  return entry({
    key: "port",
    type: ConfigEntryType.INTEGER,
    advanced: true,
    ...overrides,
  });
}

function choiceEntry(): ConfigEntry {
  return entry({
    key: "method",
    type: ConfigEntryType.STRING,
    required: true,
    expanded_options: true,
    options: [
      { title: "Code", value: "a" },
      { title: "Manual", value: "b" },
    ],
  });
}

function entry(
  overrides: Partial<ConfigEntry> & { key: string; type: ConfigEntryType },
): ConfigEntry {
  return {
    category: "generic",
    default_value: null,
    label: overrides.key,
    required: false,
    options: [],
    value: null,
    ...overrides,
  };
}

function progressStep(progressText: string): SetupFlowStep {
  return {
    entries: [],
    errors: {},
    flow_id: "flow-1",
    progress_text: progressText,
    step_id: progressText,
    type: FlowStepType.PROGRESS,
  };
}
