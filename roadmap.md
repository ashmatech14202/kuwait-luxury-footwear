# Requested storefront updates

## LuLu Hard Trolleys
- [x] Read all four LuLu listing pages and prepare current in-stock products with cost plus 6.25 KWD.
- [ ] Save product photos, create Hard Trolleys and import products with category links.
- [ ] Verify prices, stock, pictures and category browsing in the shop.

## Smart Watches Meta feed
- [x] Add a live Smart Watches-only XML/CSV feed with Product type and Custom label 0 set to Smart Watches; retain the all-products feed.
- [x] Deploy and verify all 131 current watches, prices, stock and unique IDs in XML/CSV/JSON; provide a CSV copy and check the admin export in Chromium. Three feed-rule tests pass; all-products feed retains 541 active products.
- [ ] Add the feed in Meta Commerce Manager and create the Smart Watches set (requires the owner's Meta access).

## LuLu smart-watch dropshipping import
- [x] Read all seven LuKuwait smart-watch result pages and retain only products marked in stock with positive stock (all 131 qualified).
- [x] Set each selling price to LuLu's current cost plus 6.25 KWD, targeting 5 KWD after the 1.25 KWD advertising allowance.
- [x] Save all 131 primary product pictures to the shop's own image storage.
- [x] Created Smart Watches with 131 active products and all 131 category links; verified markup is exactly 6.25 KWD, minimum stock is one, and 615 total units were imported.
- [x] Verified 131 products in Chromium after raising the existing 100 KWD maximum-price filter, including loaded imagery, product details and purchase actions; the published category and first product also render.

## SEO fixes and Google Search Console (2026-12-19)
- [x] Verify ownership of the published shop, add the Google property and submit the existing sitemap; Google reports four submitted URLs and no errors or warnings.
- [x] Clarify the homepage fallback and all three active banner headlines; add individual cart, checkout and wishlist search and sharing information.
- [x] Check the updated homepage, cart, wishlist and checkout in Chromium without placing an order; build checks pass.
- [x] Request publishing of the checked SEO changes and record all three corrections for scanner verification; deployment completion is not yet confirmed.

## Business Intelligence module (requested 2026-12-19)
- [x] Audit orders, customers, returns, stock and access rules; add non-destructive data for reasons, status history, verification and BI limits.
- [x] Business Intelligence menu: Analytics Overview, Product Performance, Customer Intelligence, Return & Cancellation Analysis, Product Recommendations, Demand & Inventory, BI Settings, with CSV exports.
- [x] Required reason when cancelling or marking undelivered (list, detail and driver paths), partial returns on delivered orders, status history, verification status in Orders.
- [x] Customer history card with warnings and duplicate-order check in order details and manual order creation.
- [x] 25 rule tests pass; all seven pages, the history card, the reason form (opened, not submitted) and the Orders verification badge checked in the running admin with real data.
- [ ] Not exercised on live data: saving a cancellation/return reason, a partial return, a verification change, an admin note, BI limits and reason-list edits, and CSV file downloads (would change or need real orders). Waiting on the owner to try one.
- [ ] Staff need "Business Intelligence" ticked in Team & Drivers by an admin; no one was granted it automatically.

## Meta ads connection
- [x] Link Aiyan's Meta ads connection to this project (connection access verified and link completed).
- [x] Confirm the project's ad account and Page selection so ads can be prepared and managed here; srk online kw new001, SRK online kw Page and Srk shop | Nov 16 pixel saved, with billing active and provider creation readiness verified. No ads launched or spending changed.
- [x] Create paused campaign "Kuwait | All Products | Catalog Sales | $50 Daily" (campaign, ad set, catalog ad) and read back settings and previews.
- [x] Activated the campaign on 2026-12-18 (ad in Meta review); the two older catalog campaigns were left running. Review results after about a week of learning.
- [x] Paused "Srk Online kw | Dec 18| Catalog ads - 2" on 2026-12-18 with owner approval (exact copy of Nov 16 competing for the same audience). Compare Nov 16 and the $50 campaign against the $4 per order target after about a week.
- [x] Created paused "Kuwait | Men 35+ | Catalog Sales | $20 Daily" (men 35-65+, Kuwait, automatic audience expansion off, same EN+AR all-products ad as the $50 campaign) and read it back.
- [x] Activated the men 35+ test campaign on 2026-12-18 with owner approval. Compare it with Nov 16 and the $50 campaign against the $4 per order target after about a week.
- [x] Replaced the croocs ad text with a CROOKS-specific version (4.900 KD, COD) and added campaign tracking on 2026-12-18; language targeting (English + Filipino) left as the owner set it. Review after about a week.

- [x] Make an English shoe Product showcase with generated scenes: approved storyboard and keyframes, three five-second clips with English overlays and a three-second Shop Now ending; final 720x1280 MP4 saved in the SRK Shoes collection. All scenes sampled at start/middle/end, cuts checked, and Chromium playback passed; audio not listened to, no Meta upload or launch.
- [x] Created paused "Kuwait | Shoes Video | Website Purchase | $10 Daily" on 2026-12-18 (Kuwait 18-65+, Meta-found audience, Facebook + Instagram, Purchase goal, English shoes video linking to /shop with campaign tracking) and read it back.
- [x] Activated the shoes video campaign on 2026-12-18 with owner approval ($10/day). Compare it with the catalog campaigns against the $4 per order target after about a week.

## Size Check promotion JPEGs
- [x] Create branded promotion JPEGs from current filtered products with actual pictures, names, red KD prices and available sizes; default to nine products in three columns per page.
- [x] Add editable heading, previews and individual/all JPEG download or supported phone sharing.
- [x] Test page grouping and verify actual JPEG downloads, filter invalidation and mobile layout (10 tests pass; 18 filtered products exported as two nine-product JPEGs, mobile six-product JPEG saved; native phone share sheet not exercised).

## Product search suggestions
- [x] Add shared type-ahead product-name suggestions with keyboard and touch selection (seven tests pass).
- [x] Apply to all eight existing product search fields in the shop and admin, including Size Check and order creation; leave non-product searches unchanged.
- [x] Verify customer English/Arabic and mobile touch selection, plus Size Check, Products and Supplier Order AI. Best Sellers, Product Views, category product picker and order picker were not exercised in the running app because the current account lacks their section access; shared selection logic is tested.

## Size Check downloads
- [x] Show product prices in KWD and verify filtered separate-image downloads without ZIP (six original images saved; mobile three-column layout and stale-filter invalidation checked; nine tests pass).
- [x] Show three product cards per row with compact sizes (desktop and mobile verified).
- [x] Download individual pictures and a ZIP containing only current filtered products.
- [x] Test filter-scoped exports and verify downloads in the running admin page (filtered ZIP with six pictures and individual original image saved; seven tests pass).

- [x] Add shoe, sock, lace-tying and shoe-care motion across the storefront, respecting reduced motion.
- [x] Recommend available socks first after every website order; retain other recommendations.
- [x] Test recommendation rules and verify desktop/mobile rendering (live-catalog recommendation view checked without placing a production order).
- [x] Add cash-on-delivery and direct-importer scenes to the homepage.
- [x] Verify both scenes on desktop/mobile, including playback and reduced motion (local asset proxy missing; actual preview CDN responses relayed for browser checks).

## iOS App Store setup
- [x] Add Capacitor dependencies and configuration with sandbox live reload opt-in.
- [x] Verify App Store builds use bundled web files while preview live reload remains opt-in.
- [ ] Create, sign, and submit the iOS build (requires a Mac with Xcode and an Apple Developer account).

## Advertising costs
- [x] Move cost entry out of Settings into Ad Cost with dated KD addition history.
- [x] Show KD advertising costs and preserve lifetime order/pair calculations.
- [x] Save the user-confirmed previous total of 2,323 KD.
- [x] Test the ledger and dashboard, including a saved entry read back from the page (temporary addition removed).
## Total Revenue
- [x] Count only delivered order amounts in Total Revenue; exclude cancelled orders.
- [x] Test the rule and verify the dashboard and analytics figures (delivered-only sums confirmed on both pages).

## Size Check Save to Gallery
- [x] Add a separate Save to Gallery action for filtered product pictures and promotion JPEGs, capped at twenty per tap with a direct-download fallback.
- [x] Test the helper and verify both buttons in the live admin page (twenty pictures and twenty JPEGs handed to the phone sheet with the expected messages; fifteen tests pass).
- [x] Restore iPhone image Download actions to the Photos sheet, prevent fallback to Files, and prepare Gallery images before a fresh save click (20 tests pass; original image, Gallery two-tap flow and promotion JPEG verified with simulated iPhone sharing; actual iPhone Photos storage not checked).

## Admin Ads page
- [x] Show every Meta campaign and its ads with spend, views, clicks, purchases and chats for a chosen period, read-only through the linked Meta connection (15-minute cache).
- [x] Match website orders to campaigns by the campaign id saved on the order, and show the campaign name on each order in the Orders list.
- [x] Test the matching rule (7 tests) and verify the Ads page and Orders pill in the running admin with a temporary admin test user.
- [ ] Orders that arrive from Facebook/Instagram without a campaign in the ad link stay "Campaign not recorded" until those ads carry the campaign in their link (needs the owner's approval to change ads).
