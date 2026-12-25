import { mount, type DOMWrapper, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import { ConfigEntryType, type ConfigEntry } from "@/plugins/api/interfaces";
import {
  NON_INTERACTIVE_ENTRY_TYPES,
  type ConfigEntryUI,
  type ConfigEntryUIType,
  type InjectedConfigEntry,
} from "@/helpers/config_entry_ui";
import {
  eventbus,
  type DeleteConfirmationDialogEvent,
} from "@/plugins/eventbus";
import ConfigEntryField from "@/views/settings/ConfigEntryField.vue";
import ConfigEntryRow from "@/views/settings/ConfigEntryRow.vue";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

// A `disabled` binding only proves anything once it reaches a rendered control, so this
// suite mounts the real Vuetify and reka-ui controls instead of stubbing them.
const vuetify = createVuetify({ components, directives });

const IMAGE_DATA_URI =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==";

// Third element: text the field only renders on the branch under test. An entry that
// matches no branch still renders a text input that honours the disabled state — so
// without this the options button row would keep passing after losing its branch.
const INTERACTIVE_ENTRIES: [string, ConfigEntryUI, string?][] = [
  ["a text input", entry({ key: "name", type: ConfigEntryType.STRING })],
  [
    "a password input",
    entry({ key: "password", type: ConfigEntryType.SECURE_STRING }),
  ],
  ["a checkbox", entry({ key: "flow_mode", type: ConfigEntryType.BOOLEAN })],
  ["an icon picker", entry({ key: "icon", type: ConfigEntryType.ICON })],
  [
    "a dropdown",
    entry({
      key: "output_codec",
      type: ConfigEntryType.STRING,
      options: [
        { title: "FLAC", value: "flac" },
        { title: "MP3", value: "mp3" },
      ],
      value: "flac",
    }),
  ],
  [
    "an action button",
    entry({
      key: "authenticate",
      type: ConfigEntryType.ACTION,
      action: "authenticate",
    }),
  ],
  [
    "a number input without a range",
    entry({ key: "port", type: ConfigEntryType.INTEGER, value: 8095 }),
  ],
  [
    "a text area",
    entry({
      key: "description",
      type: ConfigEntryType.STRING,
      format: "multiline",
    }),
  ],
  [
    "a multi-value combobox",
    entry({
      key: "manual_discovery_ips",
      type: ConfigEntryType.STRING,
      multi_value: true,
      value: ["192.168.1.10"],
    }),
  ],
];

const DROPDOWN = '[data-field-kind="select"]';
const CLEAR_BUTTON = 'button[aria-label^="settings.clear_value"]';

// the fields that render their own header above the control and expose a labelled group
const HEADED_FIELDS: [string, ConfigEntryUI][] = [
  ["pairing code", pairingCodeEntry()],
  ["expanded options", expandedOptionsEntry()],
];

describe("ConfigEntryField", () => {
  it.each([ConfigEntryType.INTEGER, ConfigEntryType.FLOAT])(
    "disables the slider and the number input of a ranged %s entry together",
    (type) => {
      expect(sliderRowStates(mountField(rangedEntry(type)))).toEqual({
        slider: false,
        input: false,
        decrement: false,
        increment: false,
      });

      expect(sliderRowStates(mountField(rangedEntry(type), true))).toEqual({
        slider: true,
        input: true,
        decrement: true,
        increment: true,
      });
    },
  );

  it.each(INTERACTIVE_ENTRIES)(
    "disables %s",
    (_label, confEntry, branchText) => {
      const wrapper = mountField(confEntry);

      if (branchText) expect(wrapper.text()).toContain(branchText);
      // a field can render a clear or reveal button next to its input
      expect(new Set(controlStates(wrapper))).toEqual(new Set([false]));
      expect(new Set(controlStates(mountField(confEntry, true)))).toEqual(
        new Set([true]),
      );
    },
  );

  // these types take no disabled binding; a form hides them while their dependency is unmet
  it.each(NON_INTERACTIVE_ENTRY_TYPES)(
    "renders a %s entry with no control to disable",
    (type) => {
      // value is what the image branch renders; the other three ignore it
      const wrapper = mountField(
        entry({
          key: "status",
          type,
          label: "Nothing to configure",
          value: IMAGE_DATA_URI,
        }),
        true,
      );

      expect(wrapper.html()).toContain("Nothing to configure");
      expect(controlStates(wrapper)).toEqual([]);
    },
  );

  it.each([
    ["an embedded", IMAGE_DATA_URI, true],
    ["a remote", "https://example.com/qr.png", false],
  ])("draws %s image only when it is embedded", (_kind, value, drawn) => {
    const wrapper = mountField(
      entry({ key: "qr", type: ConfigEntryType.IMAGE, value }),
    );

    expect(wrapper.find("img").exists()).toBe(drawn);
  });

  it("offers the entity picker for a Home Assistant control list", () => {
    const wrapper = mountField(hassControlsEntry(), false, "hass");

    expect(wrapper.findComponent({ name: "HassControlsField" }).exists()).toBe(
      true,
    );
    expect(wrapper.find(DROPDOWN).exists()).toBe(false);
  });

  it("leaves the same key on another provider as a plain dropdown", () => {
    const wrapper = mountField(hassControlsEntry(), false, "snapcast");

    expect(wrapper.findComponent({ name: "HassControlsField" }).exists()).toBe(
      false,
    );
    expect(wrapper.find(DROPDOWN).exists()).toBe(true);
  });

  it("leaves out the clear button of a dropdown that must keep its value", () => {
    const dropdown = entry({
      key: "speaker_1_channel",
      type: ConfigEntryType.STRING,
      options: [
        { title: "Left", value: "front_left" },
        { title: "Right", value: "front_right" },
      ],
      value: "front_left",
    });
    const clearable = (wrapper: VueWrapper) =>
      wrapper.find(CLEAR_BUTTON).exists();

    expect(clearable(mountField(dropdown))).toBe(true);
    expect(
      clearable(
        mount(ConfigEntryField, {
          props: {
            confEntry: dropdown,
            showPasswordValues: false,
            clearable: false,
          },
          global: { plugins: [vuetify] },
        }),
      ),
    ).toBe(false);
  });

  it("shows a value the options do not list yet", () => {
    const wrapper = mountField(
      entry({
        key: "power_control",
        type: ConfigEntryType.STRING,
        options: [{ title: "None", value: "none" }],
        value: "switch.registered_moments_ago",
      }),
    );

    expect(wrapper.get(DROPDOWN).text()).toContain(
      "switch.registered_moments_ago",
    );
  });

  it("expands the options of an expanded_options entry, descriptions and all", () => {
    const wrapper = mountField(expandedOptionsEntry());

    expect(wrapper.find(DROPDOWN).exists()).toBe(false);
    expect(optionButtons(wrapper)).toHaveLength(2);
    // the whole point of the branch: no option (or its description) is hidden behind a click
    expect(wrapper.text()).toContain("FLAC");
    expect(wrapper.text()).toContain("Lossless, at a higher bitrate.");
    expect(wrapper.text()).toContain("Not supported by this player.");
  });

  it("marks the option the entry holds", () => {
    const wrapper = mountField({ ...expandedOptionsEntry(), value: "flac" });

    expect(
      optionButtons(wrapper).map((el) => el.attributes("aria-pressed")),
    ).toEqual(["true", "false"]);
  });

  it("emits the value of the option behind the pressed button", async () => {
    const wrapper = mountField(expandedOptionsEntry());

    await optionButtons(wrapper)[0].trigger("click");

    expect(wrapper.emitted("update:value")).toEqual([["flac"]]);
  });

  // the options sit inside the setup flow's form, where a default-type button submits it
  it("keeps option buttons out of the form's submit path", () => {
    const wrapper = mountField(expandedOptionsEntry());

    expect(optionButtons(wrapper).map((el) => el.attributes("type"))).toEqual([
      "button",
      "button",
    ]);
  });

  it("keeps a multi_value entry on the dropdown", () => {
    const wrapper = mountField({
      ...expandedOptionsEntry(),
      multi_value: true,
      value: [],
    });

    expect(wrapper.find(DROPDOWN).exists()).toBe(true);
    expect(optionButtons(wrapper)).toHaveLength(0);
  });

  it("disables every option button with the form", () => {
    expect(controlStates(mountField(expandedOptionsEntry(), true))).toEqual([
      true,
      true,
    ]);
  });

  it("disables a read_only entry while the form itself is enabled", () => {
    const confEntry = entry({
      key: "server_id",
      type: ConfigEntryType.STRING,
      read_only: true,
    });

    expect(controlStates(mountField(confEntry))).toEqual([true]);
  });

  it("shows the value of a read_only dropdown without a default marker", () => {
    const wrapper = mountField(
      entry({
        key: "content_type",
        type: ConfigEntryType.STRING,
        read_only: true,
        options: [
          { title: "Music", value: "music" },
          { title: "Podcasts", value: "podcasts" },
        ],
        default_value: "music",
        value: "music",
      }),
    );

    expect(wrapper.get(DROPDOWN).text()).toContain("Music");
    expect(wrapper.text()).not.toContain("settings.default");
  });

  it("shows a dropdown with no other choice as its fixed value", () => {
    const wrapper = mountField(playbackMethodEntry("continuous"));

    expect(wrapper.get(DROPDOWN).text()).toContain("Continuous stream");
    expect(wrapper.text()).not.toContain("settings.default");
    expect(wrapper.find(CLEAR_BUTTON).exists()).toBe(false);
    expect(new Set(controlStates(wrapper))).toEqual(new Set([true]));
  });

  it("shows the default of a dropdown with no other choice while it is unset", () => {
    const wrapper = mountField({
      ...playbackMethodEntry("continuous"),
      value: null,
    });

    expect(wrapper.get(DROPDOWN).text()).toContain("Continuous stream");
    expect(new Set(controlStates(wrapper))).toEqual(new Set([true]));
  });

  it("keeps a dropdown holding a value its options no longer allow open to a change", () => {
    const wrapper = mountField(playbackMethodEntry("track_by_track"));

    expect(wrapper.find(CLEAR_BUTTON).exists()).toBe(true);
    expect(new Set(controlStates(wrapper))).toEqual(new Set([false]));
  });

  it("keeps a player control with one usable option open to a change", () => {
    const wrapper = mountField(volumeControlEntry());

    expect(wrapper.text()).toContain("settings.default");
    expect(new Set(controlStates(wrapper))).toEqual(new Set([false]));
  });

  it("keeps the only enabled option button of an expanded_options entry pressable", () => {
    const wrapper = mountField({ ...expandedOptionsEntry(), value: "flac" });

    expect(controlStates(wrapper)).toEqual([false, true]);
  });

  it("renders a pairing code entry as one box per code character", () => {
    const wrapper = mountField(pairingCodeEntry());

    expect(wrapper.findComponent({ name: "PairingCodeField" }).exists()).toBe(
      true,
    );
    expect(wrapper.findAll("input.pairing-code-input")).toHaveLength(6);
  });

  // not part of INTERACTIVE_ENTRIES: that matrix expects exactly one control per entry
  it("disables every pairing code box", () => {
    const states = (disabled: boolean) =>
      controlStates(mountField(pairingCodeEntry(), disabled));

    expect(states(false)).toEqual(Array.from({ length: 6 }, () => false));
    expect(states(true)).toEqual(Array.from({ length: 6 }, () => true));
  });

  // an empty label is how a step drops the header above a special field; a missing
  // one still needs the key as a fallback
  it.each(HEADED_FIELDS)(
    "renders no header above a %s field with an empty label",
    (_name, confEntry) => {
      const wrapper = mountField({ ...confEntry, label: "" });

      expect(
        wrapper.get('[role="group"]').attributes("aria-labelledby"),
      ).toBeUndefined();
      expect(wrapper.text()).not.toContain(confEntry.key);
    },
  );

  it.each(HEADED_FIELDS)(
    "heads a %s field without a label with its key",
    (_name, confEntry) => {
      const wrapper = mountField({ ...confEntry, label: null });

      const labelId = wrapper
        .get('[role="group"]')
        .attributes("aria-labelledby");
      expect(labelId).toBeDefined();
      expect(wrapper.get(`#${labelId}`).text()).toBe(confEntry.key);
    },
  );

  it("keeps a pairing code entry without a format usable as a text input", () => {
    const wrapper = mountField(pairingCodeEntry(null));

    expect(wrapper.findAll("input.pairing-code-input")).toHaveLength(0);
    expect(wrapper.find("input.pairing-code-fallback").exists()).toBe(true);
  });

  it("moves the slider of a ranged entry in the step the entry sets", () => {
    const wrapper = mountField(
      entry({
        key: "min_score",
        type: ConfigEntryType.FLOAT,
        range: [0, 1],
        step: 0.01,
        value: 0.85,
      }),
    );

    expect(
      wrapper.get<HTMLInputElement>('[data-slot="input"]').element.value,
    ).toBe("0.85");
  });

  it("disables a read_only ranged entry while the form itself is enabled", () => {
    const confEntry = {
      ...rangedEntry(ConfigEntryType.INTEGER),
      read_only: true,
    };

    expect(sliderRowStates(mountField(confEntry))).toEqual({
      slider: true,
      input: true,
      decrement: true,
      increment: true,
    });
  });

  // the server falls back to the default for a missing value, but rejects an empty string
  // it cannot read as a number
  it.each([ConfigEntryType.INTEGER, ConfigEntryType.FLOAT])(
    "leaves an emptied optional %s field without a value",
    async (type) => {
      const wrapper = mountField(numberEntry(type));

      await wrapper.get("input").setValue("");

      expect(wrapper.emitted("update:value")).toEqual([[null]]);
    },
  );

  it("puts the default back into an emptied required number field", async () => {
    const wrapper = mountField({
      ...numberEntry(ConfigEntryType.INTEGER),
      required: true,
      value: 9000,
    });

    await wrapper.get("input").setValue("");

    expect(wrapper.emitted("update:value")).toEqual([[8095]]);
  });

  it("keeps an emptied optional text field as an empty string", async () => {
    const wrapper = mountField(
      entry({ key: "name", type: ConfigEntryType.STRING, value: "Kitchen" }),
    );

    await wrapper.get("input").setValue("");

    expect(wrapper.emitted("update:value")).toEqual([[""]]);
  });

  it("takes text of more than one line in a text area", async () => {
    const wrapper = mountField(
      entry({
        key: "troubleshoot_description",
        type: ConfigEntryType.STRING,
        format: "multiline",
        required: true,
      }),
    );

    await wrapper.get("textarea").setValue("It stops.\nEvery track.");

    expect(wrapper.find("input").exists()).toBe(false);
    expect(wrapper.emitted("update:value")).toEqual([
      ["It stops.\nEvery track."],
    ]);
  });

  it("stores a typed number as a number", async () => {
    const wrapper = mountField(numberEntry(ConfigEntryType.INTEGER));

    await wrapper.get("input").setValue("9000");

    expect(wrapper.emitted("update:value")).toEqual([[9000]]);
  });

  it("emits the value of the option picked in a dropdown", async () => {
    const wrapper = mountField(dropdownEntry());

    wrapper
      .getComponent({ name: "SelectRoot" })
      .vm.$emit("update:modelValue", "1");

    expect(wrapper.emitted("update:value")).toEqual([["mp3"]]);
  });

  it("stores a slider move and a typed exact value as one number", () => {
    const wrapper = mountField(rangedEntry(ConfigEntryType.INTEGER));

    wrapper
      .getComponent({ name: "SliderRoot" })
      .vm.$emit("update:modelValue", [7]);
    wrapper
      .getComponent({ name: "NumberFieldRoot" })
      .vm.$emit("update:modelValue", 8);

    expect(wrapper.emitted("update:value")).toEqual([[7], [8]]);
  });

  it.each([
    [true, true],
    [false, false],
    ["indeterminate", false],
  ])("stores a checkbox set to %s as %s", (state, stored) => {
    const wrapper = mountField(
      entry({ key: "flow_mode", type: ConfigEntryType.BOOLEAN }),
    );

    wrapper
      .getComponent({ name: "CheckboxRoot" })
      .vm.$emit("update:modelValue", state);

    expect(wrapper.emitted("update:value")).toEqual([[stored]]);
  });

  // clearing a value an action filled in is how the action is offered again
  it("lets the read-only value of an action be cleared", async () => {
    const wrapper = mountField(
      entry({
        key: "token",
        type: ConfigEntryType.STRING,
        action: "authenticate",
        value: "abc",
      }),
    );

    expect(wrapper.get("input").attributes("readonly")).toBeDefined();
    await wrapper.get(CLEAR_BUTTON).trigger("click");

    expect(wrapper.emitted("update:value")).toEqual([[null]]);
  });

  it("runs an action on click", async () => {
    const wrapper = mountField(
      entry({ key: "clear_cache", type: ConfigEntryType.ACTION }),
    );

    await wrapper.get("button").trigger("click");

    expect(wrapper.emitted("action")).toHaveLength(1);
  });

  describe("a destructive action", () => {
    const confirmations: DeleteConfirmationDialogEvent[] = [];
    const onConfirmation = (evt: DeleteConfirmationDialogEvent) =>
      confirmations.push(evt);

    beforeEach(() => {
      confirmations.length = 0;
      eventbus.on("deleteConfirmationDialog", onConfirmation);
    });

    afterEach(() => {
      eventbus.off("deleteConfirmationDialog", onConfirmation);
    });

    const destructiveEntry = (description?: string) =>
      entry({
        key: "reset_db",
        type: ConfigEntryType.ACTION,
        label: "Reset library database",
        action_label: "Reset",
        description,
        destructive: true,
      });

    it("asks for confirmation instead of running at once", async () => {
      const wrapper = mountField(destructiveEntry("Removes all items."));

      await wrapper.get("button").trigger("click");

      expect(wrapper.emitted("action")).toBeUndefined();
      expect(confirmations).toEqual([
        expect.objectContaining({
          title: "Reset library database",
          message: "Removes all items.",
          confirmLabel: "Reset",
        }),
      ]);
    });

    it("runs once confirmed", async () => {
      const wrapper = mountField(destructiveEntry());

      await wrapper.get("button").trigger("click");
      await confirmations[0].onConfirm();

      expect(wrapper.emitted("action")).toHaveLength(1);
    });

    it("falls back to a generic message without a description", async () => {
      const wrapper = mountField(destructiveEntry());

      await wrapper.get("button").trigger("click");

      expect(confirmations[0].message).toBe("settings.action_cannot_be_undone");
    });
  });

  it("shows the default again after an emptied required field is left", async () => {
    const wrapper = mountField(
      entry({
        key: "name",
        type: ConfigEntryType.STRING,
        required: true,
        default_value: "Fallback",
        value: "Fallback",
      }),
    );

    await wrapper.get("input").setValue("");
    await wrapper.get("input").trigger("blur");

    expect(wrapper.emitted("update:value")).toEqual([["Fallback"]]);
    expect(wrapper.get<HTMLInputElement>("input").element.value).toBe(
      "Fallback",
    );
  });

  it("keeps a comma inside a listed value and adds pasted lines one by one", async () => {
    const wrapper = mountField(
      entry({
        key: "manual_discovery_ips",
        type: ConfigEntryType.STRING,
        multi_value: true,
        value: [],
      }),
    );
    const input = wrapper.get("input");

    await input.setValue("a,b");
    await input.trigger("keydown", { key: "Enter" });
    await input.trigger("paste", {
      clipboardData: { getData: () => " c \n\nd" },
    });

    expect(wrapper.emitted("update:value")).toEqual([
      [["a,b"]],
      [["a,b", "c", "d"]],
    ]);
  });

  it("drops a value still being typed when the list is cleared", async () => {
    const wrapper = mountField(
      entry({
        key: "manual_discovery_ips",
        type: ConfigEntryType.STRING,
        multi_value: true,
        value: ["a"],
      }),
    );
    await wrapper.get("input").setValue("draft");

    await wrapper.get(CLEAR_BUTTON).trigger("click");

    expect(wrapper.emitted("update:value")).toEqual([[null]]);
    expect(wrapper.get<HTMLInputElement>("input").element.value).toBe("");
  });

  it("flags a required dropdown once it is cleared", async () => {
    const wrapper = mountField({ ...dropdownEntry(), required: true });
    expect(wrapper.text()).not.toContain("auth.field_required");

    await wrapper.get(CLEAR_BUTTON).trigger("click");
    await wrapper.setProps({
      confEntry: { ...dropdownEntry(), required: true, value: null },
    });

    expect(wrapper.emitted("update:value")).toEqual([[null]]);
    expect(wrapper.text()).toContain("auth.field_required");
  });
});

describe("ConfigEntryField that must be filled in", () => {
  const REQUIRED_FIELDS: [string, ConfigEntryUI, string][] = [
    ["text", entry({ key: "name", type: ConfigEntryType.STRING }), "input"],
    [
      "secret",
      entry({ key: "token", type: ConfigEntryType.SECURE_STRING }),
      "input",
    ],
    ["number", entry({ key: "port", type: ConfigEntryType.INTEGER }), "input"],
    [
      "text area",
      entry({
        key: "notes",
        type: ConfigEntryType.STRING,
        format: "multiline",
      }),
      "textarea",
    ],
    [
      "list of values",
      entry({ key: "ips", type: ConfigEntryType.STRING, multi_value: true }),
      "input",
    ],
    ["dropdown", { ...dropdownEntry(), value: null }, '[role="combobox"]'],
  ];

  it.each(REQUIRED_FIELDS)(
    "flags a %s field once it is left, not when the window loses the focus",
    async (_name, confEntry, control) => {
      const wrapper = mount(ConfigEntryField, {
        attachTo: document.body,
        props: {
          confEntry: { ...confEntry, required: true },
          showPasswordValues: false,
        },
        global: { plugins: [vuetify] },
      });
      const { element } = wrapper.get<HTMLElement>(control);
      element.focus();

      // another tab or window: the field gets a blur and stays the active element
      element.dispatchEvent(new FocusEvent("blur"));
      await nextTick();
      expect(document.activeElement).toBe(element);
      expect(wrapper.text()).not.toContain("auth.field_required");

      element.blur();
      await nextTick();
      expect(wrapper.text()).toContain("auth.field_required");
      wrapper.unmount();
    },
  );

  it("flags a dropdown that is closed without a pick", async () => {
    const wrapper = mountField({
      ...dropdownEntry(),
      required: true,
      value: null,
    });

    wrapper.getComponent({ name: "Select" }).vm.$emit("update:open", false);
    await nextTick();

    expect(wrapper.text()).toContain("auth.field_required");
  });
});

// the row hands the help and the error over, so mount the field inside a real row
describe("ConfigEntryField guidance", () => {
  const DOCS = "https://example.com/docs";
  const HELP = "[data-testid='field-help']";
  const guided = { description: "Copy it from your profile.", help_link: DOCS };
  const mountGuided = (
    confEntry: ConfigEntryUI,
    options: { error?: string; inlineHelp?: boolean; domain?: string } = {},
  ) =>
    mount(ConfigEntryRow, {
      props: {
        confEntry,
        showPasswordValues: false,
        disabled: false,
        inlineHelp: options.inlineHelp ?? true,
        error: options.error,
        providerDomain: options.domain,
      },
      global: { plugins: [vuetify] },
    });

  // the selector finds what a screen reader announces the help with
  const DESCRIBED_FIELDS: [string, ConfigEntryUI, string, string?][] = [
    ["text", entry({ key: "name", type: ConfigEntryType.STRING }), "input"],
    [
      "secret",
      entry({ key: "token", type: ConfigEntryType.SECURE_STRING }),
      "input",
    ],
    ["number", numberEntry(ConfigEntryType.INTEGER), "input"],
    ["select", dropdownEntry(), '[role="combobox"]'],
    [
      "text area",
      entry({
        key: "notes",
        type: ConfigEntryType.STRING,
        format: "multiline",
      }),
      "textarea",
    ],
    [
      "list of values",
      entry({ key: "ips", type: ConfigEntryType.STRING, multi_value: true }),
      "input",
    ],
    ["icon", entry({ key: "icon", type: ConfigEntryType.ICON }), "input"],
    ["slider", rangedEntry(ConfigEntryType.INTEGER), '[role="slider"]'],
    ["pairing code", pairingCodeEntry(), '[role="group"]'],
    ["expanded options", expandedOptionsEntry(), '[role="group"]'],
    [
      "folder",
      entry({ key: "path", type: ConfigEntryType.FOLDER }),
      '[role="group"]',
    ],
    ["Home Assistant controls", hassControlsEntry(), "*", "hass"],
    [
      "checkbox",
      entry({ key: "flow", type: ConfigEntryType.BOOLEAN }),
      '[role="checkbox"]',
    ],
    [
      "action",
      entry({ key: "sign_in", type: ConfigEntryType.ACTION, action: "go" }),
      "button",
    ],
  ];

  it.each(DESCRIBED_FIELDS)(
    "writes the help of a %s field out and describes its control with it",
    (_name, confEntry, control, domain) => {
      const wrapper = mountGuided({ ...confEntry, ...guided }, { domain });

      const help = wrapper.findAll(HELP);
      expect(help).toHaveLength(1);
      expect(help[0].get("a").attributes("href")).toBe(DOCS);
      expect(help[0].get("a").attributes("target")).toBe("_blank");
      expect(wrapper.text().split(guided.description)).toHaveLength(2);
      const described = wrapper
        .findAll(control)
        .filter((el) =>
          el
            .attributes("aria-describedby")
            ?.split(" ")
            .includes(help[0].attributes("id")!),
        );
      expect(described).toHaveLength(1);
      expect(wrapper.find("[aria-label='tooltip.help']").exists()).toBe(false);
    },
  );

  it.each([
    ["divider", {}],
    ["label", {}],
    ["alert", {}],
    ["image", { value: IMAGE_DATA_URI }],
  ])("writes the help of a %s out once", (type, overrides) => {
    const wrapper = mountGuided(
      entry({
        key: type,
        type: type as ConfigEntryUIType,
        ...overrides,
        ...guided,
      }),
    );

    expect(wrapper.findAll(HELP)).toHaveLength(1);
    expect(wrapper.text().split(guided.description)).toHaveLength(2);
  });

  it("has no help button beside the tag of an advanced field", () => {
    const wrapper = mountGuided(
      entry({
        key: "icon",
        type: ConfigEntryType.ICON,
        advanced: true,
        ...guided,
      }),
    );

    expect(
      wrapper.findAll("[data-testid='config-entry-advanced']"),
    ).toHaveLength(1);
    expect(wrapper.find("[aria-label='tooltip.help']").exists()).toBe(false);
  });

  it("puts the help between the label and the control", () => {
    const wrapper = mountGuided(
      entry({ key: "token", type: ConfigEntryType.SECURE_STRING, ...guided }),
    );

    const order = wrapper
      .findAll(`[data-field-label], ${HELP}, input`)
      .map((el) => el.attributes("data-testid") ?? el.element.tagName);
    expect(order).toHaveLength(3);
    expect(order[1]).toBe("field-help");
    expect(order[2]).toBe("INPUT");
  });

  it("writes no help out for an entry that has none", () => {
    const wrapper = mountGuided(
      entry({ key: "token", type: ConfigEntryType.SECURE_STRING }),
    );

    expect(wrapper.find(HELP).exists()).toBe(false);
    expect(wrapper.get("input").attributes("aria-describedby")).toBeUndefined();
  });

  it("keeps the help behind its button in a row that does not write it out", () => {
    const wrapper = mountGuided(
      entry({ key: "token", type: ConfigEntryType.SECURE_STRING, ...guided }),
      { inlineHelp: false },
    );

    expect(wrapper.find(HELP).exists()).toBe(false);
    expect(wrapper.find("[aria-label='tooltip.help']").exists()).toBe(true);
    expect(wrapper.get("input").attributes("aria-describedby")).toBeUndefined();
  });

  it.each(DESCRIBED_FIELDS)(
    "shows the server's error on a %s field once",
    (_name, confEntry, _control, domain) => {
      const wrapper = mountGuided(confEntry, { error: "Refused", domain });

      expect(wrapper.text().split("Refused")).toHaveLength(2);
    },
  );

  it("describes a control with its help and its error", () => {
    const wrapper = mountGuided(
      entry({
        key: "token",
        type: ConfigEntryType.SECURE_STRING,
        value: "abc",
        ...guided,
      }),
      { error: "Refused" },
    );

    const input = wrapper.get("input");
    const texts = input
      .attributes("aria-describedby")!
      .split(" ")
      .map((id) => wrapper.get(`[id="${id}"]`).text());
    expect(texts).toHaveLength(2);
    expect(texts[0]).toContain(guided.description);
    expect(texts[1]).toBe("Refused");
    expect(input.attributes("aria-invalid")).toBe("true");
  });

  it("shows one reason for an empty required field the server refused", async () => {
    const wrapper = mountGuided(
      entry({
        key: "token",
        type: ConfigEntryType.SECURE_STRING,
        required: true,
      }),
      { error: "auth.field_required" },
    );

    await wrapper.get("input").trigger("blur");

    expect(wrapper.text().split("auth.field_required")).toHaveLength(2);
  });
});

// the row decides where the tag goes, so mount the field inside a real row
describe("ConfigEntryField advanced action", () => {
  const TAG = "[data-testid='config-entry-advanced']";
  const mountActionRow = (advanced: boolean) =>
    mount(ConfigEntryRow, {
      props: {
        confEntry: entry({
          key: "authenticate",
          type: ConfigEntryType.ACTION,
          action: "authenticate",
          advanced,
        }),
        showPasswordValues: false,
        disabled: false,
      },
      global: { plugins: [vuetify] },
    });

  it("shows the tag of an advanced action right after its button", () => {
    const wrapper = mountActionRow(true);

    expect(wrapper.findAll(TAG)).toHaveLength(1);
    expect(wrapper.get(TAG).element.previousElementSibling?.tagName).toBe(
      "BUTTON",
    );
  });

  it("shows no tag beside an action that is not advanced", () => {
    expect(mountActionRow(false).find(TAG).exists()).toBe(false);
  });
});

// the row shows the reason on a line of its own, so mount the field inside a real row
describe("ConfigEntryField fixed reason", () => {
  const HINT = "p[id]";
  const mountRow = (value: string) =>
    mount(ConfigEntryRow, {
      props: {
        confEntry: playbackMethodEntry(value),
        showPasswordValues: false,
        disabled: false,
      },
      global: { plugins: [vuetify] },
    });

  it("tells below a dropdown with no other choice why it is fixed", () => {
    const wrapper = mountRow("continuous");
    const hint = wrapper.get(HINT);

    expect(hint.text()).toBe("This player cannot be handed its next track.");
    // after the field and its help column, on a line of its own
    expect(hint.element.previousElementSibling).not.toBe(
      wrapper.get(DROPDOWN).element,
    );
    expect(wrapper.get("button[role=combobox]").attributes()).toHaveProperty(
      "aria-describedby",
      hint.attributes("id"),
    );
  });

  it("gives no reason for a dropdown that can still be changed", () => {
    const wrapper = mountRow("track_by_track");

    expect(wrapper.find(HINT).exists()).toBe(false);
    expect(
      wrapper.get("button[role=combobox]").attributes("aria-describedby"),
    ).toBeUndefined();
  });
});

function entry(
  overrides: Partial<InjectedConfigEntry> & {
    key: string;
    type: ConfigEntryUIType;
  },
): ConfigEntryUI {
  // typed without key/type so the defaults stay checked against the server
  // model, while the cast only covers the UI-only entry types
  const base: Omit<ConfigEntry, "key" | "type"> = {
    category: "generic",
    default_value: null,
    label: overrides.key,
    required: false,
    options: [],
    value: null,
  };
  return { ...base, ...overrides } as ConfigEntryUI;
}

function rangedEntry(type: ConfigEntryType): ConfigEntryUI {
  return entry({ key: "crossfade_duration", type, range: [0, 10], value: 5 });
}

function numberEntry(type: ConfigEntryType): ConfigEntryUI {
  return entry({ key: "port", type, default_value: 8095, value: 8095 });
}

function expandedOptionsEntry(): ConfigEntryUI {
  return entry({
    key: "output_codec",
    type: ConfigEntryType.STRING,
    required: true,
    expanded_options: true,
    options: [
      {
        title: "FLAC",
        value: "flac",
        description: "Lossless, at a higher bitrate.",
      },
      {
        title: "MP3",
        value: "mp3",
        disabled: true,
        disabled_reason: "Not supported by this player.",
      },
    ],
  });
}

// a player that can only play a continuous stream
function playbackMethodEntry(value: string): ConfigEntryUI {
  return entry({
    key: "playback_method",
    type: ConfigEntryType.STRING,
    options: [
      {
        title: "Track by track",
        value: "track_by_track",
        disabled: true,
        disabled_reason: "This player cannot be handed its next track.",
      },
      { title: "Continuous stream", value: "continuous" },
    ],
    default_value: "continuous",
    value,
  });
}

// a player without volume control of its own
function volumeControlEntry(): ConfigEntryUI {
  return entry({
    key: "volume_control",
    type: ConfigEntryType.STRING,
    category: "player_controls",
    options: [
      {
        title: "Native volume control",
        value: "native",
        disabled: true,
        disabled_reason: "This player has no volume control of its own.",
      },
      { title: "No volume control", value: "none" },
    ],
    default_value: "none",
    value: "none",
  });
}

function dropdownEntry(): ConfigEntryUI {
  return entry({
    key: "output_codec",
    type: ConfigEntryType.STRING,
    options: [
      { title: "FLAC", value: "flac" },
      { title: "MP3", value: "mp3" },
    ],
    value: "flac",
  });
}

function pairingCodeEntry(format: string | null = "###-###"): ConfigEntryUI {
  return entry({ key: "pin", type: ConfigEntryType.PAIRING_CODE, format });
}

function hassControlsEntry(): ConfigEntryUI {
  return entry({
    key: "power_controls",
    type: ConfigEntryType.STRING,
    multi_value: true,
    options: [{ title: "Living room TV", value: "switch.tv" }],
    value: ["switch.tv"],
  });
}

function mountField(
  confEntry: ConfigEntryUI,
  disabled = false,
  providerDomain?: string,
) {
  return mount(ConfigEntryField, {
    props: { confEntry, showPasswordValues: false, disabled, providerDomain },
    global: { plugins: [vuetify] },
  });
}

/**
 * The disabled state of every control the field rendered, in document order.
 *
 * Elements carrying the `hidden` attribute are left out, since no user can reach them.
 * Everything else counts, so a control that escapes the field's disabled state fails
 * the assertion rather than being filtered away.
 */
function controlStates(wrapper: VueWrapper): boolean[] {
  return wrapper
    .findAll("input, button, textarea, select")
    .filter((el) => el.attributes("hidden") === undefined)
    .map(isDisabled);
}

/**
 * The disabled state of each control in the slider row: the slider, plus the number
 * field's own input and its two step buttons.
 */
function sliderRowStates(wrapper: VueWrapper): Record<string, boolean> {
  const numberFieldParts = wrapper
    .findAll(
      '[data-slot="input"], [data-slot="decrement"], [data-slot="increment"]',
    )
    .map((el) => [el.attributes("data-slot") as string, isDisabled(el)]);

  return {
    slider:
      wrapper.get('[data-slot="slider"]').attributes("data-disabled") !==
      undefined,
    ...Object.fromEntries(numberFieldParts),
  };
}

function optionButtons(wrapper: VueWrapper): DOMWrapper<Element>[] {
  return wrapper.findAll('[data-testid="option-button"]');
}

function isDisabled(el: Pick<DOMWrapper<Element>, "attributes">): boolean {
  return el.attributes("disabled") !== undefined;
}
