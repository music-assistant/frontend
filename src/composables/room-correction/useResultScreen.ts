import { computed } from "vue";
import {
  useRoute,
  useRouter,
  type LocationQuery,
  type RouteLocationNormalizedLoaded,
} from "vue-router";

export type ResultScreen = "listen" | "adjust" | "name";

/** The result screen a route shows, Listen without one. */
export function routeScreen(
  route: Pick<RouteLocationNormalizedLoaded, "query">,
): ResultScreen {
  const { screen } = route.query;
  return screen === "adjust" || screen === "name" ? screen : "listen";
}

function screenQuery(query: LocationQuery, screen: ResultScreen) {
  const rest = { ...query };
  delete rest.screen;
  return screen === "listen" ? rest : { ...rest, screen };
}

/** The screen of a result, kept in the route so the browser's back button leaves it as the back link does. */
export function useResultScreen() {
  const route = useRoute();
  const router = useRouter();
  const screen = computed(() => routeScreen(route));

  function open(next: ResultScreen) {
    void router.push({ query: screenQuery(route.query, next) });
  }

  /** Goes to the screen before, resolving once it shows. */
  async function back() {
    if (screen.value === "listen") return;
    const previous = router.options.history.state.back;
    if (
      typeof previous !== "string" ||
      router.resolve(previous).path !== route.path
    ) {
      await router.replace({ query: screenQuery(route.query, "listen") });
      return;
    }
    await new Promise<void>((resolve) => {
      const stop = router.afterEach(() => {
        stop();
        resolve();
      });
      router.back();
    });
  }

  /** Goes back to Listen through every screen opened from it, so none stays in the history. */
  async function backToListen() {
    while (screen.value !== "listen") await back();
  }

  return { screen, open, back, backToListen };
}
