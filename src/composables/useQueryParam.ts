import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

/** A string kept in a URL query parameter, so a view can be reloaded or linked. */
export const useQueryParam = function (key: string, defaultValue = "") {
  const route = useRoute();
  const router = useRouter();
  return computed<string>({
    get: () => {
      const value = route.query[key];
      return (Array.isArray(value) ? value[0] : value) ?? defaultValue;
    },
    set: (value) => {
      const query = { ...route.query };
      if (value === defaultValue) delete query[key];
      else query[key] = value;
      void router.replace({ query });
    },
  });
};
