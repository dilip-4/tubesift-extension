// Rasterises the original SVG brand mark into the PNG sizes Chrome requires.
// Run with `npm run icons` after editing assets/brand/*.svg. Output is committed.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const large = readFileSync(join(root, 'assets', 'brand', 'icon.svg'), 'utf8');
const small = readFileSync(join(root, 'assets', 'brand', 'icon-small.svg'), 'utf8');

for (const size of [16, 32, 48, 128]) {
  // The pixel-aligned small mark stays crisp at toolbar sizes.
  const svg = size <= 32 ? small : large;
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(join(outDir, `${size}.png`), png);
  console.log(`icons/${size}.png (${png.length} bytes)`);
}
