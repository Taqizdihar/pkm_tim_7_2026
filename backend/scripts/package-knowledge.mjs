import { cp, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const source = fileURLToPath(new URL('../knowledge/', import.meta.url));
const destination = fileURLToPath(new URL('../dist/knowledge/', import.meta.url));
const manifest = JSON.parse(await readFile(resolve(source, 'manifest.json'), 'utf8'));
await mkdir(resolve(destination, 'documents/v1'), {recursive:true});
for (const {file} of manifest.documents) {
  if (typeof file !== 'string' || !/^KB-[A-Z0-9]+_[a-z0-9_]+_v1\.0\.txt$/i.test(file)) {
    throw new Error('Invalid packaged knowledge filename');
  }
  await cp(resolve(source,'documents/v1',file),resolve(destination,'documents/v1',file));
}
await cp(resolve(source,'manifest.json'),resolve(destination,'manifest.json'));
console.log(`Packaged ${manifest.documents.length} knowledge documents.`);
