import RemoveAliasDialog from "@/components/genre/RemoveAliasDialog.vue";
import type { RemoveAliasPreview } from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock } = vi.hoisted(() => ({
  apiMock: { previewRemoveGenreAlias: vi.fn(), removeGenreAlias: vi.fn() },
}));
vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const NO_ITEMS = { track: 0, album: 0, artist: 0 };

const preview = (
  overrides: Partial<RemoveAliasPreview> = {},
): RemoveAliasPreview => ({
  leaving: NO_ITEMS,
  staying: NO_ITEMS,
  resolves_to_after: [],
  becomes_own_genre: false,
  ...overrides,
});

enableAutoUnmount(afterEach);

async function openWith(loaded: RemoveAliasPreview) {
  apiMock.previewRemoveGenreAlias.mockResolvedValue(loaded);
  const wrapper = mount(RemoveAliasDialog, {
    attachTo: document.body,
    props: { modelValue: false, alias: "Grunge", genreItemId: "1" },
    global: { mocks: { $t: (key: string) => key } },
  });
  await wrapper.setProps({ modelValue: true });
  await flushPromises();
  return document.querySelector("[role='status']")?.textContent ?? "";
}

describe("RemoveAliasDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
  });

  it("names the genres the alias maps to afterwards", async () => {
    const text = await openWith(
      preview({
        resolves_to_after: [
          { genre_id: 2, name: "Rock", translation_key: null },
        ],
      }),
    );
    expect(text).toContain("genre_manage.preview_resolves_to");
  });

  it("says the alias becomes a genre of its own when no genre takes it", async () => {
    const text = await openWith(preview({ becomes_own_genre: true }));
    expect(text).toContain("genre_manage.preview_new_genre");
  });

  it("says the alias maps to no genre when it will not become one", async () => {
    const text = await openWith(preview());
    expect(text).toContain("genre_manage.preview_no_genre");
  });
});
