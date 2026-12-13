import SettingsOverview from "@/components/settings/SettingsOverview.vue";
import SettingsSectionLink from "@/components/settings/SettingsSectionLink.vue";
import {
  availableSettingsSections,
  type SettingsSection,
} from "@/helpers/settings_sections";
import {
  hasCompanionSettings,
  openCompanionSettings,
} from "@/plugins/companion";
import { toast } from "vue-sonner";
import { enableAutoUnmount, mount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../../fixtures/scopes";

const { emit } = vi.hoisted(() => ({ emit: vi.fn() }));

vi.mock("@/plugins/eventbus", () => ({ eventbus: { emit } }));

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

const RouterLinkStub = {
  props: ["to"],
  template: '<a :href="JSON.stringify(to)"><slot /></a>',
};

enableAutoUnmount(afterEach);

const ADMIN_SECTIONS = availableSettingsSections(
  scopeChecker(BUILTIN_ROLE_SCOPES.admin),
);

vi.mock("@/plugins/companion", async () => ({
  hasCompanionSettings: (await import("vue")).ref(false),
  openCompanionSettings: vi.fn(),
}));
vi.mock("vue-sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe("Desktop Companion settings", () => {
  afterEach(() => {
    hasCompanionSettings.value = false;
    vi.clearAllMocks();
  });

  it.each(["card", "list"] as const)(
    "opens from the %s view without admin scopes",
    async (mode) => {
      const wrapper = mountOverview(
        availableSettingsSections(() => false),
        mode,
      );
      expect(wrapper.text()).not.toContain("settings.desktop_companion");
      hasCompanionSettings.value = true;
      await wrapper.vm.$nextTick();
      const button = wrapper.get("button");
      expect(button.text()).toContain("settings.desktop_companion");
      await button.trigger("click");
      await flushPromises();
      expect(openCompanionSettings).toHaveBeenCalledOnce();
      expect(toast.success).toHaveBeenCalledWith(
        "settings.desktop_companion_opened",
      );
    },
  );

  it("reports a failed request to open the window", async () => {
    hasCompanionSettings.value = true;
    vi.mocked(openCompanionSettings).mockRejectedValueOnce(new Error());
    const wrapper = mountOverview(
      availableSettingsSections(() => false),
      "list",
    );
    await wrapper.get("button").trigger("click");
    await flushPromises();
    expect(toast.error).toHaveBeenCalledWith(
      "settings.desktop_companion_error",
    );
  });
});

describe("SettingsOverview as cards", () => {
  it("leads with the Marketplace as a banner", () => {
    const wrapper = mountOverview(ADMIN_SECTIONS, "card");

    const banner = wrapper.get('[data-testid="settings-marketplace-banner"]');
    expect(wrapper.get("a").attributes("data-testid")).toBe(
      "settings-marketplace-banner",
    );
    expect(JSON.parse(banner.attributes("href")!)).toEqual({
      name: "catalog",
    });
    expect(banner.get("h3").text()).toBe("settings.catalog.title");
    expect(banner.text()).toContain("settings.catalog.description");
  });

  it("features Music and Players with their icon beside their text", () => {
    const wrapper = mountOverview(ADMIN_SECTIONS, "card");

    expect(sectionsOf(wrapper, "featured")).toEqual(["music", "players"]);
    const music = wrapper.get('[data-testid="settings-section-featured"]');
    expect(music.text()).toContain("settings.music_description");
  });

  it("shows the other sections as compact cards, in their order", () => {
    const wrapper = mountOverview(ADMIN_SECTIONS, "card");

    expect(sectionsOf(wrapper, "card")).toEqual([
      "plugin_providers",
      "ai",
      "profile",
      "users",
      "system",
      "troubleshoot",
      "about",
    ]);
  });

  it("puts the chevron of every card beside its title", () => {
    const wrapper = mountOverview(ADMIN_SECTIONS, "card");

    const cards = wrapper.findAll(
      [
        '[data-testid="settings-marketplace-banner"]',
        '[data-testid="settings-section-featured"]',
        '[data-testid="settings-section-card"]',
      ].join(", "),
    );
    expect(cards).toHaveLength(ADMIN_SECTIONS.length);
    for (const card of cards) {
      const titleRow = card.get("h3").element.parentElement;
      expect(titleRow?.querySelector(".lucide-chevron-right")).not.toBeNull();
    }
  });

  it("opens the troubleshooter from its card instead of leading to a page", async () => {
    const wrapper = mountOverview(ADMIN_SECTIONS, "card");

    const card = wrapper
      .findAll('[data-testid="settings-section-card"]')
      .find((candidate) => candidate.text().includes("settings.troubleshoot"));
    expect(card?.element.tagName).toBe("BUTTON");
    await card?.trigger("click");

    expect(emit).toHaveBeenCalledExactlyOnceWith("setupFlowDialog", {
      kind: "troubleshoot",
    });
  });

  it("leaves the banner out for a role that may not add anything", () => {
    const wrapper = mountOverview(
      availableSettingsSections(scopeChecker(BUILTIN_ROLE_SCOPES.guest)),
      "card",
    );

    expect(
      wrapper.find('[data-testid="settings-marketplace-banner"]').exists(),
    ).toBe(false);
    expect(sectionsOf(wrapper, "featured")).toEqual([]);
  });
});

describe("SettingsOverview as a list", () => {
  it("lists every section in its order, the Marketplace first", () => {
    const wrapper = mountOverview(ADMIN_SECTIONS, "list");

    expect(
      wrapper
        .findAllComponents(SettingsSectionLink)
        .map((link) => link.props("section").key),
    ).toEqual(ADMIN_SECTIONS.map((section) => section.key));
    expect(
      wrapper.find('[data-testid="settings-marketplace-banner"]').exists(),
    ).toBe(false);
  });

  it("opens the troubleshooter from its row", async () => {
    emit.mockClear();
    const wrapper = mountOverview(ADMIN_SECTIONS, "list");

    const row = wrapper
      .findAll("nav button")
      .find((candidate) => candidate.text().includes("settings.troubleshoot"));
    await row?.trigger("click");

    expect(emit).toHaveBeenCalledExactlyOnceWith("setupFlowDialog", {
      kind: "troubleshoot",
    });
  });
});

function mountOverview(
  sections: readonly SettingsSection[],
  viewMode: "list" | "card",
) {
  return mount(SettingsOverview, {
    props: { sections, viewMode },
    global: { stubs: { RouterLink: RouterLinkStub } },
  });
}

// the sections shown as the given kind of card, in their order
function sectionsOf(
  wrapper: ReturnType<typeof mountOverview>,
  variant: "featured" | "card",
) {
  return wrapper
    .findAllComponents(SettingsSectionLink)
    .filter((link) => link.props("variant") === variant)
    .map((link) => link.props("section").key);
}
