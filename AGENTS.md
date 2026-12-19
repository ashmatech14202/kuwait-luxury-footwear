# Architecture rules

- Share product autocomplete through ProductSearchInput and the tested name-ranking helper; pass each page's existing catalog so customer suggestions never expose inactive admin products.

- Build Size Check picture exports from the displayed filtered rows, using unique product-based filenames and an explicit ready-to-download click to preserve mobile browser activation.
- Reuse original-image preparation for ZIP and separate Size Check downloads; iOS image downloads use the Photos share sheet from a ready-file click, while other devices and ZIPs download directly.
- Render Size Check promotion JPEGs from filtered catalog data with the canvas helper, paginate without dropping products, and invalidate previews when filters, prices, sizes or design options change; preserve exact catalog text and explicit download clicks.

- Share product purchase actions between the inline desktop layout and the mobile safe-area bottom bar; omit the mobile navigation on product routes so it cannot cover purchase controls.
- Share the size selector between desktop details and the fixed mobile order bar; measure bar height for page clearance and floating feedback so sizes remain accessible without page scrolling.
- Keep mobile purchase notifications below the top navigation and product-page toast messages above the safe-area order bar so feedback never covers purchase actions.

- Store per-product China classification in `products.is_china`, defaulting to false; use `isChinaProduct` for storefront badge decisions so unselected and legacy products retain their existing presentation.
- Keep post-order recommendation ranking in the tested `cross-sell` helper, using live product types/categories and stock so all order categories follow the same selection rules.
- Use the shared `SneakerMotion` component for storefront video scenes; lazy-load and pause offscreen/hidden videos, and show static posters for reduced motion to avoid unnecessary downloads and motion.
- Keep Capacitor sandbox live reload opt-in so App Store builds use bundled `dist` assets instead of depending on the preview.
- Resolve admin order driver profiles and settlement cards against the refreshed active-driver list, not historical order snapshots; preserve stored order and financial history when a driver leaves.
- Keep advertising spend in the append-only dated KD ledger with one separately confirmed legacy opening balance; use the shared summary for all lifetime order/pair averages and never add legacy monthly reports to the opening total.
- Keep Gallery saving in the tested `savePicturesToGallery` helper with `GALLERY_SHARE_LIMIT`; do not fall back to Files on iOS when sharing is unavailable, and prepare images before a separate save click to preserve Safari user activation.
- Read Meta ads only through the `meta-ads-report` edge function (connector gateway, service-role cache table, 15-minute reuse); the browser never calls Meta, and orders map to campaigns by `source_details.utm_campaign` via `orderCampaignLabel`.
- Compute BI aggregates in the security-invoker `bi_*` views/functions and keep classification in the tested `src/lib/bi` helpers with thresholds from `bi_settings`; record cancellations/returns only through `record_order_outcome` so status and reason save together.
