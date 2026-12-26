import type { ReactNode } from "react";
import { SettingsError } from "../config/settings";
import { openSite, type Site } from "../config/site";
import { AppError } from "../core/errors";

/** Shows a page that needs the site, or why the site cannot be used. */
export async function withSite(
  render: (site: Site) => Promise<ReactNode>,
): Promise<ReactNode> {
  let site: Site;
  try {
    site = await openSite();
  } catch (error) {
    return <Unavailable reason={explainProblem(error)} />;
  }
  return render(site);
}

export function Unavailable({ reason }: { reason: string }) {
  return (
    <>
      <h1>Smorgasbook is not available</h1>
      <p role="alert">{reason}</p>
    </>
  );
}

/** Explains why the site cannot be used. Throws other errors again. */
export function explainProblem(error: unknown): string {
  if (error instanceof SettingsError) {
    return `The host has to fix a setting. ${error.message}`;
  }
  if (error instanceof AppError && error.kind === "service-unavailable") {
    return error.message;
  }
  throw error;
}
