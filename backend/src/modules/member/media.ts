import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { processImage } from '../admin/media.js';
import sharp from 'sharp';
import { rows, type DB } from './shared.js';
import { HttpError } from '../../utils/http.js';
import { maxPrivatePhotoBytes, validCdnFileId, type PhotoCdn } from '../../integrations/cdn/client.js';

const mediaPrefix = '/api/v1/member/media/';
const filenamePattern = /^[a-f0-9-]{36}\.webp$/;
const cdnMarker = 'cdn:v1:';
const notFound = () => new HttpError(404, 'Foto tidak ditemukan.');
const unavailable = () => new HttpError(503, 'Penyimpanan foto sedang tidak tersedia. Coba lagi nanti.', 'PHOTO_STORAGE_UNAVAILABLE');

export function privateMediaFilename(storagePath: string) {
  const filename = storagePath.slice(mediaPrefix.length);
  return storagePath.startsWith(mediaPrefix) && filenamePattern.test(filename) ? filename : undefined;
}

export function isCdnPhoto(originalName?: string) {
  return originalName?.startsWith('cdn:') === true;
}

export async function stageCdnPhoto(cdn: PhotoCdn, filename: string, bytes: Buffer) {
  if (bytes.length > maxPrivatePhotoBytes) throw unavailable();
  const key = randomBytes(32);
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(filename));
  const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
  const sealed = Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]);
  const fileId = await cdn.put(filename.replace(/\.webp$/, '.bin'), sealed);
  // Private rows used original_name for the generated filename. CDN rows use it for a server-only locator.
  return {
    originalName: cdnMarker + fileId + ':' + key.toString('base64url'),
    discard: () => cdn.discard(fileId),
  };
}

async function stageLocalPhoto(root: string, filename: string, bytes: Buffer) {
  const directory = path.join(root, 'private');
  await mkdir(directory, {recursive:true});
  const target = path.join(directory, filename);
  await writeFile(target, bytes, {flag:'wx'});
  return {originalName:filename, discard:() => unlink(target)};
}

export async function stagePrivateImage(root: string, buffer: Buffer, cdn?: PhotoCdn) {
  const image = await processImage(buffer);
  const filename = `${randomUUID()}.webp`;
  const staged = cdn ? await stageCdnPhoto(cdn, filename, image.data) : await stageLocalPhoto(root, filename, image.data);
  return {...staged, storagePath:mediaPrefix + filename, bytes:image.data.length, width:image.info.width, height:image.info.height};
}

export async function recordPrivateImage(
  db: PoolConnection, user: string, image: Awaited<ReturnType<typeof stagePrivateImage>>, purpose: 'Foto profil' | 'Foto konsultasi',
) {
  const [result] = await db.execute<ResultSetHeader>(`INSERT INTO media_assets
    (storage_path,original_name,mime_type,size_bytes,width_px,height_px,visibility,uploaded_by,alt_text)
    VALUES (?,?,'image/webp',?,?,?,'private',?,?)`,
  [image.storagePath,image.originalName,image.bytes,image.width,image.height,user,purpose]);
  return String(result.insertId);
}

export async function discardUnrecordedPhoto(db: DB, storagePath: string, staged: { originalName: string; discard: () => Promise<void> }) {
  try {
    const [saved] = await rows(db, 'SELECT 1 FROM media_assets WHERE storage_path=? AND original_name=? FOR SHARE',
      [storagePath, staged.originalName]);
    if (!saved) await staged.discard();
  } catch { /* Preserve the object when the database write outcome cannot be confirmed. */ }
}

export async function readPrivatePhoto(root: string, filename: string, originalName?: string, cdn?: PhotoCdn) {
  if (!filenamePattern.test(filename)) throw notFound();
  if (!isCdnPhoto(originalName)) {
    try {
      const base = await realpath(path.resolve(root, 'private'));
      const target = await realpath(path.join(base, filename));
      if (path.dirname(target) !== base) throw notFound();
      return await readFile(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw notFound();
      throw error;
    }
  }
  if (!cdn || !originalName?.startsWith(cdnMarker)) throw unavailable();
  const [fileId, key, extra] = originalName.slice(cdnMarker.length).split(':');
  if (!validCdnFileId(fileId) || !/^[A-Za-z0-9_-]{43}$/.test(key ?? '') || extra !== undefined) throw unavailable();
  try {
    const sealed = await cdn.get(fileId);
    if (sealed.length <= 28 || sealed.length > maxPrivatePhotoBytes + 28) throw unavailable();
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), sealed.subarray(0,12));
    decipher.setAAD(Buffer.from(filename));
    decipher.setAuthTag(sealed.subarray(12,28));
    return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
  } catch { throw unavailable(); }
}

export async function consultationImage(db:DB,root:string,user:string,mediaId:string,conversationId:string,read:boolean,cdn?:PhotoCdn) {
  const asset=(await rows(db,`SELECT a.storage_path,a.mime_type,a.original_name FROM media_assets a WHERE a.id=? AND a.uploaded_by=? AND a.visibility='private'
    AND (a.alt_text='Foto konsultasi' OR EXISTS(SELECT 1 FROM chat_messages m WHERE m.media_asset_id=a.id AND m.conversation_id=?))
    AND NOT EXISTS(SELECT 1 FROM users u WHERE u.avatar_url=a.storage_path)`,[mediaId,user,conversationId]))[0];
  const filename = asset && privateMediaFilename(asset.storage_path);
  if(!filename||asset.mime_type!=='image/webp')throw new HttpError(404,'Foto konsultasi tidak ditemukan.');
  if(!read)return undefined;
  try {
    const data=await readPrivatePhoto(root,filename,asset.original_name,cdn);
    if(data.length>maxPrivatePhotoBytes)throw Error();
    const meta=await sharp(data,{limitInputPixels:16000000}).metadata();
    if(meta.format!=='webp'||!meta.width||!meta.height||meta.width>1600||meta.height>1600||(meta.pages||1)>1)throw Error();
    return {data,mimeType:'image/webp' as const};
  } catch (error) {
    if(error instanceof HttpError && error.status === 503) throw error;
    throw new HttpError(422,'Foto tidak dapat dibaca. Pilih dan unggah ulang foto.');
  }
}
