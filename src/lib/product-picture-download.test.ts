import { afterEach, describe, expect, it, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import JSZip from 'jszip';
import { canSaveToGallery, prepareProductPicture, prepareProductPictures, prepareSeparateProductPictures, savePicturesToGallery, saveSeparatePictureFiles, savePictureFile } from './product-picture-download';

const rows = [
  { id: 'one', name: 'Same shoe', image: 'https://pictures.test/one.png', availableSizes: ['38'] },
  { id: 'two', name: 'Same shoe', image: 'https://pictures.test/two.png', availableSizes: ['40'] },
];
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('product picture downloads', () => {
  it('opens the iPhone Photos sheet for individual images and promotion JPEGs instead of downloading to Files', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { userAgent: 'iPhone', canShare: () => true, share });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await savePictureFile(new Blob(['jpeg'], { type: 'image/jpeg' }), 'promotion.jpg');
    expect(share.mock.calls[0][0].files[0].name).toBe('promotion.jpg');
    expect(click).not.toHaveBeenCalled();
  });

  it('hands separate iPhone pictures together to Photos without file downloads', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { userAgent: 'iPhone', canShare: () => true, share });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await saveSeparatePictureFiles(rows.map(row => ({ blob: new Blob(['png'], { type: 'image/png' }), filename: `${row.id}.png` })));
    expect(share.mock.calls[0][0].files.map((file: File) => file.name)).toEqual(['one.png', 'two.png']);
    expect(click).not.toHaveBeenCalled();
  });

  it('never falls back to Files when iPhone Photos sharing is unavailable or cancelled', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('navigator', { userAgent: 'iPhone' });
    const blob = new Blob(['jpeg'], { type: 'image/jpeg' });
    await expect(savePictureFile(blob, 'one.jpg')).rejects.toThrow('Images have not been sent to Files');
    vi.stubGlobal('navigator', { userAgent: 'iPhone', canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError')) });
    await expect(savePictureFile(blob, 'one.jpg')).rejects.toMatchObject({ name: 'AbortError' });
    expect(click).not.toHaveBeenCalled();
  });

  it('does not silently omit iPhone pictures beyond the per-tap limit', async () => {
    const share = vi.fn();
    vi.stubGlobal('navigator', { userAgent: 'iPhone', canShare: () => true, share });
    await expect(saveSeparatePictureFiles(Array.from({ length: 21 }, () => ({ blob: new Blob(['jpeg'], { type: 'image/jpeg' }), filename: 'one.jpg' })))).rejects.toThrow('20 pictures or fewer');
    expect(share).not.toHaveBeenCalled();
  });

  it('keeps ZIPs as direct downloads on iPhone', async () => {
    vi.useFakeTimers();
    const share = vi.fn();
    vi.stubGlobal('navigator', { userAgent: 'iPhone', canShare: () => true, share });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:zip', revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await savePictureFile(new Blob(['zip'], { type: 'application/zip' }), 'pictures.zip');
    expect(click).toHaveBeenCalledOnce();
    expect(share).not.toHaveBeenCalled();
  });

  it('prepares separate original images only for filtered products without creating a ZIP', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new NodeBlob(['picture'], { type: 'image/png' }) }));
    const pictures = await prepareSeparateProductPictures([rows[1]]);
    expect(pictures.map(picture => picture.filename)).toEqual(['Same-shoe-two.png']);
    expect(pictures[0].blob.type).toBe('image/png');
    expect(fetch).toHaveBeenCalledExactlyOnceWith(rows[1].image);
  });

  it('downloads every separate picture directly even on phones supporting sharing', async () => {
    vi.useFakeTimers();
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('navigator', { canShare: () => true, share });
    vi.stubGlobal('URL', { createObjectURL: vi.fn().mockReturnValue('blob:picture'), revokeObjectURL: vi.fn() });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { names.push(this.download); });
    await saveSeparatePictureFiles(rows.map(row => ({ blob: new Blob(['picture'], { type: 'image/png' }), filename: `${row.id}.png` })));
    expect(share).not.toHaveBeenCalled();
    expect(names).toEqual(['one.png', 'two.png']);
  });

  it('downloads an individual picture or promotion JPEG without opening the share menu', async () => {
    vi.useFakeTimers();
    const share = vi.fn();
    vi.stubGlobal('navigator', { canShare: () => true, share });
    vi.stubGlobal('URL', { createObjectURL: vi.fn().mockReturnValue('blob:jpeg'), revokeObjectURL: vi.fn() });
    const links: Array<{ name: string; href: string }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { links.push({ name: this.download, href: this.href }); });
    await savePictureFile(new Blob(['jpeg'], { type: 'image/jpeg' }), 'promotion.jpg');
    expect(share).not.toHaveBeenCalled();
    expect(links).toEqual([{ name: 'promotion.jpg', href: 'blob:jpeg' }]);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:jpeg');
  });
  it('fetches only the filtered rows and keeps same-name products as separate pictures', async () => {
    vi.stubGlobal('Blob', NodeBlob);
    const fetchMock = vi.fn().mockImplementation(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await prepareProductPictures(rows);
    const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(['Same-shoe-one.png', 'Same-shoe-two.png']);
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual(rows.map(row => row.image));
    fetchMock.mockClear();
    const filtered = await prepareProductPictures([rows[1]]);
    const filteredZip = await JSZip.loadAsync(await filtered.blob.arrayBuffer());
    expect(Object.keys(filteredZip.files)).toEqual(['Same-shoe-two.png']);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(rows[1].image);
  });

  it('prepares one original image without including other products', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new NodeBlob(['picture'], { type: 'image/jpeg' }) }));
    const result = await prepareProductPicture(rows[0]);
    expect(result.filename).toBe('Same-shoe-one.jpg');
    expect(await result.blob.text()).toBe('picture');
  });

  it('rejects unavailable images rather than silently producing an incomplete archive', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('missing', { status: 404 })));
    await expect(prepareProductPictures(rows)).rejects.toThrow('Could not download');
  });

  it('hands every prepared picture to the phone Gallery sheet when the browser supports it', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { canShare: (data: { files?: File[] }) => !!data.files?.length, share });
    const result = await savePicturesToGallery([
      { blob: new Blob(['one'], { type: 'image/png' }), filename: 'one.png' },
      { blob: new Blob(['two'], { type: 'image/jpeg' }), filename: 'two.jpg' },
    ]);
    expect(result).toEqual({ shared: true, count: 2, omitted: 0 });
    expect(share).toHaveBeenCalledOnce();
    const [payload] = share.mock.calls[0] as [{ files: File[] }];
    expect(payload.files.map(file => [file.name, file.type])).toEqual([['one.png', 'image/png'], ['two.jpg', 'image/jpeg']]);
  });

  it('sends at most twenty pictures to the Gallery sheet in one tap and reports the rest', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { canShare: (data: { files?: File[] }) => !!data.files?.length, share });
    const pictures = Array.from({ length: 25 }, (_, index) => ({ blob: new Blob([`p${index}`], { type: 'image/jpeg' }), filename: `p${index}.jpg` }));
    const result = await savePicturesToGallery(pictures);
    expect(result).toEqual({ shared: true, count: 20, omitted: 5 });
    const [payload] = share.mock.calls[0] as [{ files: File[] }];
    expect(payload.files).toHaveLength(20);
    expect(payload.files[19].name).toBe('p19.jpg');
  });

  it('downloads pictures directly when the browser has no Gallery sheet', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('URL', { createObjectURL: vi.fn().mockReturnValue('blob:picture'), revokeObjectURL: vi.fn() });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { names.push(this.download); });
    const result = await savePicturesToGallery([{ blob: new Blob(['one'], { type: 'image/png' }), filename: 'one.png' }]);
    expect(result).toEqual({ shared: false, count: 1, omitted: 0 });
    expect(names).toEqual(['one.png']);
  });

  it('reports the Gallery sheet as unavailable when the browser cannot share files', () => {
    vi.stubGlobal('navigator', {});
    expect(canSaveToGallery()).toBe(false);
  });
});