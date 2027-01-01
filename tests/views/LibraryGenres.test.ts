import LibraryGenres from "@/views/LibraryGenres.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

const scrollRestore = vi.hoisted(() =>
  vi.fn<(content: { value?: HTMLElement }) => void>(),
);
vi.mock("@/composables/useHistoryScrollRestore", () => ({
  useHistoryScrollRestore: scrollRestore,
}));
vi.mock("@/plugins/api", () => ({
  default: { subscribe_multi: () => () => {} },
}));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope: () => false } }));
vi.mock("@/components/Toolbar.vue", () => ({
  default: { name: "Toolbar", template: "<header />" },
}));
vi.mock("@/components/AddGenreDialog.vue", () => ({
  default: { name: "AddGenreDialog", template: "<i />" },
}));
vi.mock("@/components/ItemsListing.vue", () => ({
  default: {
    name: "ItemsListing",
    props: { restoreState: [Boolean, String] },
    template: "<div />",
  },
}));

describe("LibraryGenres", () => {
  it("comes back to where it was left", () => {
    const wrapper = mount(LibraryGenres, {
      global: { mocks: { $t: (key: string) => key } },
    });

    expect(scrollRestore.mock.lastCall?.[0].value).toBe(
      wrapper.get("section").element,
    );
    expect(
      wrapper
        .findAllComponents({ name: "ItemsListing" })
        .map((listing) => listing.props("restoreState")),
    ).toEqual(["back", "back", "back"]);
  });
});
