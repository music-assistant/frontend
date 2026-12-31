import EditorialTimeline from "@/components/discover/EditorialTimeline.vue";
import type { ArtistEntityType } from "@/plugins/api/interfaces";
import { Cake, Users } from "@lucide/vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { artist } from "../../fixtures/artist";

// the timeline with one artist who was born, or founded, on this day
const mountTimeline = (entityType: string) =>
  mount(EditorialTimeline, {
    props: {
      title: "Timeline",
      items: [
        artist({
          metadata: {
            // the server's own value, as the enum has to match it
            artist_entity_type: entityType as ArtistEntityType,
            life_span: {
              begin: `1882-${new Date().toISOString().slice(5, 10)}`,
              end: null,
              ended: false,
            },
          },
        }),
      ],
    },
    global: {
      stubs: {
        EditorialShelf: { template: "<div><slot /></div>" },
        EditorialMediaCard: { template: "<div><slot name='subtitle' /></div>" },
      },
    },
  });

describe("EditorialTimeline", () => {
  it.each(["group", "orchestra", "choir"])(
    "marks the founding of a %s with the group icon",
    (entityType) => {
      const wrapper = mountTimeline(entityType);
      expect(wrapper.findComponent(Users).exists()).toBe(true);
      expect(wrapper.findComponent(Cake).exists()).toBe(false);
    },
  );

  it("marks a person's birthday with the cake icon", () => {
    const wrapper = mountTimeline("person");
    expect(wrapper.findComponent(Cake).exists()).toBe(true);
    expect(wrapper.findComponent(Users).exists()).toBe(false);
  });
});
