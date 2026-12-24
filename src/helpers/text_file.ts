const UTF16_BOMS: [encoding: string, first: number, second: number][] = [
  ["utf-16le", 0xff, 0xfe],
  ["utf-16be", 0xfe, 0xff],
];

/** The text of a file in the encoding it was saved in: UTF-16 with a byte order mark, UTF-8, else Windows-1252. */
export function decodeTextFile(content: ArrayBuffer): string {
  const [first, second] = new Uint8Array(content);
  const utf16 = UTF16_BOMS.find((bom) => bom[1] === first && bom[2] === second);
  if (utf16) return new TextDecoder(utf16[0]).decode(content);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    // older measurement software saves the degree sign as a single byte
    return new TextDecoder("windows-1252").decode(content);
  }
}
