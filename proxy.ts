import { NextResponse, NextRequest } from "next/server";
import { getAuth0Client } from "./lib/auth0";
import { getSorankIndexNowKey, getSorankOverride } from "./lib/sorank";
import { applySorankHtmlOverrides } from "./lib/sorank-html";

async function sorankEdgeResponse(
  request: NextRequest,
): Promise<NextResponse | null> {
  if (request.headers.get("x-sorank-bypass") === "1") return null;
  const pathname = request.nextUrl.pathname;
  const keyMatch = pathname.match(/^\/([A-Za-z0-9-]{8,128})\.txt$/);
  if (keyMatch && request.method === "GET") {
    const key = await getSorankIndexNowKey();
    if (key && key === keyMatch[1]) {
      return new NextResponse(key, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }
    return null;
  }

  if (request.method !== "GET") return null;
  const accept = request.headers.get("accept") || "";
  if (accept && !accept.includes("text/html") && accept !== "*/*") return null;

  const override = await getSorankOverride(pathname);
  if (!override) return null;

  const port = process.env.PORT || "3010";
  const internal = `http://127.0.0.1:${port}${pathname}${request.nextUrl.search}`;
  const page = await fetch(internal, {
    headers: {
      "x-sorank-bypass": "1",
      accept: "text/html",
    },
    redirect: "manual",
  });
  if (!page.ok) return null;
  const html = applySorankHtmlOverrides(await page.text(), override);
  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const host = request.headers.get("host");

  // 1. WWW redirection to non-WWW
  if (host && host.startsWith("www.")) {
    const newHost = host.replace(/^www\./, "");
    const protocol = request.headers.get("x-forwarded-proto") || "https";
    return NextResponse.redirect(
      `${protocol}://${newHost}${url.pathname}${url.search}`,
      301,
    );
  }

  // 2. Force HTTPS in production / non-dev
  const isDev = process.env.NODE_ENV === "development";
  const proto = request.headers.get("x-forwarded-proto");
  if (!isDev && proto === "http") {
    return NextResponse.redirect(
      `https://${host}${url.pathname}${url.search}`,
      301,
    );
  }

  const sorankResponse = await sorankEdgeResponse(request);
  if (sorankResponse) return sorankResponse;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-sorank-path", request.nextUrl.pathname);
  const requestWithPath = new NextRequest(request, { headers: requestHeaders });

  // Auth0 session handling (/auth/*) and rolling sessions everywhere else.
  // Skipped until the AUTH0_* env vars are set so local/devboro setups
  // without Auth0 keep working; credit checks then treat visitors as guests.
  const authConfigured =
    Boolean(process.env.AUTH0_DOMAIN) &&
    Boolean(process.env.AUTH0_CLIENT_ID) &&
    Boolean(process.env.AUTH0_CLIENT_SECRET) &&
    Boolean(process.env.AUTH0_SECRET);
  if (!authConfigured) {
    const pathname = requestWithPath.nextUrl.pathname;
    if (pathname === "/auth/profile") {
      return new NextResponse(null, {
        status: 204,
        headers: {
          "Cache-Control": "no-store",
          "X-Auth0-Configured": "false",
        },
      });
    }
    if (pathname === "/auth/access-token") {
      return NextResponse.json(
        { error: "unauthorized" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }
  const authResponse = await getAuth0Client().middleware(requestWithPath);
  if (authResponse.headers.get("x-middleware-next") !== "1") {
    return authResponse;
  }
  const next = NextResponse.next({ request: { headers: requestHeaders } });
  authResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === "x-middleware-next") return;
    next.headers.append(key, value);
  });
  return next;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - sitemap.xml, robots.txt, and similar files
     */
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.png$).*)",
  ],
};
