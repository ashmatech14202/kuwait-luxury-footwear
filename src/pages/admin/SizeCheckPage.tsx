import { useMemo, useState } from 'react';
import { Loader2, Package, Ruler, Search } from 'lucide-react';
import { useProducts } from '@/hooks/useDatabase';
import { useAllVariationsForProducts } from '@/hooks/useProductVariations';
import { getInStockSizeRows } from '@/lib/size-check';

const SizeCheckPage = () => {
  const [search, setSearch] = useState('');
  const { data: products = [], isLoading: productsLoading } = useProducts();
  const productIds = useMemo(() => products.map(product => product.id), [products]);
  const { data: variations = [], isLoading: variationsLoading } = useAllVariationsForProducts(productIds);

  const rows = useMemo(
    () => getInStockSizeRows(products, variations),
    [products, variations],
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(row => row.name.toLowerCase().includes(query));
  }, [rows, search]);

  const isLoading = productsLoading || (productIds.length > 0 && variationsLoading);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground flex items-center gap-3">
          <Ruler className="w-7 h-7 text-primary" /> Size Check
        </h1>
        <p className="font-body text-sm text-muted-foreground mt-1">
          Product pictures, names and sizes currently in stock
        </p>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="p-4 border-b border-border">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search product name..."
              aria-label="Search product name"
              className="w-full pl-10 pr-4 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-muted-foreground font-body text-sm">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading in-stock sizes...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
            <p className="font-body text-sm text-muted-foreground">
              {search ? 'No in-stock product matches this search' : 'No products with available sizes found'}
            </p>
          </div>
        ) : (
          <div>
            <div className="hidden md:grid md:grid-cols-[208px_minmax(0,1fr)_minmax(0,1.25fr)] border-b border-border bg-secondary/30">
              <div className="p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Picture</div>
              <div className="p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Product Name</div>
              <div className="p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Available Sizes</div>
            </div>
            <div>
              {filteredRows.map(row => (
                <div
                  key={row.id}
                  data-testid="size-check-row"
                  className="grid grid-cols-[120px_minmax(0,1fr)] md:grid-cols-[208px_minmax(0,1fr)_minmax(0,1.25fr)] gap-x-3 md:gap-x-0 border-b border-border last:border-0 hover:bg-secondary/30 transition-colors p-4 md:p-0"
                >
                  <div className="md:p-4 self-center">
                    <img
                      src={row.image}
                      alt={row.name}
                      className="w-[120px] h-[120px] md:w-44 md:h-44 rounded-lg border border-border object-contain bg-secondary"
                      loading="lazy"
                    />
                  </div>
                  <div className="md:p-4 self-center font-body text-sm font-medium text-foreground">
                    {row.name}
                  </div>
                  <div className="col-start-2 md:col-start-auto mt-3 md:mt-0 md:p-4 self-center">
                    <div className="flex flex-wrap gap-2" aria-label={`Available sizes for ${row.name}`}>
                      {row.availableSizes.map(size => (
                        <span
                          key={size}
                          className="inline-flex min-w-10 h-8 px-2.5 items-center justify-center rounded-md border border-primary/20 bg-primary/5 text-primary font-heading text-sm font-bold"
                        >
                          {size}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SizeCheckPage;
