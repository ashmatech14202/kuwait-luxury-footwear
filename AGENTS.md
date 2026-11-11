# Architecture rules

- Store per-product China classification in `products.is_china`, defaulting to false; use `isChinaProduct` for storefront badge decisions so unselected and legacy products retain their existing presentation.