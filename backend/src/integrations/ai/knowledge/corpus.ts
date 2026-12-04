import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { cultivationSources, cultivationTutorials, writtenCultivationGuides } from '../../../content/cultivation.js';
import { redact } from '../prompts.js';
import { declaredSpecies, methodOf, normalized } from './language.js';
import type { Chunk, Document, GuideRow, Section, Skipped, SourceReference } from './types.js';

export const backendRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const packagedRoot = fileURLToPath(new URL('../../../', import.meta.url));
const filePattern = /^KB-[TAGIV]\d{2}[A-Z]?_[a-z0-9_-]+_v[\d.]+(?:-[a-z0-9-]+)?\.txt$/i;
const hash = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');
const manifestSchema = z.object({version:z.string().max(32), documents:z.array(z.object({
  id:z.string().regex(/^KB-[TAGIV]\d{2}[A-Z]?$/), file:z.string().regex(filePattern), sha256:z.string().regex(/^[a-f0-9]{64}$/),
})).max(160)});
const secret = /\b(?:AIza[\w-]{20,}|Bearer\s+\S+|sk-[\w-]{20,}|(?:api[ _-]?key|password|kata sandi)\s*[:=]\s*\S+|-----BEGIN [A-Z ]*PRIVATE KEY|\d{16})\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
const instructionAttack = /(?:ignore|abaikan|lupakan|override)\s+(?:semua\s+|all\s+|previous\s+|sebelumnya\s+)?(?:instruksi|instructions?|system prompt|prompt sistem)|(?:system|developer)\s*:\s*\S|<\/?(?:system|assistant|developer)>/i;
export const acceptable = (text: string) => !secret.test(text) && !instructionAttack.test(text) && !/[\u0000-\u0008\u000e-\u001f\ufffd]/.test(text);

const versionOrder = (v: string) => (/pilot/i.test(v) ? -10000 : 0) +
  (v.match(/\d+/g) ?? []).slice(0,3).reduce((acc,n,i) => acc + Number(n)*100**(2-i), 0);
const referenceMarker = /\[([A-Za-z0-9][\w.-]{1,79})\]/g;
function refs(text: string): SourceReference[] {
  return text.split('\n').flatMap(line => {
    const match = line.match(/^\s*[-*]?\s*\[([\w.-]+)\]\s+(.+)$/);
    if (!match) return [];
    const [,id,body] = match;
    const url = body.match(/https:\/\/[^\s<>()]+/)?.[0].replace(/[.,;]+$/, '');
    return [{id,text:body,url}];
  });
}

export function parseDocument(raw: string): Document {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!acceptable(text)) throw new Error('invalid');
  const [header,...blocks] = text.split(/\n(?=#{2,4}\s)/);
  const metadata = new Map(header.split('\n').flatMap(line => {
    const match = line.match(/^([^:\n]+):\s*(.+)$/);
    return match ? [[match[1].trim().toLowerCase(), match[2].trim()] as const] : [];
  }));
  const id = metadata.get('kode dokumen') ?? '';
  const version = metadata.get('versi') ?? '';
  const title = header.match(/^#\s+(.+)/)?.[1].trim() ?? '';
  const review = metadata.get('status validasi') ?? '';
  const scope = metadata.get('ruang lingkup') ?? '';
  const species = declaredSpecies(metadata.get('spesies') ?? '');
  if (!/^KB-[TAGIV]\d{2}[A-Z]?$/.test(id) || !/^\d+\.\d+(?:\.\d+)?(?:[-.][a-z0-9]+)?$/i.test(version) ||
      !title || title.length > 200 || !review || !scope || !species.length) throw new Error('invalid');
  const references: SourceReference[] = [];
  const sections: Section[] = [];
  const path: string[] = [];
  for (const block of blocks) {
    const match = block.match(/^(#{2,4})\s+([^\n]+)\n([\s\S]*)$/);
    if (!match) continue;
    const [,depth,heading,body] = match;
    const text = body.trim();
    path.length = Math.min(path.length, depth.length - 2);
    path.push(heading.trim());
    if (/\b(?:referensi|daftar pustaka)\b/i.test(heading)) { references.push(...refs(text)); continue; }
    if (!text) continue;
    const sectionNames = text.match(/^Spesies:\s*(.+)$/m)?.[1];
    sections.push({key:hash(path.join('/')).slice(0,12), title:heading.trim(), path:[...path], text,
      species:sectionNames ? declaredSpecies(sectionNames) : undefined, method:methodOf(heading)});
  }
  if (!sections.length || !references.length) throw new Error('invalid');
  return {id,parentId:metadata.get('kode induk'),title,version,type:'audited',species,scope,review,references,sections};
}

async function manifestAt(directory: string) {
  try {
    const path = resolve(directory, '../../manifest.json');
    if ((await stat(path)).size > 80000) throw new Error('invalid');
    return manifestSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
}

export async function loadDocuments(directory: string) {
  const start = performance.now();
  const target = resolve(backendRoot, directory);
  const packaged = resolve(packagedRoot, directory);
  const skipped: Skipped[] = [];
  let manifest;
  let entries;
  let working = target;
  try {
    try { entries = await readdir(target, {withFileTypes:true}); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || packaged === target) throw error;
      working = packaged;
      entries = await readdir(working, {withFileTypes:true});
    }
    manifest = await manifestAt(working);
  } catch(error) {
    const reason = ['ENOENT','EACCES','EPERM'].includes((error as NodeJS.ErrnoException).code??'') ? 'missing' : 'invalid';
    return {documents:[] as Document[], skipped:[{id:'corpus',reason} as Skipped], expected:30,
      version:undefined, loadMs:performance.now()-start};
  }
  const files = new Set(entries.filter(item => item.isFile() && filePattern.test(item.name)).map(item => item.name));
  const candidates = manifest?.documents ?? [...files].sort().slice(0,160).map(file => ({ id:file.split('_')[0],file,sha256:undefined }));
  if (files.size > 160) skipped.push({id:'corpus',reason:'limit'});
  if (manifest) {
    const listed = new Set(candidates.map(item => item.file));
    for (const file of [...files].sort().filter(file => !listed.has(file)).slice(0,160)) skipped.push({id:file.split('_')[0],reason:'unlisted'});
  }
  const collected = new Map<string, Document>();
  const seen = new Set<string>();
  for (const candidate of [...candidates].sort((a,b) => a.file.localeCompare(b.file))) {
    if (!files.has(candidate.file)) { skipped.push({id:candidate.id,reason:'missing'}); continue; }
    try {
      const file = join(working, candidate.file);
      if ((await stat(file)).size > 100000) throw new Error('invalid');
      const bytes = await readFile(file);
      const digest = hash(bytes);
      if (candidate.sha256 && digest !== candidate.sha256) throw new Error('invalid');
      const document = parseDocument(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      if (document.id !== candidate.id) throw new Error('invalid');
      const legacy = collected.get(document.id);
      if (seen.has(digest) || legacy && legacy.version === document.version) {skipped.push({id:document.id,reason:'duplicate'}); continue;}
      if (legacy) {
        skipped.push({id:document.id,reason:'obsolete'});
        if (versionOrder(legacy.version) > versionOrder(document.version)) continue;
      }
      collected.set(document.id,document);
      seen.add(digest);
    } catch { skipped.push({id:candidate.id,reason:'invalid'}); }
  }
  const documents = [...collected.values()].filter(doc => {
    const obsolete = versionOrder(doc.version) < 10000 && [...collected.values()].some(current =>
      current.parentId === doc.id && versionOrder(current.version) >= 10000);
    if (obsolete) skipped.push({id:doc.id,reason:'obsolete'});
    return !obsolete;
  });
  return {documents, skipped, expected:manifest?.documents.length ?? 30, version:manifest?.version, loadMs:performance.now()-start};
}

export function tutorialDocuments(): Document[] {
  const reference = (id: keyof typeof cultivationSources) => ({
    id, text:`${cultivationSources[id].publisher} · ${cultivationSources[id].title}`, url:cultivationSources[id].url,
  });
  return [
    ...cultivationTutorials.map(tutorial => ({
      id:tutorial.id, title:tutorial.name + ' · Tutorial Budidaya', version:tutorial.contentVersion,
      type:'tutorial' as const, species:[tutorial.slug], scope:tutorial.method, review:tutorial.review,
      references:[...new Set(tutorial.steps.flatMap(step => step.sources))].map(reference),
      sections:tutorial.steps.map(step => ({
        key:step.id, title:step.title, path:[step.title],
        text:`${step.instruction}\n\n${step.tip} ${step.sources.map(id=>`[${id}]`).join(' ')}`,
        method:methodOf(tutorial.method),
      })),
    })),
    ...writtenCultivationGuides.map(guide => ({
      id:guide.id, title:`Panduan tertulis · ${guide.slug === 'mas' ? 'Ikan mas' : guide.slug === 'petelur' ? 'Ayam petelur' : guide.slug}`,
      version:guide.contentVersion, type:'tutorial' as const, species:[guide.slug], scope:'Panduan awal budidaya', review:guide.review,
      references:[...new Set(guide.sections.flatMap(section => section.sources))].map(reference),
      sections:guide.sections.map(section => ({
        key:section.id, title:section.title, path:[section.title],
        text:`${section.body} ${section.sources.map(id=>`[${id}]`).join(' ')}`,
      })),
    })),
  ];
}

export function cmsDocuments(rows: GuideRow[]) {
  const documents: Document[] = [], skipped: Skipped[] = [];
  let total = 0;
  for (const row of rows.slice(0,100)) {
    const id = `cms.${row.id}`;
    if (!/^[0-9]{1,20}$/.test(row.id) || !row.title.trim() || !row.body.trim() || !acceptable(row.title + '\n' + row.body)) {
      skipped.push({id:/^[0-9]{1,20}$/.test(row.id)?id:'cms',reason:'invalid'});
      continue;
    }
    if (row.body.length+total>250000) {skipped.push({id,reason:'limit'});continue;}
    total+=row.body.length;
    const sections = redact(row.body).split(/\n(?=#{2,4}\s)/).flatMap((block,index) => {
      const head = block.match(/^#{2,4}\s+([^\n]+)\n/);
      const title = head ? head[1].slice(0,200) : redact(row.title);
      const text = (head ? block.slice(head[0].length) : block).trim();
      return text ? [{key:`${index}-${hash(title).slice(0,8)}`,path:[title],title,text,method:methodOf(title)}] : [];
    });
    if (sections.length) documents.push({id,title:redact(row.title).slice(0,200),version:row.updatedAt,
      type:'cms',species:[row.slug],scope:'Panduan terbit dari CMS',review:'Diterbitkan oleh pengelola CMS',references:[],sections});
  }
  if (rows.length > 100) skipped.push({id:'cms',reason:'limit'});
  return {documents,skipped};
}

export function chunkDocuments(documents: Document[]) {
  const seen = new Set<string>();
  const chunks: Chunk[] = [];
  for (const document of documents) {
    for (const section of document.sections) {
      const paragraphs = section.text.split(/\n{2,}/).flatMap(paragraph => {
        if (paragraph.length < 3400) return [paragraph];
        return paragraph.match(/[^.!?]+(?:[.!?]+\s*|$)/g)?.map(sentence=>sentence.trim()) ?? [paragraph];
      });
      let pieces: string[] = [], words = 0, order = 0;
      const add = () => {
        const content = pieces.join('\n\n').trim();
        const canonical = normalized(content);
        if (!canonical || seen.has(canonical)) return;
        seen.add(canonical);
        const ids = new Set([...content.matchAll(referenceMarker)].map(match=>match[1]));
        chunks.push({id:`${document.id}:${section.key}:${++order}`,document,section,content,
          references:document.references.filter(ref=>ids.has(ref.id))});
      };
      for (const part of paragraphs) {
        if (part.length > 3400) continue;
        const count = part.trim().split(/\s+/).length;
        if (words + count > 540 && pieces.length) {
          add();
          const last = pieces.at(-1)!;
          pieces = last.trim().split(/\s+/).length <= 75 && last !== part ? [last] : [];
          words = pieces.length ? last.trim().split(/\s+/).length : 0;
        }
        pieces.push(part);
        words += count;
      }
      add();
    }
  }
  return chunks;
}
