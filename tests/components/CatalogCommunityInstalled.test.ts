/**
 * @vitest-environment jsdom
 *
 * DOMPurify (used by the rendered release notes) needs a spec-complete DOM; the
 * suite's default happy-dom discards elements it should keep.
 */
import CatalogCommunityInstalled from "@/components/settings/catalog/CatalogCommunityInstalled.vue";
import {
  type CommunityProvider,
  CommunityProviderState,
} from "@/plugins/api/interfaces";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { communityProvider } from "../fixtures/communityProvider";
import { providerManifest } from "../fixtures/providerManifest";

vi.mock("@/plugins/api", () => ({
  api: { providers: {}, providerManifests: {} },
}));
vi.mock("@/plugins/breakpoint", () => ({
  getBreakpointValue: vi.fn(() => false),
}));
// a translation shows its key followed by the values it names
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, named?: Record<string, unknown>) =>
    [key, ...Object.values(named ?? {})].join(" "),
}));

const RELEASE_URL = "https://github.com/jane/radio/releases/tag/v1.2.0";

const updatable = (overrides: Partial<CommunityProvider> = {}) =>
  communityProvider("radio", {
    state: CommunityProviderState.UPDATE_AVAILABLE,
    installed_version: "1.1.0",
    update_version: "1.2.0",
    manifest: providerManifest({ domain: "radio", name: "Radio Garden" }),
    ...overrides,
  });

function mountInstalled(provider: CommunityProvider) {
  return mount(CatalogCommunityInstalled, {
    attachTo: document.body,
    props: {
      providers: [provider],
      removing: new Set<string>(),
      isUpdating: () => false,
      updatingAll: false,
    },
    global: { mocks: { $t: (key: string) => key } },
  });
}

const find = (testId: string) =>
  document.querySelector<HTMLElement>(`[data-testid='${testId}']`);

describe("CatalogCommunityInstalled release notes", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("opens the release notes of the update in a dialog, with a link to the release", async () => {
    mountInstalled(
      updatable({
        release_notes: "- **Faster** search",
        release_url: RELEASE_URL,
      }),
    );

    expect(find("community-release-notes")).toBeNull();
    const button = find("community-installed-whats-new")!;
    expect(button.getAttribute("aria-label")).toBe(
      "settings.catalog.community.whats_new_named Radio Garden",
    );
    button.click();
    await flushPromises();

    const dialog = find("community-release-notes")!;
    expect(dialog.textContent).toContain(
      "settings.catalog.community.whats_new_title Radio Garden 1.2.0",
    );
    expect(dialog.querySelector("li strong")?.textContent).toBe("Faster");
    const link = find("community-release-notes-link")!;
    expect(link.getAttribute("href")).toBe(RELEASE_URL);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("shows the notes without images", async () => {
    mountInstalled(
      updatable({ release_notes: "![x](https://tracker.example/p.png) text" }),
    );

    find("community-installed-whats-new")!.click();
    await flushPromises();

    expect(find("community-release-notes")!.querySelector("img")).toBeNull();
    expect(find("community-release-notes-link")).toBeNull();
  });

  it("links to the release when there are no notes", () => {
    mountInstalled(updatable({ release_url: RELEASE_URL }));

    expect(find("community-installed-whats-new")).toBeNull();
    const link = find("community-installed-release-link")!;
    expect(link.getAttribute("href")).toBe(RELEASE_URL);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("links only to an https release page", () => {
    mountInstalled(updatable({ release_url: "javascript:alert(1)" }));

    expect(find("community-installed-release-link")).toBeNull();
  });

  it.each([
    ["without notes and a release page", updatable()],
    [
      "with an older server that does not send them",
      updatable({ release_notes: undefined, release_url: undefined }),
    ],
    [
      "without an update on offer",
      updatable({
        state: CommunityProviderState.INSTALLED,
        update_version: null,
        release_notes: "notes",
        release_url: RELEASE_URL,
      }),
    ],
  ])("shows nothing %s", (_case, provider) => {
    mountInstalled(provider);

    expect(find("community-installed-whats-new")).toBeNull();
    expect(find("community-installed-release-link")).toBeNull();
  });
});
