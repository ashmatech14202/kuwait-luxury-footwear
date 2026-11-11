// Only an explicit admin selection changes the product's existing trust badges.
export const isChinaProduct = (product: { is_china?: boolean | null }): boolean =>
  product.is_china === true;

export const matchesChinaFilter = (product: { is_china?: boolean | null }, chinaOnly: boolean): boolean =>
  !chinaOnly || isChinaProduct(product);