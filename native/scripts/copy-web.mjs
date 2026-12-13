// Kökteki web uygulamasını (index.html + yardımcı dosyalar) native/www içine kopyalar.
// Web sürümü tek kaynak olarak kalır; native kabuk onu olduğu gibi paketler.
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const www = join(here, '..', 'www');
const files = ['index.html', 'manifest.webmanifest', 'sw.js', 'gal.png', 'icons'];

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
for (const f of files) {
  const src = join(root, f);
  if (!existsSync(src)) { if (f === 'index.html') throw new Error('index.html bulunamadı'); continue; }
  cpSync(src, join(www, f), { recursive: true });
}
console.log('www hazır:', files.filter(f => existsSync(join(www, f))).join(', '));
