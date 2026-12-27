import { describe, expect, it } from "vitest";
import { decodeTextFile } from "./text_file";

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

describe("decodeTextFile", () => {
  it.each([
    ["UTF-8", bytes(0x33, 0x30, 0xc2, 0xb0)],
    [
      "UTF-8 with a byte order mark",
      bytes(0xef, 0xbb, 0xbf, 0x33, 0x30, 0xc2, 0xb0),
    ],
    ["Windows-1252", bytes(0x33, 0x30, 0xb0)],
    ["UTF-16 little endian", bytes(0xff, 0xfe, 0x33, 0, 0x30, 0, 0xb0, 0)],
    ["UTF-16 big endian", bytes(0xfe, 0xff, 0, 0x33, 0, 0x30, 0, 0xb0)],
  ])("reads %s", (_, content) => {
    expect(decodeTextFile(content)).toBe("30°");
  });

  it("reads an empty file as empty", () => {
    expect(decodeTextFile(bytes())).toBe("");
  });
});
