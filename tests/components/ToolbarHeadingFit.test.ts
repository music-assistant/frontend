import ToolbarHeading from "@/components/ToolbarHeading.vue";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

// the viewport width is reactive in the app, so a resize recomputes the trail
const viewport = vi.hoisted(() => ({ width: { value: 390 } }));
vi.mock("@/plugins/breakpoint", async () => {
  const { reactive } = await import("vue");
  viewport.width = reactive({ value: 390 });
  return { isPhoneSizedScreen: () => viewport.width.value < 769 };
});

// the heading's room is measured first, the full trail's width second
const sizes = vi.hoisted(() => ({ measured: [] as { value: number }[] }));
vi.mock("@vueuse/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vueuse/core")>();
  return {
    ...actual,
    useElementSize: () => {
      const width = ref(0);
      sizes.measured.push(width);
      return { width, height: ref(0), stop: () => {} };
    },
  };
});

const vuetify = createVuetify({ components, directives });

describe("ToolbarHeading fitting a three-step trail", () => {
  afterEach(() => {
    sizes.measured = [];
    viewport.width.value = 390;
  });

  it("collapses when the room shrinks and expands again when it grows", async () => {
    const wrapper = await mountHeading(threeSteps());
    const [room, full] = sizes.measured;

    full.value = 250;
    room.value = 200;
    await nextTick();
    expect(crumbText(wrapper)).toEqual(["one", "…", "three"]);

    room.value = 300;
    await nextTick();
    expect(crumbText(wrapper)).toEqual(["one", "two", "three"]);
  });

  it("follows the full trail's current width while it is collapsed", async () => {
    const wrapper = await mountHeading(threeSteps());
    const [room, full] = sizes.measured;

    room.value = 200;
    full.value = 250;
    await nextTick();
    expect(crumbText(wrapper)).toEqual(["one", "…", "three"]);

    // a smaller font makes the same trail narrower
    full.value = 190;
    await nextTick();
    expect(crumbText(wrapper)).toEqual(["one", "two", "three"]);
  });

  it("keeps a trail the user scrolled back where it is when the screen resizes", async () => {
    const wrapper = await mountHeading(threeSteps().slice(1));
    const trail = wrapper.get(".toolbar-heading-trail").element as HTMLElement;
    Object.defineProperty(trail, "scrollWidth", { value: 300 });
    Object.defineProperty(trail, "clientWidth", { value: 100 });
    trail.scrollLeft = 0;
    trail.dispatchEvent(new Event("scroll"));

    viewport.width.value = 380;
    await flushPromises();

    expect(trail.scrollLeft).toBe(0);
  });
});

function threeSteps() {
  return ["one", "two", "three"].map((title, index) => ({
    title,
    disabled: index === 2,
    to: { name: "root" },
  }));
}

// the first trail is the one shown; the second is the hidden measuring copy
function crumbText(wrapper: ReturnType<typeof mount>) {
  return wrapper
    .findAll(".toolbar-heading-trail")[0]
    .findAll(".v-breadcrumbs-item, .toolbar-heading-more")
    .map((crumb) => crumb.text());
}

async function mountHeading(
  items: InstanceType<typeof ToolbarHeading>["$props"]["items"],
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", name: "root", component: { template: "<div />" } }],
  });
  await router.push("/");
  await router.isReady();
  return mount(ToolbarHeading, {
    props: { title: "Browse", to: { name: "root" }, items },
    global: { plugins: [router, vuetify] },
  });
}
