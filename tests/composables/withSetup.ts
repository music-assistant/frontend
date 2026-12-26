import { mount } from "@vue/test-utils";
import { defineComponent, h, type Plugin } from "vue";

/**
 * Runs a composable inside a component, which the ones that clean up on unmount need.
 */
export function withSetup<T>(composable: () => T, plugins: Plugin[] = []) {
  let result!: T;
  const wrapper = mount(
    defineComponent({
      setup() {
        result = composable();
        return () => h("div");
      },
    }),
    { global: { plugins } },
  );
  return { result, wrapper };
}
