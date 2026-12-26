import { isIPv4, isIPv6 } from "node:net";

/**
 * Works out where a visitor is, to slow down guessing (ACC-3).
 *
 * @param forwardedFor - the `X-Forwarded-For` header
 * @param behindProxy - whether to trust it. Without a proxy, visitors could
 * write anything there.
 * @returns `null` if it is not known. For IPv6, the part shared by one home,
 * which has more addresses than anyone could count.
 */
export function visitorAddress(
  forwardedFor: string | null,
  behindProxy: boolean,
): string | null {
  if (!behindProxy) return null;
  // The proxy adds the last one. Any before it came from the visitor.
  const address = forwardedFor?.split(",").at(-1)?.trim() ?? "";
  const asIPv4 = address.replace(/^::ffff:/i, "");
  if (isIPv4(asIPv4)) return asIPv4;
  return isIPv6(address) ? homeNetwork(address) : null;
}

/** The first four of the eight groups, with any `::` written out. */
function homeNetwork(address: string): string {
  const short = new URL(`http://[${address.replace(/%.*/, "")}]`).hostname;
  const [start = "", end] = short.slice(1, -1).split("::");
  const before = start === "" ? [] : start.split(":");
  const after = end ? end.split(":") : [];
  const zeros = Math.max(0, 8 - before.length - after.length);
  const groups = [...before, ...Array<string>(zeros).fill("0"), ...after];
  return `${groups.slice(0, 4).join(":")}::/64`;
}
