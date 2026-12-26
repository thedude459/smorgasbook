import { expect, it } from "vitest";
import { visitorAddress } from "./visitor-address";

it.each([
  ["192.0.2.1", "192.0.2.1"],
  ["10.0.0.1, 192.0.2.1", "192.0.2.1"],
  ["::ffff:192.0.2.1", "192.0.2.1"],
  ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
  ["2001:DB8:1:2:ffff::1", "2001:db8:1:2::/64"],
  ["2001:db8::1", "2001:db8:0:0::/64"],
  ["::1", "0:0:0:0::/64"],
  ["nonsense", null],
  ["", null],
  [null, null],
])("reads %s as %s (ACC-3)", (header, address) => {
  expect(visitorAddress(header, true)).toBe(address);
});

it("ignores the header when no proxy wrote it", () => {
  expect(visitorAddress("192.0.2.1", false)).toBeNull();
});
