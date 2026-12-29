import ListingRows from "@/components/ListingRows.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

describe("ListingRows", () => {
  it("keeps the element of a keyed row when rows load above it", async () => {
    const rows = mount(ListingRows<string>, {
      props: { items: ["C", "D"], itemKey: (item: string) => item },
      slots: { default: `<template #default="{ item }">{{ item }}</template>` },
    });
    const row = () =>
      [...rows.element.children].find((child) => child.textContent === "C");
    const before = row();

    await rows.setProps({ items: ["A", "B", "C", "D"] });

    expect(rows.text()).toBe("ABCD");
    expect(before).toBeDefined();
    expect(row()).toBe(before);
  });
});
