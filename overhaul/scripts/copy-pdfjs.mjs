// Copies PDF.js's browser files into public/pdfjs so the reader can load them
// as plain static files. Loading them through the Next.js bundler breaks the
// PDF.js worker, so they are served as-is. Runs after every npm install.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules', 'pdfjs-dist', 'legacy', 'build');
const fonts = join(root, 'node_modules', 'pdfjs-dist', 'standard_fonts');
const target = join(root, 'public', 'pdfjs');

if (!existsSync(source)) {
  console.warn('copy-pdfjs: pdfjs-dist is not installed, skipping');
  process.exit(0);
}

mkdirSync(target, { recursive: true });
for (const file of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
  cpSync(join(source, file), join(target, file));
}
cpSync(fonts, join(target, 'standard_fonts'), { recursive: true });
console.log('copy-pdfjs: copied PDF.js to public/pdfjs');
