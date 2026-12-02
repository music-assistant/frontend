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
  REPORT_ISSUE_STEP_ID,
  SILENT_FINISH_STEP_ID,
  type ConfigEntry,
  type SetupFlowStep,
} from "@/plugins/api/interfaces";
import type { MusicAssistantApi } from "@/plugins/api";
import type { SetupFlowDialogEvent } from "@/plugins/eventbus";
import SetupFlowDialog from "@/components/SetupFlowDialog.vue";
import { providerManifest } from "../fixtures/providerManifest";

const {
  apiMock,
  copyToClipboardMock,
  eventbusMock,
  routerMock,
  saveFileMock,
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
    troubleshootPlayer: vi.fn<MusicAssistantApi["troubleshootPlayer"]>(),
  },
  copyToClipboardMock: vi.fn(),
  eventbusMock: {
    off: vi.fn(),
    on: vi.fn(),
  },
  routerMock: {
    push: vi.fn(),
    // the hooks the dialog follows the page with, for a test to call
    hooks: [] as ((to: { path: string }, from: { path: string }) => void)[],
    afterEach: vi.fn(),
  },
  saveFileMock: vi.fn(),
  storeMock: {
    dialogActive: false,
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

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, args?: unknown[]) =>
    args?.length ? `${key}:${args.join(",")}` : key,
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

vi.mock("@/helpers/utils", async (importOriginal) => ({
  copyToClipboard: copyToClipboardMock,
  isEmbeddedImage: (await importOriginal<typeof import("@/helpers/utils")>())
    .isEmbeddedImage,
}));

vi.mock("@/helpers/save_file", () => ({
  saveFile: saveFileMock,
}));

vi.mock("@/views/settings/ConfigEntryRow.vue", () => ({
  default: {
    name: "ConfigEntryRow",
    props: ["confEntry", "disabled"],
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
  routerMock.hooks = [];
  routerMock.afterEach.mockImplementation(
    (hook: (typeof routerMock.hooks)[number]) => {
      routerMock.hooks.push(hook);
      return vi.fn();
    },
  );
  apiMock.subscribeSetupFlow.mockReturnValue(vi.fn());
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

describe("SetupFlowDialog troubleshooting a player", () => {
  const REPORT_RESULT = {
    player_id: "player-1",
    problem: "pause_between_tracks",
    summary: "A pause or stop between tracks",
    details: "Device: Google Nest Mini\nPlays through: Chromecast",
  };

  beforeEach(() => {
    apiMock.getProviderManifest.mockReturnValue(
      providerManifest({ domain: "chromecast", name: "Chromecast" }),
    );
  });

  afterEach(() => {
    apiMock.getProviderManifest.mockReset();
  });

  it("starts the troubleshooter of the player and heads it with the player", async () => {
    const wrapper = await mountTroubleshooter(formStep());

    expect(apiMock.troubleshootPlayer).toHaveBeenCalledExactlyOnceWith(
      "player-1",
    );
    expect(apiMock.setupPlayer).not.toHaveBeenCalled();
    expect(headerText(wrapper, "dialog-title-stub")).toBe(
      "settings.setup_flow.troubleshoot_title:Living Room",
    );
  });

  it("offers to download the diagnostics and to report the problem on GitHub", async () => {
    const wrapper = await mountTroubleshooter(reportStep(REPORT_RESULT));

    const diagnostics = wrapper.get(
      '[data-testid="problem-report-diagnostics"]',
    );
    expect(diagnostics.text()).toBe("settings.download_diagnostics");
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

  async function mountTroubleshooter(step: SetupFlowStep) {
    apiMock.troubleshootPlayer.mockResolvedValue(step);
    const wrapper = shallowMount(SetupFlowDialog, {
      global: {
        renderStubDefaultSlot: true,
        stubs: { SetupFlowProblemReport: false },
      },
    });

    await launchSetupFlow?.({
      kind: "player_troubleshoot",
      playerId: "player-1",
    });
    await flushPromises();

    return wrapper;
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

async function pickOption(wrapper: VueWrapper, value: string) {
  const row = wrapper
    .findAllComponents({ name: "ConfigEntryRow" })
    .find(
      (candidate) =>
        (candidate.props("confEntry") as ConfigEntry).key === "method",
    );
  if (!row) throw new Error("choice entry not rendered");
  row.vm.$emit("update:value", value);
  await flushPromises();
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

function formStep(entries: ConfigEntry[] = []): SetupFlowStep {
  return {
    entries,
    errors: {},
    flow_id: "flow-1",
    step_id: "form",
    type: FlowStepType.FORM,
  };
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
