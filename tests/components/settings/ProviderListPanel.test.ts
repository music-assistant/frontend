import ProviderListPanel from "@/components/settings/providers/ProviderListPanel.vue";
import { ProviderType } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { providerConfig } from "../../fixtures/providerConfig";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("@/helpers/provider_permissions", () => ({
  canOwnSources: () => true,
}));

const ROWS = '[data-testid="row"]';
const EMPTY = '[data-testid="sign-in-methods-empty"]';

function mountPanel(
  viewMode: "list" | "card",
  names: string[],
  slots: Record<string, string> = {
    leading: '<p data-testid="row">leading</p>',
  },
) {
  const items = names.map((name) =>
    providerConfig({ instance_id: name, type: ProviderType.AUTH }),
  );
  return mount(ProviderListPanel, {
    props: {
      list: {
        type: ProviderType.AUTH,
        searchQuery: "",
        labels: [],
        labelFilter: null,
        filteredProviders: items,
        sections: items.length ? [{ key: "all", items }] : [],
        showSearch: false,
        canAdd: true,
        showEmptyState: !items.length,
      },
      loaded: true,
      viewMode,
      columns: { offers: false, access: false },
    },
    slots: {
      ...slots,
      row: `<template #row="{ item }"><p data-testid="row">{{ item.instance_id }}</p></template>`,
    },
    global: { mocks: { $t: (key: string) => key } },
  });
}

type Wrapper = ReturnType<typeof mountPanel>;
const rows = (wrapper: Wrapper) =>
  wrapper.findAll(ROWS).map((row) => row.text());
const count = (wrapper: Wrapper) =>
  wrapper.get('[data-testid="panel-count"]').text();

describe.each(["list", "card"] as const)(
  "a row above the providers in the %s view",
  (viewMode) => {
    it("comes first and counts along", () => {
      const wrapper = mountPanel(viewMode, ["one", "two"]);

      expect(rows(wrapper)).toEqual(["leading", "one", "two"]);
      expect(count(wrapper)).toBe("3");
    });

    it("stays above the empty state without any provider", () => {
      const wrapper = mountPanel(viewMode, []);

      expect(rows(wrapper)).toEqual(["leading"]);
      expect(count(wrapper)).toBe("1");
      expect(wrapper.find(EMPTY).exists()).toBe(true);
    });

    it("takes no room when the page has none", () => {
      const wrapper = mountPanel(viewMode, [], {});

      expect(wrapper.find('[data-testid="provider-section"]').exists()).toBe(
        false,
      );
      expect(count(wrapper)).toBe("0");
    });
  },
);
