import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { preparePromotionJpegs, type PromotionProduct, type PromotionPageSize } from '@/lib/size-check-promotion';
import { isGalleryShareCancelled, savePictureFile, savePicturesToGallery, saveSeparatePictureFiles } from '@/lib/product-picture-download';

type Picture = { blob: Blob; filename: string };

export default function SizeCheckPromotion({ products, filterKey }: { products: PromotionProduct[]; filterKey: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('Available now');
  const [pageSize, setPageSize] = useState<PromotionPageSize>(9);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [ready, setReady] = useState<{ key: string; files: Picture[] } | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const key = JSON.stringify([filterKey, products, title, pageSize]);
  const currentFiles = useMemo(() => ready?.key === key ? ready.files : [], [ready, key]);
  useEffect(() => {
    const urls = currentFiles.map(file => URL.createObjectURL(file.blob));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [currentFiles]);

  async function create() {
    setBusy(true); setReady(null); setProgress('Creating promotion JPEGs...');
    try {
      const files = await preparePromotionJpegs(products, title, pageSize, (done, total) => setProgress(`Creating JPEG ${done} / ${total}...`));
      setReady({ key, files });
      toast.success('Promotion JPEGs ready. Preview and download below.');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not create promotion JPEGs.'); }
    finally { setBusy(false); setProgress(''); }
  }
  function download(file: Picture) {
    void savePictureFile(file.blob, file.filename).catch(error => { if (!isGalleryShareCancelled(error)) toast.error(error instanceof Error ? error.message : 'Could not save JPEG. Please try again.'); });
  }

  async function saveToGallery() {
    setBusy(true);
    try {
      const result = await savePicturesToGallery(currentFiles);
      toast.success(result.shared
        ? (result.omitted ? `${result.count} JPEGs sent to the Gallery sheet — create fewer JPEGs to save the rest.` : 'On iPhone choose Save Image or Save Images, not Save to Files. On other phones choose Photos or Gallery.')
        : 'JPEGs downloaded. This browser has no Gallery sheet.');
    } catch (error) {
      if (!isGalleryShareCancelled(error)) toast.error(error instanceof Error ? error.message : 'Could not open the Gallery sheet. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <section className="mb-4 rounded-lg border border-primary/20 bg-card p-4" aria-label="Promotion JPEG designer">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-bold text-foreground">Promotion JPEG</h2>
          <p className="text-xs text-muted-foreground">Send filtered products together — pictures, names, prices & available sizes.</p>
        </div>
        <Button variant="outline" onClick={() => setOpen(!open)} aria-expanded={open}>
          <ImagePlus className="mr-2 h-4 w-4" />{open ? 'Close designer' : 'Design promotion JPEG'}
        </Button>
      </div>
      {open && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
            <label className="flex-1 space-y-1 text-sm font-medium">Promotion heading
              <input aria-label="Promotion heading" value={title} onChange={e => setTitle(e.target.value)} maxLength={100} className="block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground" />
            </label>
            <label className="space-y-1 text-sm font-medium">Products per JPEG
              <select aria-label="Products per JPEG" value={pageSize} onChange={e => setPageSize(Number(e.target.value) as PromotionPageSize)} className="block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground">
                <option value={9}>9 products — 3 columns</option>
                <option value={6}>6 products — 2 columns</option>
                <option value={3}>3 products — 3 columns</option>
              </select>
            </label>
            <Button disabled={busy || !products.length} onClick={() => void create()}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
              Create promotion JPEGs
            </Button>
          </div>
          <p className="text-xs text-muted-foreground" role="status">{progress || `${products.length} filtered products → ${Math.ceil(products.length / pageSize)} JPEG picture(s). Only products currently shown below are included.`}</p>
          {currentFiles.length > 0 && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => void saveSeparatePictureFiles(currentFiles).catch(error => { if (!isGalleryShareCancelled(error)) toast.error(error instanceof Error ? error.message : 'Could not save all JPEGs. Use the individual download buttons.'); })}>
                  <Download className="mr-2 h-4 w-4" />Download all JPEGs ({currentFiles.length})
                </Button>
                <Button variant="outline" onClick={() => void saveToGallery()}>
                  <ImagePlus className="mr-2 h-4 w-4" />Save JPEGs to Gallery
                </Button>
                <p className="text-xs text-muted-foreground">On iPhone, Download and Save JPEGs to Gallery open the sheet: choose Save Image / Save Images, not Save to Files (up to 20 per tap). Other devices download directly.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentFiles.map((file, index) => (
                  <div key={file.filename} className="min-w-0 rounded-lg border border-border p-2">
                    {previews[index] && <img src={previews[index]} alt={`Promotion JPEG preview ${index + 1}`} className="w-full h-auto rounded" />}
                    <Button variant="outline" className="mt-2 w-full" onClick={() => download(file)}><Download className="mr-2 h-4 w-4" />Download JPEG {index + 1}</Button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}