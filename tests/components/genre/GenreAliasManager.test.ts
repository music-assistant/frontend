import GenreAliasManager from "@/components/genre/GenreAliasManager.vue";
import PromoteAliasDialog from "@/components/genre/PromoteAliasDialog.vue";
import RemoveAliasDialog from "@/components/genre/RemoveAliasDialog.vue";
import type { ToolBarMenuItem } from "@/components/Toolbar.vue";
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { genre } from "../../fixtures/genre";

const { apiMock, hasScopeMock } = vi.hoisted(() => ({
  apiMock: { getCoreConfigValue: vi.fn() },
  hasScopeMock: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: hasScopeMock },
}));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

enableAutoUnmount(afterEach);

const ToolbarStub = {
  props: ["menuItems"],
  emits: ["title-clicked"],
  template: "<button @click=\"$emit('title-clicked')\">Aliases</button>",
};
const PROMOTE = 'button[aria-label="promote_alias"]';

beforeEach(() => {
  hasScopeMock.mockReturnValue(true);
});

async function mountAliases(tagsAsIs = false) {
  apiMock.getCoreConfigValue.mockResolvedValue(tagsAsIs);
  const wrapper = mount(GenreAliasManager, {
    props: {
      genre: genre({ name: "Rock", genre_aliases: ["Rock", "Hard Rock"] }),
      existingGenreNames: new Set<string>(),
    },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        Toolbar: ToolbarStub,
        VList: { template: '<div role="list"><slot /></div>' },
        VDivider: true,
        LinkAliasDialog: true,
        CreateAliasDialog: true,
        RemoveAliasDialog: true,
        PromoteAliasDialog: true,
      },
    },
  });
  await flushPromises();
  await wrapper.get("button").trigger("click");
  return wrapper;
}

const toolbarLabels = (wrapper: VueWrapper) =>
  (
    wrapper.getComponent(ToolbarStub).props("menuItems") as ToolBarMenuItem[]
  ).map((item) => item.label);

it("offers promotion through its own button without making the row a button", async () => {
  const wrapper = await mountAliases();
  const row = wrapper.get('[data-slot="item"]');

  expect(row.attributes("role")).toBe("listitem");
  expect(wrapper.get('[role="list"]').element.contains(row.element)).toBe(true);
  expect(row.attributes("tabindex")).toBeUndefined();
  await wrapper.get(PROMOTE).trigger("click");
  expect(wrapper.getComponent(PromoteAliasDialog).props()).toMatchObject({
    modelValue: true,
    alias: "Hard Rock",
  });
});

it("removes an alias without opening promotion", async () => {
  const wrapper = await mountAliases();

  await wrapper.get('button[aria-label="remove_alias"]').trigger("click");
  expect(wrapper.getComponent(RemoveAliasDialog).props()).toMatchObject({
    modelValue: true,
    alias: "Hard Rock",
  });
  expect(wrapper.getComponent(PromoteAliasDialog).props("modelValue")).toBe(
    false,
  );
});

it("offers linking and adding aliases while genre tags get folded into the catalog", async () => {
  const wrapper = await mountAliases(false);

  expect(toolbarLabels(wrapper)).toEqual(
    expect.arrayContaining(["link_alias", "add_alias"]),
  );
});

it("offers neither linking nor adding nor promoting aliases while genres are kept exactly as tagged", async () => {
  const wrapper = await mountAliases(true);

  expect(toolbarLabels(wrapper)).not.toContain("link_alias");
  expect(toolbarLabels(wrapper)).not.toContain("add_alias");
  expect(wrapper.find(PROMOTE).exists()).toBe(false);
  expect(wrapper.find('button[aria-label="remove_alias"]').exists()).toBe(true);
});
