import { describe, expect, it } from "vitest";
import { MAX_SCAN_BYTES, readScan } from "./scan";

/** One part of a JPEG, with its length. */
function part(marker: number, content: string): Buffer {
  const bytes = Buffer.from(content, "latin1");
  const size = bytes.length + 2;
  return Buffer.concat([Buffer.from([0xff, marker, size >> 8, size]), bytes]);
}

const start = Buffer.from([0xff, 0xd8]);
const end = Buffer.from([0xff, 0xd9]);
const jfif = part(0xe0, "JFIF\0\x01\x02\0\0\x01\0\x01\0\0");
const colours = part(0xe2, "ICC_PROFILE\0...");
const adobe = part(0xee, "Adobe\0d\0\0\0\0\x01");
const table = part(0xdb, "how to show it");
// The picture's own bytes can hold FF, if a zero or a restart follows.
const lines = Buffer.concat([
  part(0xda, "..."),
  Buffer.from([1, 0xff, 0, 2, 0xff, 0xd3, 3]),
]);

const jpeg = (...parts: Buffer[]) => Buffer.concat([start, ...parts, end]);

function read(file: Uint8Array) {
  const scan = readScan(file);
  return { ...scan, file: Buffer.from(scan.file) };
}

describe("reading a scan (BOOK-6)", () => {
  it("keeps the picture, and drops what the phone wrote about it", () => {
    const photo = jpeg(
      jfif,
      part(0xe1, "Exif\0\0 where it was taken"),
      colours,
      part(0xe2, "MPF\0 a second picture"),
      part(0xed, "Photoshop 3.0 who took it"),
      part(0xfe, "a note"),
      adobe,
      table,
      lines,
      table,
      lines,
    );
    expect(read(photo)).toEqual({
      type: "image/jpeg",
      file: jpeg(jfif, colours, adobe, table, lines, table, lines),
    });
  });

  it("drops what is hidden in or before a part that stays", () => {
    const small = "JFIF\0\x01\x02\0\0\x01\0\x01\x01\x01 a small copy";
    const photo = jpeg(
      part(0xe0, small),
      part(0xe0, "JFIF\0"),
      part(0xee, "Adobe\0d\0\0\0\0\x01 a note"),
      Buffer.from([0xff, 0xff]),
      part(0xe1, "Exif\0\0 where it was taken"),
      part(0xf0, "of a kind that means nothing"),
      table,
      lines,
      Buffer.from([0xff]),
    );
    expect(read(photo).file).toEqual(jpeg(jfif, adobe, table, lines));
  });

  it("drops what follows the picture", () => {
    const file = Buffer.concat([jpeg(table, lines), jpeg(part(0xe1, "Exif"))]);
    expect(read(file).file).toEqual(jpeg(table, lines));
  });

  it("keeps a PDF unchanged", () => {
    const file = Buffer.from("%PDF-1.7 made up");
    expect(read(file)).toEqual({ type: "application/pdf", file });
  });

  it.each([
    ["nothing", Buffer.alloc(0)],
    ["a web page", Buffer.from("<script>alert(1)</script>")],
    ["another picture", Buffer.from("\x89PNG\r\n\x1a\n", "latin1")],
    ["a PDF with something before it", Buffer.from("x %PDF-1.7")],
    ["only the start of a JPEG", start],
    ["a JPEG without a picture", jpeg(table)],
    ["a JPEG that was cut off", jpeg(table, lines).subarray(0, -2)],
    ["a JPEG cut off in a part", jpeg(table).subarray(0, 9)],
    ["a part without a length", jpeg(Buffer.from([0xff, 0xdb, 0, 0]), lines)],
    ["a web page made to look like a JPEG", jpeg(Buffer.from("<script>"))],
  ])("refuses %s", (_, file) => {
    expect(() => readScan(file)).toThrow(/Choose a photo or a PDF/);
  });

  it("refuses a file that is too large", () => {
    const file = Buffer.alloc(MAX_SCAN_BYTES + 1);
    file.write("%PDF-");
    expect(() => readScan(file)).toThrow(/too large/);
    expect(readScan(file.subarray(1).fill("%PDF-"))).toBeTruthy();
  });
});
