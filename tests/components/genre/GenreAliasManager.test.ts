import GenreAliasManager from "@/components/genre/GenreAliasManager.vue";
import PromoteAliasDialog from "@/components/genre/PromoteAliasDialog.vue";
import RemoveAliasDialog from "@/components/genre/RemoveAliasDialog.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { genre } from "../../fixtures/genre";

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

enableAutoUnmount(afterEach);

async function mountAliases() {
  const wrapper = mount(GenreAliasManager, {
    props: {
      genre: genre({ name: "Rock", genre_aliases: ["Rock", "Hard Rock"] }),
      existingGenreNames: new Set<string>(),
    },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        Toolbar: {
          emits: ["title-clicked"],
          template:
            "<button @click=\"$emit('title-clicked')\">Aliases</button>",
        },
        VList: { template: '<div role="list"><slot /></div>' },
        VDivider: true,
        LinkAliasDialog: true,
        CreateAliasDialog: true,
        RemoveAliasDialog: true,
        PromoteAliasDialog: true,
      },
    },
  });
  await wrapper.get("button").trigger("click");
  return wrapper;
}

it("offers promotion through its own button without making the row a button", async () => {
  const wrapper = await mountAliases();
  const row = wrapper.get('[data-slot="item"]');

  expect(row.attributes("role")).toBe("listitem");
  expect(wrapper.get('[role="list"]').element.contains(row.element)).toBe(true);
  expect(row.attributes("tabindex")).toBeUndefined();
  await wrapper.get('button[aria-label="promote_alias"]').trigger("click");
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
