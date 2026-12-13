import JSZip from 'jszip';
import type { SizeCheckRow } from './size-check';

export async function prepareProductPicture(row: SizeCheckRow) {
  const response = await fetch(row.image);
  if (!response.ok) throw new Error(`Could not download ${row.name}. Please try again.`);
  const blob = await response.blob();
  if (!blob.size || !blob.type.startsWith('image/')) {
    throw new Error(`The picture for ${row.name} is unavailable.`);
  }
  const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif', 'image/svg+xml': 'svg' } as Record<string, string>)[blob.type] || 'img';
  const name = row.name.replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(0, 80) || 'product';
  return { blob, filename: `${name}-${row.id}.${extension}` };
}

export async function prepareSeparateProductPictures(rows: SizeCheckRow[], onProgress: (done: number) => void = () => {}) {
  if (!rows.length) throw new Error('No product pictures to download.');
  const files: Awaited<ReturnType<typeof prepareProductPicture>>[] = [];
  // Small batches avoid launching hundreds of simultaneous image requests.
  let done = 0;
  for (let index = 0; index < rows.length; index += 4) {
    const pictures = await Promise.all(rows.slice(index, index + 4).map(prepareProductPicture));
    files.push(...pictures);
    done += pictures.length;
    onProgress(done);
  }
  return files;
}

export async function prepareProductPictures(rows: SizeCheckRow[], onProgress: (done: number) => void = () => {}) {
  const pictures = await prepareSeparateProductPictures(rows, onProgress);
  const zip = new JSZip();
  for (const picture of pictures) zip.file(picture.filename, await picture.blob.arrayBuffer());
  const bytes = await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' });
  return { blob: new Blob([bytes], { type: 'application/zip' }), filename: `size-check-${rows.length}-pictures.zip` };
}

export async function saveSeparatePictureFiles(pictures: Array<{ blob: Blob; filename: string }>) {
  const files = pictures.map(picture => new File([picture.blob], picture.filename, { type: picture.blob.type }));
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try { await navigator.share({ files, title: 'Product pictures' }); return; }
    catch (error) { if ((error as DOMException).name === 'AbortError') return; }
  }
  for (const picture of pictures) downloadPictureBlob(picture.blob, picture.filename);
}

export async function savePictureFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (error) { if ((error as DOMException).name === 'AbortError') return; }
  }
  downloadPictureBlob(blob, filename);
}

function downloadPictureBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}