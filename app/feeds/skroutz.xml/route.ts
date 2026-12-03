import { cdata, FEED_CACHE_HEADERS, getFeedProducts, money, xmlEscape } from "@/lib/product-feed";

export const dynamic = "force-dynamic";

/**
 * Availability wording Skroutz expects. In-stock orders ship in 2–5 business
 * days (see the shipping page); adjust here if Skroutz asks for another value.
 */
const SKROUTZ_AVAILABILITY = "Παράδοση 1 έως 3 ημέρες";
/** Greek VAT on cosmetics. */
const VAT_RATE = "24.00";

/**
 * Skroutz XML feed (https://<domain>/feeds/skroutz.xml). Only products in
 * stock are listed: Skroutz penalises shops that list unavailable items.
 */
export async function GET() {
  const products = (await getFeedProducts()).filter((p) => p.inStock);
  const now = new Date();
  const createdAt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Athens",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(now)
    .replace(",", "");

  const items = products.map((p) => {
    const [image, ...more] = p.images;
    const lines = [
      `<id>${xmlEscape(p.id)}</id>`,
      `<name>${cdata(p.title)}</name>`,
      `<link>${cdata(p.link)}</link>`,
      image ? `<image>${cdata(image)}</image>` : "",
      ...more.slice(0, 10).map((url) => `<additionalimage>${cdata(url)}</additionalimage>`),
      `<category>${cdata(p.categoryPath)}</category>`,
      `<price_with_vat>${money(p.price)}</price_with_vat>`,
      `<vat>${VAT_RATE}</vat>`,
      `<availability>${SKROUTZ_AVAILABILITY}</availability>`,
      `<manufacturer>${cdata(p.brand)}</manufacturer>`,
      `<mpn>${cdata(p.gtin || p.sku || p.id)}</mpn>`,
      p.gtin ? `<ean>${xmlEscape(p.gtin)}</ean>` : "",
      `<instock>Y</instock>`,
      `<quantity>${p.quantity}</quantity>`,
      p.volume ? `<size>${cdata(p.volume)}</size>` : "",
      p.weightGrams ? `<weight>${p.weightGrams}</weight>` : "",
      `<description>${cdata(p.description)}</description>`,
    ].filter(Boolean);
    return `    <product>\n      ${lines.join("\n      ")}\n    </product>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<mywebstore>
  <created_at>${createdAt}</created_at>
  <products>
${items.join("\n")}
  </products>
</mywebstore>
`;
  return new Response(xml, { headers: FEED_CACHE_HEADERS });
}
