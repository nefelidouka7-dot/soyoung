import { FEED_CACHE_HEADERS, getFeedProducts, money, xmlEscape } from "@/lib/product-feed";
import { absoluteUrl, STORE_NAME } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** Google's own taxonomy: Health & Beauty > Personal Care > Cosmetics. */
const GOOGLE_CATEGORY = "Health &amp; Beauty &gt; Personal Care &gt; Cosmetics";

/**
 * Google Merchant Center product feed (RSS 2.0, g: namespace), for free
 * listings and Shopping ads. Add it in Merchant Center as a scheduled fetch
 * of https://<domain>/feeds/google.xml. Shipping costs are set once in
 * Merchant Center (shipping settings), not per product.
 */
export async function GET() {
  const products = await getFeedProducts();

  const items = products.map((p) => {
    const tag = (name: string, value: string | number | null | undefined) =>
      value === null || value === undefined || value === ""
        ? ""
        : `\n      <g:${name}>${typeof value === "number" ? value : xmlEscape(value)}</g:${name}>`;
    const [image, ...more] = p.images;
    return `    <item>${tag("id", p.sku || p.id)}${tag("title", p.title.slice(0, 150))}${tag(
      "description",
      p.description
    )}${tag("link", p.link)}${tag("image_link", image)}${more
      .slice(0, 10)
      .map((url) => tag("additional_image_link", url))
      .join("")}${tag("availability", p.inStock ? "in_stock" : "out_of_stock")}${
      p.compareAtPrice
        ? `${tag("price", `${money(p.compareAtPrice)} EUR`)}${tag("sale_price", `${money(p.price)} EUR`)}`
        : tag("price", `${money(p.price)} EUR`)
    }${tag("condition", "new")}${tag("brand", p.brand)}${tag("gtin", p.gtin)}
      <g:google_product_category>${GOOGLE_CATEGORY}</g:google_product_category>${tag(
      "product_type",
      [p.categoryPath, p.productType].filter(Boolean).join(" > ")
    )}${tag("size", p.volume)}
    </item>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${xmlEscape(STORE_NAME)}</title>
    <link>${xmlEscape(absoluteUrl())}</link>
    <description>${xmlEscape(`${STORE_NAME} product feed`)}</description>
${items.join("\n")}
  </channel>
</rss>
`;
  return new Response(xml, { headers: FEED_CACHE_HEADERS });
}
