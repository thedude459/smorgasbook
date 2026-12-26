import type { MetadataRoute } from "next";

/** Asks bots to stay away. Everything here is private to the people invited. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
