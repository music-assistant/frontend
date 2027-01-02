/**
 * The card's own looks: the muted treatment a release that is not in the
 * library gets (instead of the harsh unavailable one) until a music service is
 * known to have it, the placeholder it
 * falls back to when its cover art can not be loaded, the played state of
 * an episode, and the player a live source belongs to.
 */
import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import EditorialMediaCard from "@/components/discover/EditorialMediaCard.vue";
import ArtistIcon from "@/components/icons/ArtistIcon.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import { useResolvingItems } from "@/composables/useResolvingItems";
import { useStartingItems } from "@/composables/useStartingItems";
import {
  CollectionType,
  ImageType,
  type Album,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { Disc3, Podcast } from "@lucide/vue";
import { api } from "@/plugins/api";
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { album } from "../../fixtures/album";
import { artist } from "../../fixtures/artist";
import { audioSource } from "../../fixtures/audioSource";
import { collection } from "../../fixtures/collection";
import { player } from "../../fixtures/player";
import { podcast } from "../../fixtures/podcast";
import { podcastEpisode } from "../../fixtures/podcastEpisode";
import { providerInstance } from "../../fixtures/providerInstance";
import { providerMapping } from "../../fixtures/providerMapping";
import { track } from "../../fixtures/track";

vi.mock("@/plugins/api", () => {
  const api = { providers: {}, providerManifests: {} };
  return { api, default: api };
});

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
  handleMenuBtnClick: vi.fn(),
  handlePlayBtnClick: vi.fn(),
}));

vi.mock("@/composables/useProviderIcon", async () => {
  const { ref } = await import("vue");
  return { useProviderIcon: () => ({ iconDataUri: ref(null) }) };
});

// the subtitle is translated in the component, so the key is what it reports;
// the rest of vue-i18n stays real, since the app instance is built on it
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

// a cover the proxy hands out; a data uri keeps it out of the image proxy
const COVER = "data:image/png;base64,iVBORw0KGgo=";
const OTHER_COVER = "data:image/png;base64,iVBORw0KGgoAAAA=";

const withCover = (overrides: Partial<Album> = {}, cover = COVER) =>
  album({
    name: "Grace",
    metadata: {
      images: [
        {
          type: ImageType.THUMB,
          path: cover,
          provider: "builtin",
          remotely_accessible: true,
        },
      ],
    },
    ...overrides,
  });

const release = (overrides: Partial<Album> = {}, cover = COVER) =>
  withCover(
    {
      item_id: "musicbrainz_releasegroupid:rg-1",
      provider: "external",
      provider_mappings: [],
      is_playable: false,
      ...overrides,
    },
    cover,
  );

function mountCard(
  item: MediaItemType,
  isAvailable = true,
  parentItem?: MediaItemType,
) {
  return mount(EditorialMediaCard, {
    props: { item, isAvailable, parentItem },
    global: {
      directives: { hold: () => undefined },
      mocks: { $t: (key: string) => key },
      stubs: {
        ProviderIcon: true,
        NowPlayingBadge: true,
        MediaCollectionThumb: true,
      },
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("EditorialMediaCard", () => {
  it("mutes a release that is not in the library instead of greying it out", () => {
    const wrapper = mountCard(release(), false);

    expect(wrapper.classes()).toContain("ed-card--not-in-library");
    expect(wrapper.classes()).not.toContain("ed-card--unavailable");
  });

  it("says a release is not in the library where the subtitle would go", () => {
    const wrapper = mountCard(release());

    expect(wrapper.get(".ed-card__sub").text()).toBe("not_in_library");
  });

  describe("once a music service is known to have it", () => {
    beforeEach(() => {
      api.providers["test_provider--1"] = providerInstance();
    });

    afterEach(() => {
      delete api.providers["test_provider--1"];
    });

    it("shows the release in colour, still as not in the library", () => {
      const wrapper = mountCard(
        release({ provider_mappings: [providerMapping()] }),
      );

      expect(wrapper.classes()).not.toContain("ed-card--not-in-library");
      expect(wrapper.classes()).not.toContain("ed-card--unavailable");
      expect(wrapper.get(".ed-card__sub").text()).toBe("not_in_library");
    });
  });

  it("keeps the unavailable treatment for anything else", () => {
    const wrapper = mountCard(withCover({ item_id: "1" }), false);

    expect(wrapper.classes()).toContain("ed-card--unavailable");
    expect(wrapper.classes()).not.toContain("ed-card--not-in-library");
  });

  it("falls back to the album icon when the cover fails to load", async () => {
    const wrapper = mountCard(release());
    expect(wrapper.get("img").attributes("src")).toBe(COVER);

    await wrapper.get("img").trigger("error");

    expect(wrapper.find("img").exists()).toBe(false);
    expect(
      wrapper.get(".ed-card__placeholder").findComponent(Disc3).exists(),
    ).toBe(true);
  });

  it("shows the artist icon for an artist without a picture", () => {
    const wrapper = mountCard(artist());

    expect(
      wrapper.get(".ed-card__placeholder").findComponent(ArtistIcon).exists(),
    ).toBe(true);
  });

  it("shows the podcast icon for an episode without a cover", () => {
    const wrapper = mountCard(podcastEpisode());

    expect(
      wrapper.get(".ed-card__placeholder").findComponent(Podcast).exists(),
    ).toBe(true);
  });

  it("offers no play button for a release that is not in the library", () => {
    const wrapper = mountCard(release(), false);

    expect(wrapper.find(".ed-card__play").exists()).toBe(false);
  });

  // the server says an external track can be played: it is looked up then
  it("offers the play button for a track that is not in the library", () => {
    const topTrack = track({
      item_id: "musicbrainz_recordingid:rec-1",
      provider: "external",
      provider_mappings: [],
    });
    const wrapper = mountCard(topTrack, false);

    expect(wrapper.classes()).toContain("ed-card--not-in-library");
    expect(wrapper.find(".ed-card__play").exists()).toBe(true);
  });

  it.each([
    { where: "play button", touch: false, slot: ".ed-card__play--starting" },
    { where: "cover of a touch screen", touch: true, slot: ".ed-card__art" },
  ])(
    "shows the progress of an item that is starting on the $where",
    async ({ touch, slot }) => {
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: touch && query === "(hover: none)",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      const wrapper = mountCard(withCover());
      await nextTick();
      const done = useStartingItems().markStarting([withCover().uri]);
      await nextTick();
      expect(wrapper.attributes("aria-busy")).toBe("true");
      expect(wrapper.find(`${slot} .animate-spin`).exists()).toBe(true);
      expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(touch);

      done();
      await nextTick();
      expect(wrapper.find(".animate-spin").exists()).toBe(false);
    },
  );

  it("shows the progress of an item that is opening on its cover", async () => {
    const wrapper = mountCard(withCover());
    const opened = Promise.withResolvers<void>();
    const opening = useResolvingItems().markResolving(
      withCover().uri,
      opened.promise,
    );
    await nextTick();
    expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(true);
    expect(wrapper.find(".ed-card__play").exists()).toBe(false);

    opened.resolve();
    await opening;
    await nextTick();
    expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);
  });

  // a metadata refresh replaces the item under the same uri
  it("retries a cover the same item got since", async () => {
    const wrapper = mountCard(release());
    await wrapper.get("img").trigger("error");

    await wrapper.setProps({ item: release({}, OTHER_COVER) });

    expect(wrapper.get("img").attributes("src")).toBe(OTHER_COVER);
  });

  it("gives the next item its cover back", async () => {
    const wrapper = mountCard(release());
    await wrapper.get("img").trigger("error");

    await wrapper.setProps({
      item: release({ item_id: "rg-2", name: "Sketches" }),
    });

    expect(wrapper.get("img").attributes("src")).toBe(COVER);
    expect(wrapper.find(".ed-card__placeholder").exists()).toBe(false);
  });

  it("marks a fully played episode on its cover", () => {
    const wrapper = mountCard(podcastEpisode({ fully_played: true }));

    expect(wrapper.get(".ed-card__played").attributes("aria-label")).toBe(
      "item_fully_played",
    );
  });

  it("marks an episode in progress on its cover", () => {
    const wrapper = mountCard(podcastEpisode({ resume_position_ms: 60000 }));

    expect(wrapper.get(".ed-card__played").attributes("aria-label")).toBe(
      "item_in_progress",
    );
  });

  it("leaves the cover of an unplayed episode unmarked", () => {
    const wrapper = mountCard(podcastEpisode());

    expect(wrapper.find(".ed-card__played").exists()).toBe(false);
  });

  it("makes way for the now playing bars while the episode plays", async () => {
    const wrapper = mountCard(podcastEpisode({ resume_position_ms: 60000 }));

    await wrapper.setProps({ isPlaying: true });

    expect(wrapper.find(".ed-card__played").exists()).toBe(false);
  });

  it("names the podcast an episode belongs to", () => {
    const wrapper = mountCard(
      podcastEpisode({ podcast: podcast({ name: "Daily News" }) }),
    );

    expect(wrapper.get(".ed-card__sub").text()).toBe("Daily News");
  });

  it("leaves the podcast name off its episodes on the podcast's own page", () => {
    const show = podcast({ name: "Daily News" });
    const wrapper = mountCard(podcastEpisode({ podcast: show }), true, show);

    expect(wrapper.get(".ed-card__sub").text()).toBe("podcast_episode");
  });

  describe("for a collection", () => {
    beforeEach(() => {
      api.providers["spotify--1"] = providerInstance({ domain: "spotify" });
    });

    afterEach(() => {
      delete api.providers["spotify--1"];
    });

    it.each([
      [
        "a folder with its music service",
        collection({
          item_id: "playlist___spotify--1___Rock",
          collection_type: CollectionType.FOLDER,
        }),
        "folder",
        ["spotify"],
      ],
      ["a series", collection(), "series", []],
    ])("shows %s", (_, item, subtitle, domains) => {
      const wrapper = mountCard(item);

      expect(wrapper.get(".ed-card__sub").text()).toBe(subtitle);
      expect(
        wrapper
          .findAllComponents(ProviderIcon)
          .map((icon) => icon.props("domain")),
      ).toEqual(domains);
    });
  });

  describe("for a live source", () => {
    beforeEach(() => {
      api.players = { linein_wohnen: player({ name: "linein_wohnen" }) };
    });

    afterEach(() => {
      api.players = {};
    });

    it("names the player it belongs to", () => {
      const wrapper = mountCard(
        audioSource({ name: "Line-in", owner_player_id: "linein_wohnen" }),
      );

      expect(wrapper.get(".ed-card__sub").text()).toBe("linein_wohnen");
    });
  });
});
