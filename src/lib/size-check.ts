export interface SizeCheckProduct {
  id: string;
  name: string;
  image: string;
  sizes: Array<string | number> | null;
  stock: number | null;
}

export interface SizeCheckVariation {
  product_id: string;
  size: string;
  stock: number;
}

export interface SizeCheckRow {
  id: string;
  name: string;
  image: string;
  availableSizes: string[];
}

const sortSizes = (sizes: Iterable<string>) =>
  Array.from(new Set(sizes)).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );

export const getInStockSizeRows = (
  products: SizeCheckProduct[],
  variations: SizeCheckVariation[],
): SizeCheckRow[] => {
  const variationsByProduct = new Map<string, SizeCheckVariation[]>();

  for (const variation of variations) {
    const rows = variationsByProduct.get(variation.product_id) || [];
    rows.push(variation);
    variationsByProduct.set(variation.product_id, rows);
  }

  return products.flatMap(product => {
    const productVariations = variationsByProduct.get(product.id);
    let availableSizes: string[];

    if (productVariations) {
      const sizeStock = new Map<string, number>();
      for (const variation of productVariations) {
        const size = String(variation.size || '').trim();
        if (!size) continue;
        sizeStock.set(size, (sizeStock.get(size) || 0) + (Number(variation.stock) || 0));
      }
      availableSizes = sortSizes(
        Array.from(sizeStock.entries())
          .filter(([, stock]) => stock > 0)
          .map(([size]) => size),
      );
    } else if ((Number(product.stock) || 0) > 0) {
      availableSizes = sortSizes(
        (product.sizes || []).map(size => String(size).trim()).filter(Boolean),
      );
    } else {
      availableSizes = [];
    }

    if (availableSizes.length === 0) return [];

    return [{
      id: product.id,
      name: product.name,
      image: product.image,
      availableSizes,
    }];
  });
};
