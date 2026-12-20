import { describe, expect, it } from "vitest";
import { collectFeedPages, feedClassification } from "../../supabase/functions/facebook-feed/category";

describe("Smart Watches catalog feed", () => {
  it("labels watches so Meta sets can filter by product type or custom label", () => {
    expect(feedClassification("smart-watches")).toEqual({
      product_type: "Smart Watches", google_product_category: "Electronics", custom_label_0: "Smart Watches",
    });
  });
  it("preserves the existing classification for other products", () => {
    expect(feedClassification("sneakers")).toEqual({
      product_type: "sneakers", google_product_category: "Apparel & Accessories", custom_label_0: "",
    });
  });
  it("exports every product even when Cloud returns shorter pages", async () => {
    const products = Array.from({ length: 131 }, (_, id) => ({ id }));
    const requested: number[] = [];
    const result = await collectFeedPages(async (from) => {
      requested.push(from);
      return products.slice(from, from + 50);
    });
    expect(result).toEqual(products);
    expect(requested).toEqual([0, 50, 100, 131]);
  });
});