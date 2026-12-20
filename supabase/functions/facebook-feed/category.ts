export function feedClassification(category: string | null | undefined) {
  if (category === "smart-watches") {
    return { product_type: "Smart Watches", google_product_category: "Electronics", custom_label_0: "Smart Watches" };
  }
  return { product_type: category || "", google_product_category: "Apparel & Accessories", custom_label_0: "" };
}

// Keep reading after short pages: Cloud may cap results below our requested size.
export async function collectFeedPages<T>(readPage: (from: number, to: number) => Promise<T[]>, pageSize = 1000): Promise<T[]> {
  const all: T[] = [];
  while (true) {
    const rows = await readPage(all.length, all.length + pageSize - 1);
    if (rows.length === 0) return all;
    all.push(...rows);
  }
}