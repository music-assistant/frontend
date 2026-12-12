import AudiobookSeries from "@/components/audiobook/AudiobookSeries.vue";
import type { MusicAssistantApi } from "@/plugins/api";
import { MediaType } from "@/plugins/api/interfaces";
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { audiobook } from "../../fixtures/audiobook";

const getAudiobookCollection = vi.hoisted(() =>
  vi.fn<MusicAssistantApi["getAudiobookCollection"]>(),
);
vi.mock("@/plugins/api", () => ({ api: { getAudiobookCollection } }));

describe("AudiobookSeries", () => {
  it("links to the existing collection and each other book", async () => {
    const title = "Saga & Tales";
    const id = `audiobook___${title}`;
    const current = audiobook({
      name: "Second",
      metadata: { collections: [{ title, sequence: "2" }] },
    });
    const first = audiobook({ item_id: "2", name: "First" });
    getAudiobookCollection.mockResolvedValue({
      ...current,
      item_id: id,
      uri: `library://collection/${id}`,
      media_type: MediaType.COLLECTION,
      name: title,
      metadata: {
        total_items: 2,
        duration: null,
        fully_played: null,
        in_progress: null,
      },
      items: [first, current],
    });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", component: {} },
        {
          name: "collection",
          path: "/audiobooks/:provider/collection/:itemId",
          component: {},
        },
        {
          name: "audiobook",
          path: "/audiobooks/:provider/:itemId",
          component: {},
        },
      ],
    });
    await router.push("/");
    const wrapper = mount(AudiobookSeries, {
      props: { book: current },
      global: { plugins: [router], mocks: { $t: (key: string) => key } },
    });
    await flushPromises();

    expect(getAudiobookCollection).toHaveBeenCalledWith(
      id,
      undefined,
      6,
      undefined,
      undefined,
      { suppressGlobalError: true },
    );
    const links = wrapper.findAll("a");
    expect(links.map((link) => link.text())).toEqual([title, first.name]);
    expect(router.resolve(links[0]!.attributes("href")!).params.itemId).toBe(
      id,
    );
    expect(links[1]!.attributes("href")).toBe("/audiobooks/library/2");

    getAudiobookCollection.mockRejectedValueOnce(
      new Error("Missing collection"),
    );
    await wrapper.setProps({
      book: audiobook({ item_id: "3", metadata: current.metadata }),
    });
    await flushPromises();
    expect(wrapper.find("a").exists()).toBe(false);

    await wrapper.setProps({ book: audiobook({ item_id: "4" }) });
    expect(wrapper.find("a").exists()).toBe(false);
    wrapper.unmount();
  });
});
