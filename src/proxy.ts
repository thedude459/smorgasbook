import { NextResponse, type NextRequest } from "next/server";
import { describeCookie } from "./config/cookies";
import { newFormKey } from "./config/form-token";
import { SettingsError } from "./config/settings";

/**
 * Prepares every page: sends strangers from the front page to sign in, gives
 * the browser a key for its forms, and protects the page from hidden scripts.
 */
export function proxy(request: NextRequest): NextResponse {
  try {
    if (request.nextUrl.pathname === "/") {
      const { name } = describeCookie("session");
      // Here, because a redirect from a page sends the page along with it.
      if (!request.cookies.has(name))
        return NextResponse.redirect(new URL("/sign-in", request.url));
    }
    return withFormKey(request, protectFromScripts);
  } catch (error) {
    // The page itself explains which setting is wrong.
    if (error instanceof SettingsError) return protectFromScripts(request);
    throw error;
  }
}

/** Gives a browser without one a key for its forms, for this page already. */
function withFormKey(
  request: NextRequest,
  respond: (request: NextRequest) => NextResponse,
): NextResponse {
  const { name, secure } = describeCookie("form-key");
  if (request.cookies.has(name)) return respond(request);
  const key = newFormKey();
  request.cookies.set(name, key);
  const response = respond(request);
  response.cookies.set(name, key, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure,
  });
  return response;
}

/**
 * Tells the browser to run only scripts that carry this page's one-time code,
 * so that one hidden in a recipe would not run. Next.js reads the code from the
 * request header and adds it to its own scripts.
 */
function protectFromScripts(request: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self'",
    "object-src 'none'",
    // Only those in `public/libraries`, which open PDFs and HEIC photos. For
    // every page, as the first one's policy stays while someone looks around.
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: "/((?!_next/static|_next/image|libraries/).*)",
};
