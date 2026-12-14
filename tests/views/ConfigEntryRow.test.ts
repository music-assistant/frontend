import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { defineComponent, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import MarkdownText from "@/components/MarkdownText.vue";
import { provideAdvancedLabel } from "@/composables/useAdvancedLabel";
import { ConfigEntryType } from "@/plugins/api/interfaces";
import type { ConfigEntryUI } from "@/helpers/config_entry_ui";
import ConfigEntryRow from "@/views/settings/ConfigEntryRow.vue";
import AdvancedTag from "@/views/settings/fields/AdvancedTag.vue";
import LabeledField from "@/views/settings/fields/LabeledField.vue";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

enableAutoUnmount(afterEach);

const DOCS = "https://music-assistant.io/docs/server_name";

// the field itself is exercised by ConfigEntryField.test.ts; here only the help
// control matters, so render the popover slots inline and keep Button real, so
// the docs-link branch renders an actual anchor
const STUBS = {
  ConfigEntryField: { template: "<div />" },
  Popover: { template: "<div data-testid='help-popover'><slot /></div>" },
  PopoverTrigger: { template: "<div><slot /></div>" },
  PopoverContent: { template: "<div><slot /></div>" },
};

describe("ConfigEntryRow help", () => {
  it("shows a description in a popover, with no docs link when there is none", () => {
    const wrapper = mountRow(
      entry({ description: "What the server is called." }),
    );

    expect(wrapper.find("[data-testid='help-popover']").exists()).toBe(true);
    // a button, not a submit, so it can never submit the form the row sits in
    expect(helpControl(wrapper).attributes("type")).toBe("button");
    expect(wrapper.findComponent(MarkdownText).props("text")).toBe(
      "What the server is called.",
    );
    expect(wrapper.find(`a[href='${DOCS}']`).exists()).toBe(false);
  });

  it("adds a read more link inside the popover when a docs link is also set", () => {
    const wrapper = mountRow(
      entry({ description: "What the server is called.", help_link: DOCS }),
    );

    const readMore = wrapper.get(`a[href='${DOCS}']`);
    expect(readMore.attributes("target")).toBe("_blank");
    expect(readMore.attributes("rel")).toBe("noopener noreferrer");
    expect(helpControl(wrapper).element.tagName).toBe("BUTTON");
  });

  it("opens the docs directly for an entry with only a docs link", () => {
    const wrapper = mountRow(entry({ help_link: DOCS }));

    expect(wrapper.find("[data-testid='help-popover']").exists()).toBe(false);
    const control = helpControl(wrapper);
    expect(control.element.tagName).toBe("A");
    expect(control.attributes("href")).toBe(DOCS);
    expect(control.attributes("target")).toBe("_blank");
  });

  it("shows no help control when the entry has neither", () => {
    const wrapper = mountRow(entry({}));

    expect(wrapper.find("[aria-label='tooltip.help']").exists()).toBe(false);
    expect(wrapper.find("[data-testid='help-popover']").exists()).toBe(false);
  });

  it("keeps the help column on a control row but not on a divider", () => {
    const control = mountRow(entry({}));
    const divider = mountRow(entry({ type: ConfigEntryType.DIVIDER }));

    expect(control.element.children).toHaveLength(2);
    expect(control.find("span[aria-hidden='true']").exists()).toBe(true);
    expect(divider.element.children).toHaveLength(1);
  });

  it("drops an unsafe docs link but keeps the description popover", () => {
    const wrapper = mountRow(
      entry({
        description: "What the server is called.",
        help_link: "javascript:alert(1)",
      }),
    );

    expect(wrapper.find("[data-testid='help-popover']").exists()).toBe(true);
    expect(wrapper.findComponent(MarkdownText).props("text")).toBe(
      "What the server is called.",
    );
    // a rejected scheme never becomes a clickable link
    expect(wrapper.find("a").exists()).toBe(false);
  });

  it("shows no help control when the only docs link is unsafe", () => {
    const wrapper = mountRow(entry({ help_link: "javascript:alert(1)" }));

    expect(wrapper.find("[aria-label='tooltip.help']").exists()).toBe(false);
  });

  // the popover is real here (not stubbed), so clicking the ? proves it opens
  // and portals its content, which the structural tests above cannot show
  it("opens the popover on the real component when the ? is clicked", async () => {
    const wrapper = mount(ConfigEntryRow, {
      attachTo: document.body,
      props: {
        confEntry: entry({
          description: "What the server is called.",
          help_link: DOCS,
        }),
        showPasswordValues: false,
        disabled: false,
      },
      global: { stubs: { ConfigEntryField: { template: "<div />" } } },
    });

    await wrapper.get("[aria-label='tooltip.help']").trigger("click");
    await nextTick();
    await flushPromises();

    const content = document.body.querySelector(
      '[data-slot="popover-content"]',
    );
    expect(content?.textContent).toContain("What the server is called.");
    expect(
      content?.querySelector(`a[href='${DOCS}']`)?.getAttribute("target"),
    ).toBe("_blank");
  });
});

function entry(overrides: Partial<ConfigEntryUI>): ConfigEntryUI {
  return {
    key: "server_name",
    type: ConfigEntryType.STRING,
    category: "generic",
    default_value: null,
    label: "Server name",
    required: false,
    options: [],
    value: null,
    ...overrides,
  } as ConfigEntryUI;
}

describe("ConfigEntryRow field", () => {
  it("hands a dropdown that must keep its value to the field without a clear button", () => {
    const field = (clearable?: boolean) =>
      mount(ConfigEntryRow, {
        props: {
          confEntry: entry({}),
          showPasswordValues: false,
          disabled: false,
          ...(clearable === undefined ? {} : { clearable }),
        },
        global: { stubs: { ...STUBS, ConfigEntryField: true } },
      }).getComponent({ name: "ConfigEntryField" });

    expect(field().props("clearable")).toBe(true);
    expect(field(false).props("clearable")).toBe(false);
  });
});

describe("ConfigEntryRow help button", () => {
  const position = (confEntry: ConfigEntryUI) =>
    helpControl(mountRow(confEntry)).element.parentElement!.classList;

  // under a label of any height the control ends the field, so the button
  // ends there too
  it.each([
    ["a text field", {}],
    ["a number", { type: ConfigEntryType.INTEGER }],
    ["a dropdown", { options: [{ title: "FLAC", value: "flac" }] }],
    ["a list of values", { multi_value: true }],
    ["a text area", { format: "multiline" }],
  ])("is level with the end of %s", (_name, overrides) => {
    expect(position(entry({ help_link: DOCS, ...overrides }))).toContain(
      "self-end",
    );
  });

  it("is centred on the lines of a checkbox", () => {
    expect(
      position(entry({ help_link: DOCS, type: ConfigEntryType.BOOLEAN })),
    ).toContain("self-center");
  });

  it("leaves the line of the label above it to that label", () => {
    const LABEL_OVER_HELP = "[&_[data-field-label]]:-me-11";

    expect(mountRow(entry({ help_link: DOCS })).classes()).toContain(
      LABEL_OVER_HELP,
    );
    expect(
      mountRow(
        entry({ help_link: DOCS, type: ConfigEntryType.BOOLEAN }),
      ).classes(),
    ).not.toContain(LABEL_OVER_HELP);
  });
});

describe("ConfigEntryRow advanced tag", () => {
  const TAG = "[data-testid='config-entry-advanced']";
  // stands in for the field, which shows the tag after its label
  const FIELD = {
    components: { AdvancedTag },
    template: "<div data-testid='field'><AdvancedTag /></div>",
  };
  const mountAdvanced = (confEntry: ConfigEntryUI) =>
    mount(ConfigEntryRow, {
      props: { confEntry, showPasswordValues: false, disabled: false },
      global: { stubs: { ...STUBS, ConfigEntryField: FIELD } },
    });

  it("has the field show the tag after its label", () => {
    const wrapper = mountAdvanced(entry({ advanced: true }));

    expect(wrapper.findAll(TAG)).toHaveLength(1);
    expect(wrapper.get("[data-testid='field']").find(TAG).exists()).toBe(true);
  });

  it("has the field show the tag after the button of an action", () => {
    const wrapper = mountAdvanced(
      entry({ advanced: true, type: ConfigEntryType.ACTION }),
    );

    expect(wrapper.findAll(TAG)).toHaveLength(1);
    expect(wrapper.get("[data-testid='field']").find(TAG).exists()).toBe(true);
  });

  it("shows the tag beside a control that has no label to follow", () => {
    const wrapper = mountAdvanced(
      entry({ advanced: true, type: ConfigEntryType.ICON }),
    );

    expect(wrapper.findAll(TAG)).toHaveLength(1);
    expect(wrapper.get("[data-testid='field']").find(TAG).exists()).toBe(false);
  });

  it("shows no tag on a setting that is not advanced", () => {
    const wrapper = mountAdvanced(entry({}));

    expect(wrapper.find(TAG).exists()).toBe(false);
    expect(wrapper.classes()).not.toContain("opacity-90");
  });

  it("sets an advanced setting back a little", () => {
    expect(mountAdvanced(entry({ advanced: true })).classes()).toContain(
      "opacity-90",
    );
  });

  // the label of the text, number and dropdown fields
  it("is part of the label a field writes out", () => {
    const wrapper = mount(
      defineComponent({
        components: { LabeledField },
        setup() {
          provideAdvancedLabel(ref(true));
        },
        template:
          '<LabeledField label="Server name" input-id="name" error-id="name-error" />',
      }),
    );

    expect(wrapper.get("label").find(TAG).exists()).toBe(true);
    // the row it sits in can find it, to give it the width of the row
    expect(wrapper.get("label").attributes()).toHaveProperty(
      "data-field-label",
    );
  });
});

function mountRow(confEntry: ConfigEntryUI) {
  return mount(ConfigEntryRow, {
    props: { confEntry, showPasswordValues: false, disabled: false },
    global: {
      stubs: STUBS,
    },
  });
}

function helpControl(wrapper: ReturnType<typeof mountRow>) {
  return wrapper.get("[aria-label='tooltip.help']");
}
