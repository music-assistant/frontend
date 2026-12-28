import GenreTagsAdmin from "@/components/genre/GenreTagsAdmin.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { genre } from "../../fixtures/genre";

const { asIs } = vi.hoisted(() => ({ asIs: { value: false } }));
vi.mock("@/composables/useGenreTagsAsIs", () => ({
  useGenreTagsAsIs: () => ref(asIs.value),
}));

vi.mock("@/components/genre/GenrePatchBay.vue", () => ({
  default: { name: "GenrePatchBay", template: "<div />" },
}));
vi.mock("@/components/genre/GenreAliasManager.vue", () => ({
  default: { name: "GenreAliasManager", template: "<div />" },
}));

enableAutoUnmount(afterEach);
afterEach(() => {
  localStorage.clear();
  asIs.value = false;
});

const mountAdmin = (options: { attachTo?: HTMLElement } = {}) =>
  mount(GenreTagsAdmin, {
    ...options,
    props: { genre: genre(), existingGenreNames: new Set<string>() },
    global: { mocks: { $t: (key: string) => key } },
  });
const shown = (wrapper: ReturnType<typeof mountAdmin>, name: string) =>
  wrapper.findComponent({ name }).exists();

describe("GenreTagsAdmin", () => {
  it("starts on the patch bay and remembers the list view", async () => {
    const wrapper = mountAdmin();
    expect(shown(wrapper, "GenrePatchBay")).toBe(true);

    await wrapper.find("button[role='switch']").trigger("click");

    expect(shown(wrapper, "GenreAliasManager")).toBe(true);
    expect(shown(mountAdmin(), "GenreAliasManager")).toBe(true);
  });

  it("switches to the list and its switch when the patch bay asks", async () => {
    const wrapper = mountAdmin({ attachTo: document.body });

    wrapper.findComponent({ name: "GenrePatchBay" }).vm.$emit("openList");
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        wrapper.find("button[role='switch']").element,
      ),
    );
    expect(shown(wrapper, "GenreAliasManager")).toBe(true);
  });

  it("shows only the list while genre tags are kept as is", () => {
    asIs.value = true;
    const wrapper = mountAdmin();

    expect(shown(wrapper, "GenrePatchBay")).toBe(false);
    expect(shown(wrapper, "GenreAliasManager")).toBe(true);
    expect(wrapper.find("button[role='switch']").exists()).toBe(false);
  });
});
