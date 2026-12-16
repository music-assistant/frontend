import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { useDraftSelection } from "@/composables/creative-tonie/useDraftSelection";

const PLAIN = { shiftKey: false, ctrlKey: false, metaKey: false };
const CTRL = { ...PLAIN, ctrlKey: true };
const SHIFT = { ...PLAIN, shiftKey: true };

function setup(keys = ["a", "b", "c", "d", "e"]) {
  const entries = ref(keys.map((key) => ({ key })));
  return { entries, selection: useDraftSelection(entries) };
}

function selectedKeys(selection: ReturnType<typeof useDraftSelection>) {
  return [...selection.selected.value].sort();
}

describe("useDraftSelection", () => {
  it("selects one entry with a plain click", () => {
    const { selection } = setup();
    selection.click("b", PLAIN);
    selection.click("d", PLAIN);
    expect(selectedKeys(selection)).toEqual(["d"]);
  });

  it("adds and removes single entries with ctrl", () => {
    const { selection } = setup();
    selection.click("a", PLAIN);
    selection.click("c", CTRL);
    selection.click("a", CTRL);
    expect(selectedKeys(selection)).toEqual(["c"]);
  });

  it("selects the range from the last click with shift, in both directions", () => {
    const { selection } = setup();
    selection.click("b", PLAIN);
    selection.click("d", SHIFT);
    expect(selectedKeys(selection)).toEqual(["b", "c", "d"]);
    selection.click("a", SHIFT);
    expect(selectedKeys(selection)).toEqual(["a", "b"]);
  });

  it("keeps the selection when shift and ctrl add a range", () => {
    const { selection } = setup();
    selection.click("a", PLAIN);
    selection.click("c", CTRL);
    selection.click("e", { ...SHIFT, ctrlKey: true });
    expect(selectedKeys(selection)).toEqual(["a", "c", "d", "e"]);
  });

  it("toggles with the checkbox, and adds a range with shift", () => {
    const { selection } = setup();
    selection.toggle("b");
    selection.toggle("d", true);
    expect(selectedKeys(selection)).toEqual(["b", "c", "d"]);
    selection.toggle("c");
    expect(selectedKeys(selection)).toEqual(["b", "d"]);
  });

  it("selects all and clears", () => {
    const { selection } = setup(["a", "b"]);
    selection.selectAll();
    expect(selection.allSelected.value).toBe(true);
    selection.clear();
    expect(selection.count.value).toBe(0);
  });

  it("forgets entries that are gone", async () => {
    const { entries, selection } = setup();
    selection.click("b", PLAIN);
    selection.click("c", CTRL);
    entries.value = entries.value.filter((entry) => entry.key !== "c");
    await nextTick();
    expect(selectedKeys(selection)).toEqual(["b"]);
  });
});
