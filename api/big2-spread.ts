import { parseSpread, renderSpread } from "../src/big2-spread.js";
import { logError } from "../src/errors.js";

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const cards = parseSpread(new URL(request.url).searchParams.get("cards"));
    if (!cards) return new Response(null, { status: 404 });
    try {
      const image = await renderSpread(cards);
      return new Response(request.method === "HEAD" ? null : Uint8Array.from(image), {
        headers: {
          "Content-Type": "image/jpeg",
          "Content-Length": String(image.length),
          "Cache-Control": "public, max-age=86400, s-maxage=604800",
        },
      });
    } catch (error) {
      logError("Render Big 2 spread", error);
      return new Response(null, { status: 503 });
    }
  },
};
