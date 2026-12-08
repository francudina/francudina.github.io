// Keep the no-JavaScript HTML fallback identical to the shared footer component.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { footerMarkup } from '../assets/site-footer.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const skip = new Set(['.git','node_modules','.wrangler','generated_images','previews','docs']);
let count = 0;
async function sync(directory) {
  for(const entry of await readdir(directory,{withFileTypes:true})) {
    if(skip.has(entry.name)) continue;
    const path = join(directory,entry.name);
    if(entry.isDirectory()) { await sync(path); continue; }
    if(!entry.name.endsWith('.html')) continue;
    const source = await readFile(path,'utf8');
    if(!/<footer\b[^>]*class="footer"/.test(source)) continue;
    const updated = source.replace(/<footer\b[^>]*class="footer"[^>]*>[\s\S]*?<\/footer>/,footerMarkup);
    if(updated !== source) await writeFile(path,updated);
    count++;
  }
}
await sync(root);
console.log(`Synced shared footer on ${count} pages.`);
