/* Güvenlik (CSP): index.html'deki satır içi <script> bloklarının sha256 parmak izlerini CSP satırına yazar.
   Satır içi bir script değişince: `node tests/csp.js` (yazar) · `node tests/csp.js --check` (yalnızca kontrol, testY kullanır) */
const fs = require('fs'), crypto = require('crypto'), path = require('path');
const FILE = path.join(__dirname, '..', 'index.html');
function hashes(html){
  const out = []; const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(html))) out.push(`'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  return out;
}
function apply(html){
  return html.replace(/(<meta http-equiv="Content-Security-Policy" content="[^"]*?script-src 'self' )((?:'sha256-[^']+'|HASHES)\s*)+/, (a, pre) => pre + hashes(html).join(' ') + ' ');
}
if (require.main === module){
  const html = fs.readFileSync(FILE, 'utf8'), next = apply(html);
  if (process.argv.includes('--check')){ if (next !== html){ console.error('CSP parmak izleri eski: node tests/csp.js'); process.exit(1); } console.log('CSP güncel'); }
  else { fs.writeFileSync(FILE, next); console.log('CSP güncellendi:', hashes(next).length, 'satır içi script'); }
}
module.exports = {hashes, apply};
