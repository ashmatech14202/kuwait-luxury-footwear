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
  if (isAppleMobileDevice()) {
    if (pictures.length > GALLERY_SHARE_LIMIT) throw new Error('On iPhone, filter to 20 pictures or fewer, or save each picture separately. Choose Save Images in the sheet, not Save to Files.');
    await savePicturesToGallery(pictures);
    return;
  }
  for (const picture of pictures) downloadPictureBlob(picture.blob, picture.filename);
}

export async function savePictureFile(blob: Blob, filename: string) {
  if (isAppleMobileDevice() && blob.type.startsWith('image/')) {
    await savePicturesToGallery([{ blob, filename }]);
    return;
  }
  downloadPictureBlob(blob, filename);
}

export function isAppleMobileDevice(): boolean {
  return typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/i.test(navigator.userAgent || '')
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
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

export type GalleryPicture = { blob: Blob; filename: string };

function toGalleryFile(picture: GalleryPicture) {
  return new File([picture.blob], picture.filename, { type: picture.blob.type || 'image/jpeg' });
}

function canShareFiles(files: File[]) {
  return typeof navigator !== 'undefined'
    && typeof navigator.share === 'function'
    && typeof navigator.canShare === 'function'
    && navigator.canShare({ files });
}

/** True when this browser can hand pictures to the phone's Photos/Gallery app. */
export function canSaveToGallery(): boolean {
  try {
    return canShareFiles([new File([new Blob(['probe'], { type: 'image/png' })], 'probe.png', { type: 'image/png' })]);
  } catch {
    return false;
  }
}

/** Phones reject share sheets carrying too many files at once, so one tap saves at most this many. */
export const GALLERY_SHARE_LIMIT = 20;

export type GallerySaveResult = { shared: boolean; count: number; omitted: number };

/**
 * Hands pictures to the phone so the customer can keep them in Photos/Gallery.
 * Falls back to a plain download when the browser has no Gallery sheet.
 */
export async function savePicturesToGallery(pictures: GalleryPicture[]): Promise<GallerySaveResult> {
  if (!pictures.length) throw new Error('No pictures to save.');
  const batch = pictures.slice(0, GALLERY_SHARE_LIMIT);
  const files = batch.map(toGalleryFile);
  if (canShareFiles(files)) {
    await navigator.share({ files, title: 'SRK Collection pictures' });
    return { shared: true, count: batch.length, omitted: pictures.length - batch.length };
  }
  if (isAppleMobileDevice()) throw new Error('Photos saving is unavailable here. Open this page in Safari and tap again. Images have not been sent to Files.');
  for (const picture of pictures) downloadPictureBlob(picture.blob, picture.filename);
  return { shared: false, count: pictures.length, omitted: 0 };
}

export function isGalleryShareCancelled(error: unknown) {
  return error instanceof Error && error.name === 'AbortError';
}