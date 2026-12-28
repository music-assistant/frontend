import StatisticsGenreCard from "@/components/statistics/StatisticsGenreCard.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";

enableAutoUnmount(afterEach);

describe("StatisticsGenreCard", () => {
  it("keeps no old entry when a refresh moves two genres with the same name", async () => {
    const wrapper = mount(StatisticsGenreCard, {
      props: {
        genres: [
          { name: "Klassiek", value: 5 },
          { name: "Klassiek", value: 5 },
          { name: "Rock", value: 5 },
        ],
      },
    });

    await wrapper.setProps({
      genres: [
        { name: "Rock", value: 6 },
        { name: "Klassiek", value: 5 },
        { name: "Klassiek", value: 5 },
      ],
    });

    const legend = wrapper.findAll("li").map((entry) =>
      entry
        .findAll("span")
        .map((span) => span.text())
        .filter(Boolean),
    );
    expect(legend).toEqual([
      ["Rock", "38%"],
      ["Klassiek", "31%"],
      ["Klassiek", "31%"],
    ]);
    expect(wrapper.findAll('[role="img"] > span')).toHaveLength(3);
  });
});
