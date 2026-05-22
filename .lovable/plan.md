## Goal
Let admins create **staff** users with granular per-section access (e.g. only Products, only Orders, etc.). Admin can edit/revoke their permissions at any time.

## Approach

### 1. Database
- Add `'staff'` value to the existing `app_role` enum (so it lives alongside `admin` / `driver`).
- New table `staff_permissions`:
  - `user_id uuid` (one row per staff user)
  - `permissions text[]` — list of allowed section keys (e.g. `products`, `orders`, `categories`, `banners`, `coupons`, `reviews`, `shipping`, `pages`, `customers`, `analytics`, `marketing`, `settings`, `team`, `leads`, `best_sellers`)
  - RLS: admins manage all, staff can read their own row.
- Security definer helper `has_staff_permission(_user_id, _key text)` → boolean, used by frontend guards.

### 2. Edge function `assign-role`
- Allow `role: 'staff'`.
- New actions:
  - `set_permissions` — admin sets `permissions[]` for a given `user_id`.
  - `list` already returns roles; extend response to include each user's `staff_permissions`.

### 3. Auth hook
- Extend `useAdminAuth` with `isStaff` and `permissions: string[]` (loaded from `staff_permissions` table for the signed-in user).
- `isAdmin` keeps full access; `isStaff` is gated by `permissions`.

### 4. Route protection
- Update `ProtectedAdminRoute` to accept an optional `permission` prop.
  - Admin → always allowed.
  - Staff → allowed only if `permissions` includes the key.
  - Otherwise → redirect to admin dashboard with toast "Access denied".
- Apply per-route in `App.tsx` (each admin route gets its section key).

### 5. Admin Layout
- Hide sidebar/nav items the staff user doesn't have permission for. Dashboard remains visible to everyone signed in.

### 6. TeamManager UI
- Add **Staff** to the role dropdown (alongside Driver / Admin).
- When the selected role is `staff`, show a checkbox grid of all section keys to pick initial permissions.
- For each existing staff member in the list, show an inline "Permissions" editor (checkbox grid + Save) — admin can update or revoke any time.
- Removing the `staff` role also clears their permissions row.

## Sections (permission keys)
`products, categories, orders, leads, customers, imported_customers, banners, coupons, reviews, shipping, pages, analytics, visitor_analytics, marketing, settings, team, best_sellers, activity_logs, bulk_whatsapp, reply_maker, customer_lookup`

## Out of scope
- No change to driver flow.
- No change to public storefront.
- Existing admins keep full unrestricted access.
