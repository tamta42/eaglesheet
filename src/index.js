import home from "./home.html";
import tools from "./tools.js";

// Same policy as the page's own meta tag, plus the parts only a header can set.
const HOME_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy":
    "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

function recordVisit(env, request, path) {
  try {
    env.TRAFFIC?.writeDataPoint({
      blobs: [path, request.cf?.country || "XX", request.method],
      doubles: [200],
      indexes: ["eaglesheet"],
    });
  } catch {
    // A failed count must never stop the page.
  }
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const reading = request.method === "GET" || request.method === "HEAD";
    if (reading && (pathname === "/" || pathname === "/index.html")) {
      recordVisit(env, request, pathname);
      return new Response(request.method === "HEAD" ? null : home, {
        headers: HOME_HEADERS,
      });
    }
    return tools.fetch(request, env, ctx);
  },
};
