## Goal
Admin Categories page এ প্রতিটি ক্যাটাগরির জন্য দুটি মেট্রিক দেখাতে হবে:
1. **Product Count** — ক্যাটাগরিতে কতটি প্রোডাক্ট আছে
2. **Total Stock** — ক্যাটাগরির সব প্রোডাক্ট মিলিয়ে মোট স্টক কত

## Current State
- `CategoriesManager` page এ ইতিমধ্যে `productCountByCategory` calculate করা হয়েছে (ছোট icon badge এ দেখানো হয়)
- Product count ও stock কোনো dedicated column এ দেখানো হয় না
- `useProducts()` ডেটা আসে, `useAllProductCategories()` link আসে
- Product variations এর stock আলাদা `product_variations` table এ

## Plan

### 1. Backend Query — All Variations Hook
`src/hooks/useProductVariations.ts` এ একটি নতুন hook যোগ করব:
```tsx
export const useAllProductVariations = () => useQuery({
  queryKey: ['product-variations', 'all'],
  queryFn: async () => {
    const { data, error } = await supabase.from('product_variations').select('*');
    if (error) throw error;
    return data as ProductVariation[];
  },
});
```

### 2. Stock Calculation Logic in CategoriesManager
`CategoriesManager` এ নতুন `useMemo`:

- `categoryStockById`: category_id → total stock
- প্রতিটি category এর জন্য:
  - linked product IDs বের করো
  - প্রতিটি product এর জন্য:
    - যদি product এর variations থাকে → সব variation.stock যোগ করো
    - নাহলে → product.stock যোগ করো

### 3. UI — Table Columns
Category table এ দুটি নতুন column যোগ করব (Slug ও Parent এর মাঝে/পাশে):

| Image | Name | Products | Stock | Slug | Parent | Status | Actions |

- **Products column**: badge style এ count দেখাবে (যেমন ৪টি প্রোডাক্ট)
- **Stock column**: সংখ্যা দেখাবে, color coding:
  - 0 → red/destructive
  - ১-১০ → yellow/warning
  - ১০+ → green/success

### 4. Responsive
- Mobile এ Products ও Stock column hide হবে (`hidden md:table-cell`)
- Action button এর badge remove করা হবে (যাতে UI cluttered না হয়)

### 5. No DB Migration Needed
কোনো schema change নেই, শুধু frontend calculation ও UI change.

## Files to Change
- `src/hooks/useProductVariations.ts` — new hook
- `src/pages/admin/CategoriesManager.tsx` — stock calculation + new table columns