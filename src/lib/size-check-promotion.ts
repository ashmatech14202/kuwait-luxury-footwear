import type { SizeCheckRow } from './size-check';
import { prepareProductPicture } from './product-picture-download';

export interface PromotionProduct extends SizeCheckRow { price: number }
export type PromotionPageSize = 3 | 6 | 9;

export function groupPromotionProducts(products: PromotionProduct[], pageSize: PromotionPageSize = 9) {
  if (![3, 6, 9].includes(pageSize)) throw new Error('Choose 3, 6 or 9 products per picture.');
  const pages: PromotionProduct[][] = [];
  for (let i = 0; i < products.length; i += pageSize) pages.push(products.slice(i, i + pageSize));
  return pages;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const char of Array.from(text)) {
    if (char === '\n' || (line && ctx.measureText(line + char).width > width)) {
      lines.push(line.trim());
      line = char === '\n' ? '' : char;
    } else line += char;
  }
  if (line) lines.push(line.trim());
  return lines.length ? lines : [''];
}

async function loadPicture(product: PromotionProduct) {
  const { blob } = await prepareProductPicture(product);
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  try { await image.decode(); return image; }
  finally { URL.revokeObjectURL(url); }
}

/** Render real catalog data, not an AI-generated approximation of names or prices. */
export async function preparePromotionJpegs(
  products: PromotionProduct[], title: string, pageSize: PromotionPageSize = 9,
  onProgress: (done: number, total: number) => void = () => {},
) {
  const pages = groupPromotionProducts(products, pageSize);
  if (!pages.length) throw new Error('No filtered products to include.');
  if (products.some(product => !Number.isFinite(product.price))) throw new Error('A product price is unavailable. Refresh Size Check and try again.');
  await document.fonts.ready;
  const files: Array<{ blob: Blob; filename: string }> = [];
  const batch = Date.now();
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const page = pages[pageIndex];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Your browser could not create a promotion picture.');
    const columns = pageSize === 6 ? 2 : 3;
    const margin = 36, gap = 18, cardWidth = (1080 - margin * 2 - gap * (columns - 1)) / columns;
    const textWidth = cardWidth - 32;
    ctx.font = '600 26px Inter, sans-serif';
    const names = page.map(product => wrapText(ctx, product.name, textWidth));
    ctx.font = '500 23px Inter, sans-serif';
    const sizes = page.map(product => wrapText(ctx, `Sizes: ${product.availableSizes.join(' · ')}`, textWidth));
    ctx.font = '700 40px Inter, sans-serif';
    const headings = wrapText(ctx, title.trim() || 'Available now', 1008);
    const headerHeight = 134 + headings.length * 48;
    const rowCount = Math.ceil(page.length / columns);
    const rowHeights = Array.from({ length: rowCount }, (_, row) => Math.max(...page.slice(row * columns, (row + 1) * columns).map((_, column) => {
      const index = row * columns + column;
      return 290 + names[index].length * 32 + sizes[index].length * 29;
    })));
    canvas.width = 1080;
    canvas.height = headerHeight + margin + rowHeights.reduce((a, b) => a + b, 0) + gap * (rowCount - 1) + 120;
    ctx.fillStyle = '#f3f6fc'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1254ef'; ctx.fillRect(0, 0, 1080, headerHeight);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 46px Oswald, sans-serif';
    ctx.fillText('SRK COLLECTION', margin, 62);
    ctx.font = '700 40px Inter, sans-serif';
    headings.forEach((line, index) => ctx.fillText(line, margin, 120 + index * 48));
    ctx.font = '500 21px Inter, sans-serif';
    ctx.fillText(`IN-STOCK COLLECTION  •  ${page.length} PRODUCTS  •  ${pageIndex + 1} / ${pages.length}`, margin, headerHeight - 24);
    let rowY = headerHeight + margin;
    for (let row = 0; row < rowCount; row++) {
      // Decode only one row at a time to keep phone memory usage bounded.
      const rowProducts = page.slice(row * columns, (row + 1) * columns);
      const images = await Promise.all(rowProducts.map(loadPicture));
      for (let column = 0; column < rowProducts.length; column++) {
        const index = row * columns + column, product = rowProducts[column], image = images[column];
        const x = margin + column * (cardWidth + gap);
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(x, rowY, cardWidth, rowHeights[row], 16); ctx.fill();
        const scale = Math.min((cardWidth - 24) / image.naturalWidth, 205 / image.naturalHeight);
        const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
        ctx.drawImage(image, x + (cardWidth - w) / 2, rowY + 12 + (205 - h) / 2, w, h);
        ctx.fillStyle = '#172033'; ctx.font = '600 26px Inter, sans-serif';
        names[index].forEach((line, lineIndex) => ctx.fillText(line, x + 16, rowY + 246 + lineIndex * 32));
        const priceY = rowY + 246 + names[index].length * 32 + 10;
        ctx.fillStyle = '#dc2626'; ctx.font = '800 34px Inter, sans-serif';
        ctx.fillText(`${product.price.toFixed(3)} KWD`, x + 16, priceY);
        ctx.fillStyle = '#1254ef'; ctx.font = '500 23px Inter, sans-serif';
        sizes[index].forEach((line, lineIndex) => ctx.fillText(line, x + 16, priceY + 37 + lineIndex * 29));
      }
      rowY += rowHeights[row] + gap;
    }
    ctx.fillStyle = '#172033'; ctx.font = '600 26px Inter, sans-serif';
    ctx.fillText('srkcollection.shop  |  WhatsApp +965 90993896', margin, canvas.height - 58);
    ctx.fillStyle = '#536079'; ctx.font = '400 19px Inter, sans-serif';
    ctx.fillText('Prices & sizes shown at creation. Availability may change.', margin, canvas.height - 25);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Could not create JPEG.')), 'image/jpeg', 0.92));
    files.push({ blob, filename: `srk-promotion-${batch}-${pageIndex + 1}.jpg` });
    canvas.width = 0; canvas.height = 0;
    onProgress(pageIndex + 1, pages.length);
  }
  return files;
}