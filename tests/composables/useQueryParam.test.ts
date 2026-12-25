import { useQueryParam } from "@/composables/useQueryParam";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { route, replace } = vi.hoisted(() => ({
  route: { query: {} as Record<string, string | string[]> },
  replace: vi.fn(),
}));
vi.mock("vue-router", () => ({
  useRoute: () => route,
  useRouter: () => ({ replace }),
}));

describe("useQueryParam", () => {
  beforeEach(() => {
    route.query = {};
    replace.mockReset();
  });

  it("reads the parameter, its first value, or the default", () => {
    expect(useQueryParam("show", "all").value).toBe("all");
    route.query = { show: ["mapped", "other"] };
    expect(useQueryParam("show", "all").value).toBe("mapped");
  });

  it("writes beside the other parameters and drops the default", () => {
    route.query = { q: "rock", show: "mapped" };

    useQueryParam("show", "all").value = "empty";
    useQueryParam("show", "all").value = "all";

    expect(replace.mock.calls).toEqual([
      [{ query: { q: "rock", show: "empty" } }],
      [{ query: { q: "rock" } }],
    ]);
  });
});
