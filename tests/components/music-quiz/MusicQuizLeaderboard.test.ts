import MusicQuizLeaderboard, {
  type MusicQuizLeaderboardRow,
} from "@/components/music-quiz/MusicQuizLeaderboard.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
  $t: (key: string) => key,
}));

const rows: MusicQuizLeaderboardRow[] = [
  {
    name: "Leader",
    score: 20,
    ready: false,
    answered: true,
    active_from_round: 0,
    rank: 1,
    roundScoreLabel: "+10",
  },
  {
    name: "Current Player",
    score: 10,
    ready: false,
    answered: true,
    active_from_round: 0,
    rank: 2,
    roundScoreLabel: "",
  },
];

describe("MusicQuizLeaderboard", () => {
  it("renders compact rows in a bounded ranking card", () => {
    const wrapper = mount(MusicQuizLeaderboard, {
      props: {
        rows,
        currentPlayerName: "Current Player",
        compact: true,
      },
    });

    expect(wrapper.get('[data-slot="card"]').classes()).toEqual(
      expect.arrayContaining(["gap-4", "py-4"]),
    );
    expect(wrapper.get('[data-slot="card-header"]').classes()).toContain(
      "px-4",
    );
    expect(wrapper.get('[data-slot="card-title"]').classes()).toContain(
      "text-sm",
    );
    expect(wrapper.get('[data-slot="card-content"]').classes()).toEqual(
      expect.arrayContaining(["max-h-56", "overflow-y-auto", "px-4"]),
    );

    const renderedRows = wrapper.findAll("li");
    expect(renderedRows).toHaveLength(2);
    expect(renderedRows[0].text()).toContain("Leader");
    expect(renderedRows[0].text()).toContain("20");
    expect(renderedRows[0].text()).toContain("+10");
    expect(renderedRows[1].text()).toContain("Current Player");
    expect(renderedRows[1].text()).toContain("10");
    expect(renderedRows[1].attributes("aria-current")).toBe("true");
    expect(renderedRows[1].classes()).toContain("bg-primary/10");
    expect(
      renderedRows[1].findComponent({ name: "MusicQuizAvatar" }).classes(),
    ).toContain("size-6");
  });

  it("fills a constrained region and scrolls long rankings internally", () => {
    const manyRows = Array.from({ length: 30 }, (_, index) => ({
      ...rows[0],
      name: `Player ${index + 1} with a safely truncated long name`,
      rank: index + 1,
      score: Number.MAX_SAFE_INTEGER,
    }));
    const wrapper = mount(MusicQuizLeaderboard, {
      props: {
        rows: manyRows,
        scrollable: true,
      },
    });
    const card = wrapper.get('[data-slot="card"]');
    const content = wrapper.get('[data-slot="card-content"]');

    expect(card.attributes("role")).toBe("region");
    expect(card.attributes("aria-label")).toBe(
      "providers.music_quiz.leaderboard",
    );
    expect(card.classes()).toEqual(
      expect.arrayContaining(["min-h-0", "overflow-hidden"]),
    );
    expect(content.classes()).toEqual(
      expect.arrayContaining([
        "min-h-0",
        "flex-1",
        "overflow-y-auto",
        "overscroll-contain",
      ]),
    );
    expect(wrapper.findAll("li")).toHaveLength(30);
    // the name is the column that gives way; the score and its round delta are
    // short and must never clip
    expect(wrapper.get("li span.min-w-0.flex-1").classes()).toContain(
      "truncate",
    );
    const score = wrapper.get("li > span:last-child");
    expect(score.get("strong").classes()).not.toContain("truncate");
    expect(score.get("span").classes()).not.toContain("truncate");
  });

  it("counts the ranked players next to the title", () => {
    const wrapper = mount(MusicQuizLeaderboard, { props: { rows } });

    expect(wrapper.get('[data-slot="card-title"]').text()).toContain("(2)");
  });

  it("leaves out ranks and scores when asked to", () => {
    const wrapper = mount(MusicQuizLeaderboard, {
      props: { rows, hideScores: true },
    });

    const renderedRows = wrapper.findAll("li");
    expect(renderedRows).toHaveLength(2);
    expect(renderedRows[0].get("span.min-w-0.flex-1").text()).toBe("Leader");
    expect(renderedRows[0].text()).not.toContain("20");
    expect(renderedRows[0].text()).not.toContain("+10");
    expect(renderedRows[0].find("strong").exists()).toBe(false);
    expect(renderedRows[0].find("span.tabular-nums").exists()).toBe(false);
  });

  it("marks who is ready only when asked to", () => {
    const readyRows = [{ ...rows[0], ready: true }, rows[1]];
    const wrapper = mount(MusicQuizLeaderboard, {
      props: { rows: readyRows, showReady: true, roundIndex: 0 },
    });

    expect(
      wrapper
        .findAll('[data-testid="leaderboard-ready"]')
        .map((tick) => tick.text()),
    ).toEqual([
      "providers.music_quiz.player_ready",
      "providers.music_quiz.player_not_ready",
    ]);

    const withoutReady = mount(MusicQuizLeaderboard, {
      props: { rows: readyRows },
    });
    expect(
      withoutReady.find('[data-testid="leaderboard-ready"]').exists(),
    ).toBe(false);
  });

  it("leaves the ready mark off a player who joins after this round", () => {
    const lateJoiner = { ...rows[1], active_from_round: 1 };
    const wrapper = mount(MusicQuizLeaderboard, {
      props: { rows: [rows[0], lateJoiner], showReady: true, roundIndex: 0 },
    });

    expect(wrapper.findAll('[data-testid="leaderboard-ready"]')).toHaveLength(
      1,
    );
  });

  it("drops the list entirely when nobody has joined", () => {
    const wrapper = mount(MusicQuizLeaderboard, { props: { rows: [] } });

    // an empty list still cost the card a content row plus the flex gap above it
    expect(wrapper.find('[data-slot="card-content"]').exists()).toBe(false);
    expect(wrapper.get('[data-slot="card-title"]').text()).toContain("(0)");
  });
});
