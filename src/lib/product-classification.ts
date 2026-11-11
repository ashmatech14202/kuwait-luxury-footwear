// Only an explicit admin selection changes the product's existing trust badges.
export const isChinaProduct = (product: { is_china?: boolean | null }): boolean =>
  product.is_china === true;