import ProviderRow from "@/components/settings/providers/ProviderRow.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import type { DirectiveBinding } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { providerConfig } from "../../fixtures/providerConfig";
import { providerManifest } from "../../fixtures/providerManifest";
import { api } from "@/plugins/api";

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

enableAutoUnmount(afterEach);

const VARIANTS = ["list", "card"] as const;

describe("ProviderRow", () => {
  it.each(VARIANTS)(
    "renders the name as an open button when manageable (%s)",
    (variant) => {
      const wrapper = mountRow({ variant, manageable: true, name: "Spotify" });

      const nameButton = wrapper.get('[data-testid="provider-open"]');
      expect(nameButton.element.tagName).toBe("BUTTON");
      expect(nameButton.text()).toBe("Spotify");
    },
  );

  it.each(VARIANTS)(
    "renders the name as plain text when not manageable (%s)",
    (variant) => {
      const wrapper = mountRow({ variant, manageable: false, name: "Spotify" });

      expect(wrapper.find('[data-testid="provider-open"]').exists()).toBe(
        false,
      );
      expect(wrapper.text()).toContain("Spotify");
    },
  );

  it.each(VARIANTS)(
    "emits open when the name button is clicked (%s)",
    async (variant) => {
      const wrapper = mountRow({ variant, manageable: true });

      await wrapper.get('[data-testid="provider-open"]').trigger("click");

      expect(wrapper.emitted("open")).toHaveLength(1);
    },
  );

  it.each(VARIANTS)(
    "emits open when the row is clicked and manageable (%s)",
    async (variant) => {
      const wrapper = mountRow({ variant, manageable: true });

      await wrapper.get('[data-testid="provider-row"]').trigger("click");

      expect(wrapper.emitted("open")).toHaveLength(1);
    },
  );

  it.each(VARIANTS)(
    "emits nothing when the row is clicked and not manageable (%s)",
    async (variant) => {
      const wrapper = mountRow({ variant, manageable: false });

      await wrapper.get('[data-testid="provider-row"]').trigger("click");

      expect(wrapper.emitted("open")).toBeUndefined();
    },
  );

  it.each(VARIANTS)(
    "shows the menu action and emits menu with the click event when manageable (%s)",
    async (variant) => {
      const wrapper = mountRow({ variant, manageable: true });

      await wrapper.get('[data-testid="provider-menu"]').trigger("click");

      const emitted = wrapper.emitted("menu");
      expect(emitted).toBeTruthy();
      expect(emitted?.[0]).toHaveLength(1);
      expect(emitted?.[0]?.[0]).toBeInstanceOf(Event);
    },
  );

  it.each(VARIANTS)(
    "emits menu and suppresses the native menu on right-click when manageable (%s)",
    async (variant) => {
      const wrapper = mountRow({ variant, manageable: true });
      const event = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 2,
      });

      wrapper.get('[data-testid="provider-row"]').element.dispatchEvent(event);

      expect(wrapper.emitted("menu")).toEqual([[event]]);
      expect(event.defaultPrevented).toBe(true);
    },
  );

  it.each(VARIANTS)(
    "leaves the native menu alone on right-click when not manageable (%s)",
    async (variant) => {
      const wrapper = mountRow({ variant, manageable: false });
      const event = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 2,
      });

      wrapper.get('[data-testid="provider-row"]').element.dispatchEvent(event);

      expect(wrapper.emitted("menu")).toBeUndefined();
      expect(event.defaultPrevented).toBe(false);
    },
  );

  it.each(VARIANTS)(
    "emits menu on long-press when manageable and not otherwise (%s)",
    (variant) => {
      const event = new Event("touchstart");

      const manageable = mountRow({ variant, manageable: true });
      holdHandler(event);
      expect(manageable.emitted("menu")).toEqual([[event]]);

      const readOnly = mountRow({ variant, manageable: false });
      holdHandler(event);
      expect(readOnly.emitted("menu")).toBeUndefined();
    },
  );

  it.each(VARIANTS)(
    "swallows the click that follows a long-press instead of opening (%s)",
    async (variant) => {
      const wrapper = mountRow({ variant, manageable: true });
      const row = wrapper.get('[data-testid="provider-row"]');

      holdHandler(new Event("touchstart"));
      await row.trigger("click");
      expect(wrapper.emitted("open")).toBeUndefined();

      await row.trigger("click");
      expect(wrapper.emitted("open")).toHaveLength(1);
    },
  );

  it.each(VARIANTS)(
    "hides the menu action when not manageable (%s)",
    (variant) => {
      const wrapper = mountRow({ variant, manageable: false });

      expect(wrapper.find('[data-testid="provider-menu"]').exists()).toBe(
        false,
      );
    },
  );

  it.each(VARIANTS)(
    "shows the access summary when provided (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        accessSummary: "Shared with everyone",
      });

      expect(wrapper.get('[data-testid="provider-access"]').text()).toBe(
        "Shared with everyone",
      );
    },
  );

  it.each(VARIANTS)(
    "hides the access summary when it is null or unset (%s)",
    (variant) => {
      expect(
        mountRow({ variant, accessSummary: null })
          .find('[data-testid="provider-access"]')
          .exists(),
      ).toBe(false);
      expect(
        mountRow({ variant, accessSummary: undefined })
          .find('[data-testid="provider-access"]')
          .exists(),
      ).toBe(false);
    },
  );

  it.each(VARIANTS)(
    "shows the status badge when a status variant is set (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        statusVariant: "destructive",
        statusLabel: "Needs attention",
      });

      expect(wrapper.get('[data-testid="provider-status"]').text()).toBe(
        "Needs attention",
      );
    },
  );

  it.each(VARIANTS)(
    "hides the status badge when no status variant is set (%s)",
    (variant) => {
      const wrapper = mountRow({ variant, statusVariant: undefined });

      expect(wrapper.find('[data-testid="provider-status"]').exists()).toBe(
        false,
      );
    },
  );

  it.each(VARIANTS)(
    "shows a loading source as a spinner by its name (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        statusIcon: "loading",
        statusLabel: "Loading",
      });

      const icon = wrapper.get('[data-testid="provider-status-icon"]');
      expect(icon.attributes("aria-label")).toBe("Loading");
      expect(icon.get("svg").classes()).toContain("animate-spin");
      expect(wrapper.find('[data-testid="provider-status"]').exists()).toBe(
        false,
      );
    },
  );

  it.each(VARIANTS)("says which provider a provider needs (%s)", (variant) => {
    api.providerManifests.plex = providerManifest({
      domain: "plex",
      name: "Plex",
    });
    api.providerManifests.plex_connect = providerManifest({
      domain: "plex_connect",
      depends_on: "plex",
    });
    try {
      const wrapper = mountRow({
        variant,
        config: providerConfig({ domain: "plex_connect" }),
      });

      expect(wrapper.get('[data-testid="provider-dependency"]').text()).toBe(
        "settings.provider_needs",
      );
    } finally {
      delete api.providerManifests.plex;
      delete api.providerManifests.plex_connect;
    }
  });

  it("says nothing about a provider that needs no other one", () => {
    expect(
      mountRow().find('[data-testid="provider-dependency"]').exists(),
    ).toBe(false);
  });

  it("shows a disabled source as a still icon by its name in the list", () => {
    const wrapper = mountRow({
      variant: "list",
      statusIcon: "disabled",
      statusLabel: "Disabled",
    });

    const icon = wrapper.get('[data-testid="provider-status-icon"]');
    expect(icon.attributes("aria-label")).toBe("Disabled");
    expect(icon.get("svg").classes()).not.toContain("animate-spin");
  });

  it("says a disabled source is disabled on the grey banner of its card", () => {
    const wrapper = mountRow({
      variant: "card",
      statusIcon: "disabled",
      statusLabel: "Disabled",
      config: providerConfig({ enabled: false }),
    });

    const art = wrapper.get('[data-testid="catalog-art"]');
    expect(art.attributes("data-art")).toBe("light");
    expect(art.get('[data-testid="provider-status"]').text()).toBe("Disabled");
    expect(wrapper.find('[data-testid="provider-status-icon"]').exists()).toBe(
      false,
    );
  });

  it.each(VARIANTS)(
    "does not open the provider when its status icon is tapped (%s)",
    async (variant) => {
      const wrapper = mountRow({
        variant,
        manageable: true,
        statusIcon: "loading",
        statusLabel: "Loading",
      });

      await wrapper
        .get('[data-testid="provider-status-icon"]')
        .trigger("click");

      expect(wrapper.emitted("open")).toBeUndefined();
    },
  );

  it.each(VARIANTS)("shows no status icon by default (%s)", (variant) => {
    const wrapper = mountRow({ variant });

    expect(wrapper.find('[data-testid="provider-status-icon"]').exists()).toBe(
      false,
    );
  });

  it.each(VARIANTS)(
    "puts the community icon after the status icon (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        statusIcon: "loading",
        statusLabel: "Loading",
        community: true,
      });

      const testIds = wrapper
        .findAll('[data-testid$="-icon"], [data-testid="community-marker"]')
        .map((el) => el.attributes("data-testid"));
      expect(testIds).toEqual(["provider-status-icon", "community-marker"]);
    },
  );

  it.each(VARIANTS)(
    "marks a community provider with an icon by its name (%s)",
    (variant) => {
      const wrapper = mountRow({ variant, community: true });

      expect(
        wrapper
          .get('[data-testid="community-marker"]')
          .attributes("aria-label"),
      ).toBe("settings.provider_community_maintained");
    },
  );

  it.each(VARIANTS)("leaves a core provider unmarked (%s)", (variant) => {
    const wrapper = mountRow({ variant, community: false });

    expect(wrapper.find('[data-testid="community-marker"]').exists()).toBe(
      false,
    );
  });

  it.each(VARIANTS)(
    "shows the reconfigure action and emits reconfigure when in error and reconfigurable (%s)",
    async (variant) => {
      const wrapper = mountRow({
        variant,
        isError: true,
        reconfigurable: true,
      });

      await wrapper.get('[data-testid="provider-action"]').trigger("click");

      expect(wrapper.emitted("reconfigure")).toHaveLength(1);
    },
  );

  it.each(VARIANTS)(
    "hides the reconfigure action when the source is not in error (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        isError: false,
        reconfigurable: true,
      });

      expect(wrapper.find('[data-testid="provider-action"]').exists()).toBe(
        false,
      );
    },
  );

  it.each(VARIANTS)(
    "hides the reconfigure action when it is not reconfigurable (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        isError: true,
        reconfigurable: false,
      });

      expect(wrapper.find('[data-testid="provider-action"]').exists()).toBe(
        false,
      );
    },
  );

  it.each(VARIANTS)(
    "announces the running sync as an accessible status (%s)",
    (variant) => {
      const wrapper = mountRow({ variant, syncing: true });

      const indicator = wrapper.get('[title="settings.sync_running"]');
      expect(indicator.attributes("role")).toBe("status");
      expect(indicator.attributes("aria-label")).toBe("settings.sync_running");
    },
  );

  it.each(VARIANTS)(
    "hides the sync spinner when not syncing (%s)",
    (variant) => {
      const wrapper = mountRow({ variant, syncing: false });

      expect(wrapper.find('[title="settings.sync_running"]').exists()).toBe(
        false,
      );
    },
  );

  it.each(VARIANTS)(
    "shows the error text instead of the description when in error (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        isError: true,
        errorText: "Needs re-authentication",
        description: "A great music service",
      });

      expect(wrapper.text()).toContain("Needs re-authentication");
      expect(wrapper.text()).not.toContain("A great music service");
    },
  );

  it.each(VARIANTS)(
    "shows the description when the source is healthy (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        isError: false,
        description: "A great music service",
      });

      expect(wrapper.text()).toContain("A great music service");
    },
  );

  it.each(VARIANTS)(
    "shows the details it is given under the description (%s)",
    (variant) => {
      const wrapper = mountRow(
        { variant, description: "A great music service" },
        { details: '<span data-testid="details">Up to date</span>' },
      );

      const description = wrapper
        .findAll("p")
        .find((element) => element.text() === "A great music service")!;
      const details = wrapper.get('[data-testid="details"]');
      expect(details.text()).toBe("Up to date");
      expect(
        description.element.compareDocumentPosition(details.element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );

  it.each(VARIANTS)(
    "dims the row when the source is disabled (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        config: providerConfig({ enabled: false }),
      });

      expect(wrapper.get('[data-testid="provider-row"]').classes()).toContain(
        "opacity-60",
      );
    },
  );

  it.each(VARIANTS)(
    "does not dim the row when the source is enabled (%s)",
    (variant) => {
      const wrapper = mountRow({
        variant,
        config: providerConfig({ enabled: true }),
      });

      expect(
        wrapper.get('[data-testid="provider-row"]').classes(),
      ).not.toContain("opacity-60");
    },
  );

  it.each(VARIANTS)(
    "says what the source offers as plain text (%s)",
    (variant) => {
      const wrapper = mountRow({ variant, labels: ["library", "live"] });

      const labels = wrapper.get('[data-testid="provider-labels"]');
      expect(
        labels.findAll("[data-label]").map((label) => label.text()),
      ).toEqual([
        "settings.source_labels.library",
        "settings.source_labels.live",
      ]);
      expect(labels.text()).toBe(
        "settings.source_labels.library · settings.source_labels.live",
      );
      expect(labels.find('[data-slot="badge"]').exists()).toBe(false);
    },
  );

  it.each(VARIANTS)("says what the plugin delivers (%s)", (variant) => {
    const wrapper = mountRow({ variant, labels: ["ai", "fun"] });

    expect(
      wrapper
        .findAll('[data-testid="provider-labels"] [data-label]')
        .map((label) => label.text()),
    ).toEqual(["settings.plugin_labels.ai", "settings.plugin_labels.fun"]);
  });

  it.each(VARIANTS)(
    "shows no labels for a provider that offers none, or only other (%s)",
    (variant) => {
      for (const labels of [[], undefined, ["other" as const]]) {
        const wrapper = mountRow({ variant, labels });

        expect(wrapper.find('[data-testid="provider-labels"]').exists()).toBe(
          false,
        );
      }
    },
  );

  it("renders an item without an outline of its own as the list root", () => {
    const wrapper = mountRow({ variant: "list" });

    const root = wrapper.get('[data-testid="provider-row"]');
    expect(root.attributes("data-slot")).toBe("item");
    // the list draws one box around its rows
    expect(root.classes()).not.toContain("border-border");
    // the row only follows the pointer, so it must not read as a control that
    // wraps the name button
    expect(root.attributes("role")).toBeUndefined();
  });

  it.each(VARIANTS)(
    "shows the error reason in red and the description muted (%s)",
    (variant) => {
      const error = mountRow({ variant, isError: true, errorText: "Failed" });
      const healthy = mountRow({ variant, description: "A music service" });

      const reason = error.get('[data-testid="provider-error"]').classes();
      expect(reason).toContain("text-destructive");
      expect(reason).not.toContain("text-muted-foreground");
      expect(
        healthy
          .findAll("p")
          .find((element) => element.text() === "A music service")!
          .classes(),
      ).toContain("text-muted-foreground");
    },
  );

  it("tints the list row of a source that needs attention", () => {
    expect(
      mountRow({ variant: "list", isError: true })
        .get('[data-testid="provider-row"]')
        .classes(),
    ).toContain("bg-destructive/5");
    expect(
      mountRow({ variant: "list", isError: false })
        .get('[data-testid="provider-row"]')
        .classes(),
    ).not.toContain("bg-destructive/5");
  });

  it("gives the list row a cell for each column of the list", () => {
    const wrapper = mountRow({
      variant: "list",
      labels: ["library"],
      accessSummary: "Shared with everyone",
    });
    const narrow = mountRow({
      variant: "list",
      columns: { offers: false, access: false },
      labels: ["library"],
      accessSummary: "Shared with everyone",
    });

    expect(wrapper.find('[data-testid="provider-labels"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="provider-access"]').exists()).toBe(true);
    expect(narrow.find('[data-testid="provider-labels"]').exists()).toBe(false);
    expect(narrow.find('[data-testid="provider-access"]').exists()).toBe(false);
  });

  it("renders the Marketplace card as the card root", () => {
    const wrapper = mountRow({ variant: "card" });

    const root = wrapper.get('[data-testid="provider-row"]');
    expect(root.attributes("data-slot")).toBe("card");
    expect(root.find('[data-testid="catalog-art"]').exists()).toBe(true);
    expect(root.attributes("role")).toBeUndefined();
  });

  it("puts the status on a red banner and only the reason in the card", () => {
    const wrapper = mountRow({
      variant: "card",
      isError: true,
      statusVariant: "destructive",
      statusLabel: "Authentication required",
      errorText: "Sign in again to keep using this account",
    });

    const art = wrapper.get('[data-testid="catalog-art"]');
    expect(art.attributes("data-art")).toBe("error");
    expect(art.get('[data-testid="provider-status"]').text()).toBe(
      "Authentication required",
    );
    const reason = wrapper.get('[data-testid="provider-error"]');
    expect(reason.text()).toBe("Sign in again to keep using this account");
    expect(wrapper.text().split("Authentication required")).toHaveLength(2);
  });

  it.each(VARIANTS)(
    "offers to remove an entry that cannot be opened (%s)",
    async (variant) => {
      const wrapper = mountRow({
        variant,
        manageable: false,
        removable: true,
        isError: true,
        errorText: "This provider is no longer available.",
      });

      expect(wrapper.find('[data-testid="provider-open"]').exists()).toBe(
        false,
      );
      expect(wrapper.text()).toContain("This provider is no longer available.");
      await wrapper.get('[data-testid="provider-remove"]').trigger("click");

      expect(wrapper.emitted("remove")).toHaveLength(1);
      expect(wrapper.emitted("open")).toBeUndefined();
    },
  );

  it.each(VARIANTS)("offers no remove by default (%s)", (variant) => {
    const wrapper = mountRow({ variant, isError: true });

    expect(wrapper.find('[data-testid="provider-remove"]').exists()).toBe(
      false,
    );
  });

  it("adds interactive hover styling to the card root when manageable", () => {
    const wrapper = mountRow({ variant: "card", manageable: true });

    const root = wrapper.get('[data-testid="provider-row"]');
    expect(root.classes()).toContain("card-hover");
  });

  it("leaves the card root static when not manageable", () => {
    const wrapper = mountRow({ variant: "card", manageable: false });

    const root = wrapper.get('[data-testid="provider-row"]');
    expect(root.classes()).not.toContain("card-hover");
  });
});

// the long-press directive is registered by a plugin the test skips, so a
// stand-in captures the handler bound to it
let holdHandler: (event: Event) => void;

function mountRow(
  overrides: Partial<InstanceType<typeof ProviderRow>["$props"]> = {},
  slots: Record<string, string> = {},
) {
  return mount(ProviderRow, {
    slots,
    props: {
      config: providerConfig(),
      variant: "list",
      columns: { offers: true, access: true },
      manageable: true,
      reconfigurable: false,
      syncing: false,
      name: "Spotify",
      ...overrides,
    },
    global: {
      stubs: { ProviderIcon: true },
      directives: {
        hold: {
          mounted: (_el: Element, binding: DirectiveBinding) => {
            holdHandler = binding.value;
          },
        },
      },
    },
  });
}
