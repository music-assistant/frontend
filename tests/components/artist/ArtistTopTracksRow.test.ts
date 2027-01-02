/**
 * A top track the server knows only by an external id has no provider
 * mappings yet: it keeps its play button, since the server looks it up when it
 * is played, and is muted like a discography release until a music service is
 * known to have it.
 */
import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import ArtistTopTracksRow from "@/components/artist/ArtistTopTracksRow.vue";
import { useResolvingItems } from "@/composables/useResolvingItems";
import { useStartingItems } from "@/composables/useStartingItems";
import { api } from "@/plugins/api";
import type { Track } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { artist } from "../../fixtures/artist";
import { providerInstance } from "../../fixtures/providerInstance";
import { providerMapping } from "../../fixtures/providerMapping";
import { track } from "../../fixtures/track";

vi.mock("@/plugins/api", () => {
  const api = { providers: {} };
  return { api, default: api };
});

vi.mock("@/plugins/store", () => ({ store: {} }));

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
  handleMenuBtnClick: vi.fn(),
  handlePlayBtnClick: vi.fn(),
}));

vi.mock("@/plugins/breakpoint", () => ({ isPhoneSizedScreen: () => false }));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const topTrack = track({
  item_id: "musicbrainz_recordingid:rec-1",
  provider: "external",
  provider_mappings: [],
  name: "Hallelujah",
});
// a track whose music service is gone
const unavailableTrack = track({ item_id: "2", provider: "spotify" });

function mountRow(tracks: Track[]) {
  return mount(ArtistTopTracksRow, {
    props: { artist: artist(), tracks },
    global: {
      directives: { hold: () => undefined },
      mocks: { $t: (key: string) => key },
      stubs: {
        RouterLink: true,
        DetailSectionTitle: true,
        MediaItemThumb: {
          name: "MediaItemThumb",
          props: ["item"],
          template: "<img />",
        },
        RowPlayButton: {
          name: "RowPlayButton",
          props: ["label", "starting"],
          template: "<button />",
        },
      },
    },
  });
}

describe("ArtistTopTracksRow for a track that is not in the library", () => {
  afterEach(() => {
    delete api.providers["test_provider--1"];
  });

  it("offers its play button", () => {
    const wrapper = mountRow([topTrack, unavailableTrack]);
    const labels = wrapper
      .findAllComponents({ name: "RowPlayButton" })
      .map((button) => button.props("label"));

    expect(labels).toContain("play Hallelujah");
    expect(labels).not.toContain("play Track");
  });

  it("mutes its artwork", () => {
    const wrapper = mountRow([topTrack, unavailableTrack]);
    const [externalThumb, otherThumb] = wrapper.findAllComponents({
      name: "MediaItemThumb",
    });

    expect(externalThumb.classes()).toEqual(
      expect.arrayContaining(["opacity-55", "grayscale"]),
    );
    expect(otherThumb.classes()).not.toContain("grayscale");
  });

  it("shows its artwork in colour once a music service is known to have it", () => {
    api.providers["test_provider--1"] = providerInstance();
    const wrapper = mountRow([
      { ...topTrack, provider_mappings: [providerMapping()] },
    ]);

    expect(
      wrapper.getComponent({ name: "MediaItemThumb" }).classes(),
    ).not.toContain("grayscale");
  });
});

it("shows progress on the track that is starting and leaves the others free", async () => {
  const wrapper = mountRow([topTrack, track({ item_id: "3", name: "Grace" })]);
  const done = useStartingItems().markStarting([topTrack.uri]);
  await nextTick();

  const starting = wrapper
    .findAllComponents({ name: "RowPlayButton" })
    .filter((button) => button.props("starting"))
    .map((button) => button.props("label"));
  expect(new Set(starting)).toEqual(new Set(["play Hallelujah"]));
  expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);
  done();
});

it("shows progress on the artwork of a track that is opening, without a play button", async () => {
  const wrapper = mountRow([topTrack]);
  const opened = Promise.withResolvers<void>();
  const opening = useResolvingItems().markResolving(
    topTrack.uri,
    opened.promise,
  );
  await nextTick();
  expect(wrapper.findAllComponents(ArtworkSpinner)).toHaveLength(1);
  expect(wrapper.findComponent({ name: "RowPlayButton" }).exists()).toBe(false);

  opened.resolve();
  await opening;
  await nextTick();
  expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);
  expect(wrapper.findComponent({ name: "RowPlayButton" }).exists()).toBe(true);
});
