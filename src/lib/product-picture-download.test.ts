import { afterEach, describe, expect, it, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import JSZip from 'jszip';
import { prepareProductPicture, prepareProductPictures, prepareSeparateProductPictures, saveSeparatePictureFiles } from './product-picture-download';

const rows = [
  { id: 'one', name: 'Same shoe', image: 'https://pictures.test/one.png', availableSizes: ['38'] },
  { id: 'two', name: 'Same shoe', image: 'https://pictures.test/two.png', availableSizes: ['40'] },
];
afterEach(() => vi.unstubAllGlobals());

describe('product picture downloads', () => {
  it('prepares separate original images only for filtered products without creating a ZIP', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new NodeBlob(['picture'], { type: 'image/png' }) }));
    const pictures = await prepareSeparateProductPictures([rows[1]]);
    expect(pictures.map(picture => picture.filename)).toEqual(['Same-shoe-two.png']);
    expect(pictures[0].blob.type).toBe('image/png');
    expect(fetch).toHaveBeenCalledExactlyOnceWith(rows[1].image);
  });

  it('offers all separate pictures together on phones supporting file sharing', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('navigator', { canShare: () => true, share });
    await saveSeparatePictureFiles(rows.map(row => ({ blob: new Blob(['picture'], { type: 'image/png' }), filename: `${row.id}.png` })));
    expect(share).toHaveBeenCalledOnce();
    expect(share.mock.calls[0][0].files.map((file: File) => file.name)).toEqual(['one.png', 'two.png']);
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
});