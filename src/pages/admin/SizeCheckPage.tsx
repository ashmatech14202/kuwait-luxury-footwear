import ProductSearchInput from '@/components/ProductSearchInput';
import SizeCheckPromotion from '@/components/admin/SizeCheckPromotion';
import { useMemo, useState } from 'react';
import { Download, ImagePlus, Loader2, Package, Ruler, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { isGalleryShareCancelled, prepareProductPicture, prepareProductPictures, prepareSeparateProductPictures, savePicturesToGallery, saveSeparatePictureFiles, savePictureFile } from '@/lib/product-picture-download';
import type { SizeCheckRow } from '@/lib/size-check';
import { useProducts } from '@/hooks/useDatabase';
import { useAllVariationsForProducts } from '@/hooks/useProductVariations';
import { getInStockSizeRows } from '@/lib/size-check';
import { useCategories } from '@/hooks/useCategories';
import { useAllProductCategories } from '@/hooks/useProductCategories';

const SizeCheckPage = () => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sizeFilter, setSizeFilter] = useState('all');
  const [preparing, setPreparing] = useState<string | null>(null);
  const [progress, setProgress] = useState('');
  const [readyFile, setReadyFile] = useState<{ blob: Blob; filename: string; scope: string; key: string } | null>(null);
  const [readyPictures, setReadyPictures] = useState<{ files: Array<{ blob: Blob; filename: string }>; key: string } | null>(null);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const { data: categories = [] } = useCategories();
  const { data: productCategoryLinks = [] } = useAllProductCategories();
  const { data: products = [], isLoading: productsLoading } = useProducts();
  const productIds = useMemo(() => products.map(product => product.id), [products]);
  const { data: variations = [], isLoading: variationsLoading } = useAllVariationsForProducts(productIds);

  const rows = useMemo(
    () => getInStockSizeRows(products, variations),
    [products, variations],
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    let categoryProductIds: Set<string> | null = null;
    if (categoryFilter !== 'all') {
      categoryProductIds = new Set(
        productCategoryLinks.filter(link => link.category_id === categoryFilter).map(link => link.product_id),
      );
      for (const product of products as Array<{ id: string; category_id?: string | null }>) {
        if (product.category_id === categoryFilter) categoryProductIds.add(product.id);
      }
    }
    return rows.filter(row =>
      (!query || row.name.toLowerCase().includes(query)) &&
      (!categoryProductIds || categoryProductIds.has(row.id)) &&
      (sizeFilter === 'all' || row.availableSizes.includes(sizeFilter)),
    );
  }, [rows, search, categoryFilter, sizeFilter, productCategoryLinks, products]);

  const allSizes = useMemo(
    () => Array.from(new Set(rows.flatMap(row => row.availableSizes)))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })),
    [rows],
  );
  const hasFilters = !!search || categoryFilter !== 'all' || sizeFilter !== 'all';
  const selectClass = 'w-full sm:w-48 px-3 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary';

  const isLoading = productsLoading || (productIds.length > 0 && variationsLoading);
  const filterKey = JSON.stringify([search, categoryFilter, sizeFilter, filteredRows.map(row => [row.id, row.image])]);
  const currentFile = readyFile?.key === filterKey ? readyFile : null;
  const currentPictures = readyPictures?.key === filterKey ? readyPictures.files : null;
  const prices = useMemo(() => new Map(products.map(product => [product.id, Number(product.price)])), [products]);

  const downloadSeparatePictures = async () => {
    if (currentPictures) {
      try { await saveSeparatePictureFiles(currentPictures); }
      catch (error) { if (!isGalleryShareCancelled(error)) toast.error(error instanceof Error ? error.message : 'Could not save pictures. Try the individual Picture buttons.'); }
      return;
    }
    setPreparing('separate');
    setReadyPictures(null);
    try {
      const files = await prepareSeparateProductPictures(filteredRows, done => setProgress(`Preparing ${done} / ${filteredRows.length} pictures...`));
      setReadyPictures({ files, key: filterKey });
      toast.success('Pictures ready. Tap Download images to save without ZIP.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not prepare pictures.');
    } finally { setPreparing(null); setProgress(''); }
  };

  const prepareDownload = async (row?: SizeCheckRow) => {
    setPreparing(row?.id || 'all');
    setReadyFile(null);
    setProgress('Preparing pictures...');
    try {
      const file = row ? await prepareProductPicture(row) : await prepareProductPictures(
        filteredRows, done => setProgress(`Preparing ${done} / ${filteredRows.length} pictures...`),
      );
      setReadyFile({ ...file, scope: row?.id || 'all', key: filterKey });
      toast.success('Picture download ready. Tap Download to save.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not prepare pictures. Please try again.');
    } finally { setPreparing(null); setProgress(''); }
  };

  const saveReadyFile = () => {
    if (currentFile) void savePictureFile(currentFile.blob, currentFile.filename).catch(error => { if (!isGalleryShareCancelled(error)) toast.error(error instanceof Error ? error.message : 'Could not save the file. Please try again.'); });
  };

  const saveToGallery = async () => {
    setGalleryBusy(true);
    try {
      if (!currentPictures) {
        const pictures = await prepareSeparateProductPictures(filteredRows, done => setProgress(`Preparing ${done} / ${filteredRows.length} pictures...`));
        setReadyPictures({ files: pictures, key: filterKey });
        toast.success('Pictures ready. Tap Save to Gallery again. On iPhone choose Save Images, not Save to Files.');
        return;
      }
      const result = await savePicturesToGallery(currentPictures);
      toast.success(result.shared
        ? (result.omitted ? `${result.count} pictures sent to the Gallery sheet — filter to fewer products to save the rest.` : 'On iPhone choose Save Image or Save Images, not Save to Files. On other phones choose Photos or Gallery.')
        : 'Pictures downloaded. This browser has no Gallery sheet.');
    } catch (error) {
      if (!isGalleryShareCancelled(error)) toast.error(error instanceof Error && error.message ? error.message : 'Could not open the Gallery sheet. Use Download images instead.');
    } finally { setGalleryBusy(false); setProgress(''); }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground flex items-center gap-3">
          <Ruler className="w-7 h-7 text-primary" /> Size Check
        </h1>
        <p className="font-body text-sm text-muted-foreground mt-1">
          Product pictures, names, prices and sizes currently in stock
        </p>
      </div>

      <SizeCheckPromotion filterKey={filterKey} products={filteredRows.map(row => ({ ...row, price: prices.get(row.id) }))} />

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:flex-wrap gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <ProductSearchInput
              products={rows}
              type="search"
              value={search}
              onValueChange={setSearch}
              placeholder="Search product name..."
              aria-label="Search product name"
              className="w-full pl-10 pr-4 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <select aria-label="Filter by category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className={selectClass}>
            <option value="all">All categories</option>
            {categories.map(category => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
          <select aria-label="Filter by size" value={sizeFilter} onChange={e => setSizeFilter(e.target.value)} className={selectClass}>
            <option value="all">All sizes</option>
            {allSizes.map(size => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
          {hasFilters && (
            <span className="self-center font-body text-xs text-muted-foreground">{filteredRows.length} products</span>
          )}
          <Button className="sm:ml-auto" disabled={isLoading || !filteredRows.length || !!preparing} onClick={() => currentFile?.scope === 'all' ? saveReadyFile() : void prepareDownload()}>
            {preparing === 'all' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
            {currentFile?.scope === 'all' ? 'Download ZIP' : `Prepare pictures (${filteredRows.length})`}
          </Button>
          <Button variant="outline" disabled={isLoading || !filteredRows.length || !!preparing} onClick={() => void downloadSeparatePictures()}>
            {preparing === 'separate' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
            {currentPictures ? `Download images (${currentPictures.length})` : `Prepare images — no ZIP (${filteredRows.length})`}
          </Button>
          <Button variant="outline" disabled={isLoading || !filteredRows.length || !!preparing || galleryBusy} onClick={() => void saveToGallery()}>
            {galleryBusy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ImagePlus className="h-4 w-4 mr-2" />}
            Save to Gallery
          </Button>
          <p className="w-full text-xs text-muted-foreground" role="status">
            {progress || (currentPictures ? 'Ready — tap Download images or Save to Gallery. On iPhone choose Save Image / Save Images, not Save to Files (up to 20 images per tap).' : currentFile ? 'Ready — tap Download. On iPhone choose Save Image to keep a picture in Photos; ZIPs remain files.' : 'Prepare pictures first, then tap again to save. On iPhone choose Save Image / Save Images to keep pictures in Photos, not Files. Only filtered products are included.')}
          </p>
        </div>

        {isLoading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-muted-foreground font-body text-sm">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading in-stock sizes...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
            <p className="font-body text-sm text-muted-foreground">
              {hasFilters ? 'No in-stock product matches these filters' : 'No products with available sizes found'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 p-2 sm:gap-4 sm:p-4">
              {filteredRows.map(row => (
                <div
                  key={row.id}
                  data-testid="size-check-row"
                  className="min-w-0 flex flex-col rounded-lg border border-border bg-background p-2 sm:p-3"
                >
                  <div className="w-full">
                    <img
                      src={row.image}
                      alt={row.name}
                      className="w-full h-24 sm:h-40 rounded-md object-contain bg-secondary/30"
                      loading="lazy"
                    />
                  </div>
                  <div className="mt-2 font-body text-[11px] sm:text-sm font-semibold text-foreground break-words">
                    {row.name}
                  </div>
                  <div className="mt-1 font-body text-sm sm:text-base font-extrabold text-destructive" aria-label={`Price for ${row.name}`}>
                    {prices.get(row.id)?.toFixed(3)} KWD
                  </div>
                  <div className="mt-2 mb-3">
                    <div className="flex flex-wrap gap-1" aria-label={`Available sizes for ${row.name}`}>
                      {row.availableSizes.map(size => (
                        <span
                          key={size}
                          className="inline-flex min-w-5 sm:min-w-7 h-6 px-1 items-center justify-center rounded border border-primary/20 bg-primary/5 text-primary font-heading text-[10px] sm:text-xs font-bold"
                        >
                          {size}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Button variant="outline" className="mt-auto w-full h-8 px-1 text-[10px] sm:text-xs" disabled={!!preparing} aria-label={`${currentFile?.scope === row.id ? 'Download' : 'Prepare'} picture for ${row.name}`} onClick={() => currentFile?.scope === row.id ? saveReadyFile() : void prepareDownload(row)}>
                    {preparing === row.id ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Download className="h-3 w-3 mr-1" />}
                    {currentFile?.scope === row.id ? 'Download' : 'Picture'}
                  </Button>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SizeCheckPage;
