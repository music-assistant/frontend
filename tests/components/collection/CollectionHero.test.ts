import AudiobookCredits from "@/components/audiobook/AudiobookCredits.vue";
import CollectionHero from "@/components/collection/CollectionHero.vue";
import DetailHeroFacts from "@/components/details/DetailHeroFacts.vue";
import { api } from "@/plugins/api";
import { CollectionType } from "@/plugins/api/interfaces";
import { mount, RouterLinkStub } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audiobook } from "../../fixtures/audiobook";
import { collection } from "../../fixtures/collection";
import { providerInstance } from "../../fixtures/providerInstance";

vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  RouterLink: (await import("@vue/test-utils")).RouterLinkStub,
}));
vi.mock("@/plugins/api", () => {
  const api = { providers: {} };
  return { api, default: api };
});
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, count?: number) =>
    count === undefined ? key : `${count} ${key}`,
}));
vi.mock("@/components/details/DetailHero.vue", async () => ({
  default: (await import("../details/detailHeroStub")).detailHeroStub,
}));

function mountHero(
  item: InstanceType<typeof CollectionHero>["$props"]["item"],
) {
  return mount(CollectionHero, {
    props: { item },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        AudiobookCredits: true,
        DetailHeroPlayButton: true,
        DetailHeroPlayedState: true,
        DetailHeroTitle: true,
        MediaCollectionThumb: true,
      },
    },
  });
}

const totals = (total_items: number) => ({
  total_items,
  duration: null,
  fully_played: null,
  in_progress: null,
});

describe("CollectionHero", () => {
  beforeEach(() => {
    api.providers["spotify--1"] = providerInstance({ domain: "spotify" });
  });

  afterEach(() => {
    delete api.providers["spotify--1"];
  });

  it.each([
    {
      kind: "playlist folder",
      mediaType: "playlist",
      collection_type: CollectionType.FOLDER,
      route: "playlistfolder",
      facts: ["folder", "3 n_playlists"],
    },
    {
      kind: "nested audiobook series",
      mediaType: "audiobook",
      collection_type: CollectionType.SERIES,
      route: "collection",
      facts: ["series", "3 n_audiobooks"],
    },
  ])("links the parents of a $kind", (data) => {
    const wrapper = mountHero(
      collection({
        item_id: `${data.mediaType}___spotify--1___Rock%2FPop/90s/Best`,
        collection_type: data.collection_type,
        metadata: totals(3),
      }),
    );

    expect(
      wrapper
        .findAllComponents(RouterLinkStub)
        .map((link) => [link.text(), link.props("to")]),
    ).toEqual([
      [
        "Rock/Pop",
        {
          name: data.route,
          params: {
            itemId: `${data.mediaType}___spotify--1___Rock%2FPop`,
            provider: "library",
          },
        },
      ],
      [
        "90s",
        {
          name: data.route,
          params: {
            itemId: `${data.mediaType}___spotify--1___Rock%2FPop/90s`,
            provider: "library",
          },
        },
      ],
    ]);
    expect(wrapper.getComponent(DetailHeroFacts).props("facts")).toEqual(
      data.facts,
    );
    expect(wrapper.findComponent(AudiobookCredits).exists()).toBe(
      data.mediaType === "audiobook",
    );
  });

  it("credits the authors of a series, those of its subseries included", () => {
    const wrapper = mountHero(
      collection({
        items: [
          collection({ items: [audiobook({ authors: ["First"] })] }),
          audiobook({ authors: ["Second"] }),
        ],
        metadata: totals(2),
      }),
    );

    expect(wrapper.find("nav").exists()).toBe(false);
    expect(wrapper.getComponent(DetailHeroFacts).props("facts")).toEqual([
      "series",
      "2 n_audiobooks",
    ]);
    expect(wrapper.getComponent(AudiobookCredits).props("authors")).toEqual([
      "First",
      "Second",
    ]);
  });
});
