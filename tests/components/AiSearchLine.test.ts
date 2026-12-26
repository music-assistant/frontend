import AiSearchLine from "@/components/AiSearchLine.vue";
import type { AiSearchLine as Line } from "@/composables/useAiSearch";
import { MediaType, type AISearchSuggestion } from "@/plugins/api/interfaces";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values?: unknown[]) =>
    values ? `${key}(${values.join(", ")})` : key,
}));

enableAutoUnmount(afterEach);

const song: AISearchSuggestion = {
  media_type: MediaType.TRACK,
  name: "My Heart Will Go On",
  artist: "Céline Dion",
  search_query: "Céline Dion - My Heart Will Go On",
};
const station: AISearchSuggestion = {
  media_type: MediaType.RADIO,
  name: "Film Music Radio",
  artist: null,
  search_query: "Film Music Radio",
};

const searched = (current: AISearchSuggestion): Line => ({
  kind: "searched",
  typedText: " the theme song of titanic ",
  suggestions: [song, station],
  current,
});

function mountLine(line: Line) {
  const wrapper = mount(AiSearchLine, { props: { line } });
  return {
    wrapper,
    status: () => wrapper.get('[role="status"]').text(),
    buttons: () => wrapper.findAll("button").map((button) => button.text()),
  };
}

describe("AiSearchLine", () => {
  it("names what was searched and offers only the other suggestions", async () => {
    const { wrapper, status, buttons } = mountLine(searched(song));

    expect(status()).toBe(
      "ai_search_searched_for(My Heart Will Go On, Céline Dion)",
    );
    expect(buttons()).toEqual([
      "Film Music Radio",
      "ai_search_instead(the theme song of titanic)",
    ]);

    await wrapper.setProps({ line: searched(station) });

    expect(status()).toBe("ai_search_searched_for(Film Music Radio)");
    expect(buttons()).toEqual([
      "My Heart Will Go On, Céline Dion",
      "ai_search_instead(the theme song of titanic)",
    ]);
  });

  it.each<[string, Line, string]>([
    ["no suggestion", { kind: "no_suggestion" }, "ai_search_no_suggestion"],
    [
      "a failure with the server's reason",
      { kind: "failed", reason: "The AI engine is busy." },
      "The AI engine is busy.",
    ],
    ["a failure without a reason", { kind: "failed" }, "ai_search_failed"],
  ])("shows %s as text only", (_, line, expected) => {
    const { status, buttons } = mountLine(line);

    expect(status()).toBe(expected);
    expect(buttons()).toEqual([]);
  });

  it("emits the pressed suggestion with the click event", async () => {
    const { wrapper } = mountLine(searched(song));

    await wrapper.findAll("button")[0].trigger("click");

    expect(wrapper.emitted("searchSuggestion")).toEqual([
      [station, expect.any(MouseEvent)],
    ]);
    expect(wrapper.emitted("searchTypedText")).toBeUndefined();
  });

  it("emits the wish to search for the typed text with the click event", async () => {
    const { wrapper } = mountLine(searched(song));

    await wrapper.findAll("button")[1].trigger("click");

    expect(wrapper.emitted("searchTypedText")).toEqual([
      [expect.any(MouseEvent)],
    ]);
    expect(wrapper.emitted("searchSuggestion")).toBeUndefined();
  });
});
