import AudiobookSeries from "@/components/audiobook/AudiobookSeries.vue";
import type { MusicAssistantApi } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { MediaType } from "@/plugins/api/interfaces";
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { toast } from "vue-sonner";
import { audiobook } from "../../fixtures/audiobook";

const getAudiobookCollection = vi.hoisted(() =>
  vi.fn<MusicAssistantApi["getAudiobookCollection"]>(),
);
vi.mock("@/plugins/api", () => ({ api: { getAudiobookCollection } }));
vi.mock("vue-sonner", () => ({ toast: { error: vi.fn() } }));

describe("AudiobookSeries", () => {
  it("requests each series once and only labels known volume numbers", async () => {
    const book = audiobook({
      metadata: {
        collections: [
          { title: "Universe", sequence: "" },
          { title: "Saga", sequence: " " },
          { title: "Universe", sequence: null },
          { title: "Saga", sequence: 0 },
          { title: "Saga", sequence: null },
        ],
      },
    });
    getAudiobookCollection.mockClear();
    for (const name of ["Universe", "Saga"]) {
      getAudiobookCollection.mockResolvedValueOnce({
        ...book,
        item_id: `audiobook___${name}`,
        name,
        media_type: MediaType.COLLECTION,
        metadata: {
          total_items: 1,
          duration: null,
          fully_played: null,
          in_progress: null,
        },
        items: [book],
      });
    }
    const wrapper = mount(AudiobookSeries, {
      props: { book },
      global: {
        stubs: { RouterLink: { template: "<a><slot /></a>" } },
        mocks: {
          $t: (key: string, args?: number[]) =>
            args ? `Book ${args[0]}` : key,
        },
      },
    });
    await flushPromises();
    expect(getAudiobookCollection).toHaveBeenCalledTimes(2);
    expect(wrapper.findAll("a").map((link) => link.text())).toEqual([
      "Universe",
      "Saga",
    ]);
    expect(wrapper.findAll("span").map((label) => label.text())).toEqual([
      "· Book 0",
    ]);
    wrapper.unmount();
  });

  it("links to the existing collection and each other book", async () => {
    const title = "Saga & Tales";
    const id = `audiobook___${title}`;
    const current = audiobook({
      name: "Second",
      metadata: { collections: [{ title, sequence: "2" }] },
    });
    const first = audiobook({ item_id: "2", name: "First" });
    const collection: Awaited<ReturnType<typeof getAudiobookCollection>> = {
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
    };
    const pending = Promise.withResolvers<typeof collection>();
    getAudiobookCollection.mockReturnValueOnce(pending.promise);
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
    expect(wrapper.get("section").attributes("aria-busy")).toBe("true");
    pending.resolve(collection);
    await flushPromises();

    expect(getAudiobookCollection).toHaveBeenCalledWith(
      id,
      undefined,
      0,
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

    getAudiobookCollection.mockClear();
    await wrapper.setProps({
      book: {
        ...current,
        resume_position_ms: 30000,
        metadata: { collections: [{ title, sequence: "2" }] },
      },
    });
    expect(getAudiobookCollection).not.toHaveBeenCalled();

    const refresh = Promise.withResolvers<typeof collection>();
    getAudiobookCollection.mockReturnValueOnce(refresh.promise);
    const updated = {
      ...current,
      metadata: { collections: [{ title, sequence: "3" }] },
    };
    await wrapper.setProps({ book: updated });
    expect(getAudiobookCollection).toHaveBeenCalledTimes(1);
    expect(wrapper.findAll("a").map((link) => link.text())).toEqual([
      title,
      first.name,
    ]);
    refresh.reject(new Error("Connection lost"));
    await flushPromises();
    expect(toast.error).toHaveBeenCalledWith("Error: Connection lost");
    expect(wrapper.findAll("a")).toHaveLength(2);
    await wrapper.setProps({ book: { ...updated, resume_position_ms: 60000 } });
    await flushPromises();
    expect(getAudiobookCollection).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledTimes(1);

    getAudiobookCollection.mockRejectedValueOnce(
      new ApiCommandError("Missing collection", 2),
    );
    await wrapper.setProps({
      book: audiobook({ item_id: "3", metadata: current.metadata }),
    });
    await flushPromises();
    expect(wrapper.find("a").exists()).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);

    await wrapper.setProps({ book: audiobook({ item_id: "4" }) });
    expect(wrapper.find("a").exists()).toBe(false);
    wrapper.unmount();
  });
});
