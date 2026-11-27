import { computed } from "vue";
import {
  useRoute,
  useRouter,
  type LocationQuery,
  type RouteLocationNormalizedLoaded,
} from "vue-router";

export type ResultScreen = "listen" | "adjust";

/** The result screen a route shows, Listen without one. */
export function routeScreen(
  route: Pick<RouteLocationNormalizedLoaded, "query">,
): ResultScreen {
  return route.query.screen === "adjust" ? "adjust" : "listen";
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

  function back() {
    if (screen.value === "listen") return;
    const previous = router.options.history.state.back;
    const resolved =
      typeof previous === "string" ? router.resolve(previous) : null;
    if (
      resolved &&
      resolved.name === route.name &&
      routeScreen(resolved) === "listen"
    ) {
      router.back();
    } else {
      void router.replace({ query: screenQuery(route.query, "listen") });
    }
  }

  return { screen, open, back };
}
