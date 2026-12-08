import { NextResponse } from "next/server";

// The Next.js routes in `app/api/*` are thin proxies in front of the NestJS
// backend, so every `fetch("/api/...")` call site keeps working unchanged.
const API_URL = process.env.API_URL ?? "http://localhost:3001";

// Hop-by-hop headers must not cross the proxy boundary; `host` would point
// at the backend and `content-length` is recomputed from the forwarded body.
const REQUEST_SKIP_HEADERS = new Set([
  "host",
  "content-length",
  "connection",
  "transfer-encoding",
]);

/**
 * Forwards the incoming request to the backend and streams its response
 * back, passing `Set-Cookie` through so login/register/logout keep working.
 */
export async function proxyApi(request: Request): Promise<Response> {
  const url = new URL(request.url);

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!REQUEST_SKIP_HEADERS.has(key)) headers.set(key, value);
  });
  // The backend rebuilds the browser-facing origin from these (checkout
  // redirect URLs, the contact form's same-origin check).
  headers.set("x-forwarded-host", url.host);
  headers.set("x-forwarded-proto", url.protocol.replace(":", ""));

  const init: RequestInit = {
    method: request.method,
    headers,
    cache: "no-store",
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  const upstream = await fetch(
    new URL(url.pathname + url.search, API_URL),
    init,
  );

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (key !== "set-cookie") responseHeaders.set(key, value);
  });

  const body =
    upstream.status === 204 ||
    upstream.status === 205 ||
    upstream.status === 304 ||
    request.method === "HEAD"
      ? null
      : await upstream.arrayBuffer();

  const response = new NextResponse(body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });

  for (const cookie of upstream.headers.getSetCookie()) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}
