import { readSettings } from "./settings";

/**
 * The full name of a cookie, and whether it needs HTTPS. Settings allow a site
 * without HTTPS only on the host's own computer.
 *
 * @throws SettingsError if the host has to fix a setting
 */
export function describeCookie(name: "session" | "form-key"): {
  name: string;
  secure: boolean;
} {
  const { siteUrl } = readSettings(process.env);
  const secure = siteUrl.startsWith("https:");
  // Browsers accept this prefix only from this exact site, over HTTPS.
  return { name: secure ? `__Host-${name}` : name, secure };
}
