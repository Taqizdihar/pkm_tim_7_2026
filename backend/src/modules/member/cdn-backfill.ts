import type { Pool, ResultSetHeader } from 'mysql2/promise';
import type { PhotoCdn } from '../../integrations/cdn/client.js';
import { HttpError } from '../../utils/http.js';
import { discardUnrecordedPhoto, privateMediaFilename, readPrivatePhoto, stageCdnPhoto } from './media.js';
import { rows } from './shared.js';

export async function copyLegacyPrivatePhotos(pool: Pool, root: string, cdn: PhotoCdn) {
  let after = '0';
  let copied = 0;
  let missing = 0;
  for (;;) {
    const batch = await rows(pool, `SELECT a.id,a.storage_path,a.original_name FROM media_assets a
      WHERE a.id>? AND a.visibility='private' AND a.mime_type='image/webp' AND a.original_name NOT LIKE 'cdn:%'
        AND (EXISTS(SELECT 1 FROM users u WHERE u.id=a.uploaded_by AND u.avatar_url=a.storage_path)
          OR EXISTS(SELECT 1 FROM chat_messages m JOIN chat_conversations c ON c.id=m.conversation_id
            WHERE m.media_asset_id=a.id AND c.user_id=a.uploaded_by))
      ORDER BY a.id LIMIT 100`, [after]);
    if (!batch.length) return {copied, missing};
    for (const asset of batch) {
      after = String(asset.id);
      const filename = privateMediaFilename(asset.storage_path);
      if (!filename) { missing++; continue; }
      const bytes = await readPrivatePhoto(root, filename).catch((error: unknown) => {
        if (error instanceof HttpError && error.status === 404) return undefined;
        throw error;
      });
      if (!bytes) { missing++; continue; }
      const staged = await stageCdnPhoto(cdn, filename, bytes);
      const [result] = await pool.execute<ResultSetHeader>(`UPDATE media_assets SET original_name=?
        WHERE id=? AND original_name=? AND visibility='private'`, [staged.originalName, after, asset.original_name])
        .catch(async error => { await discardUnrecordedPhoto(pool, asset.storage_path, staged); throw error; });
      if (result.affectedRows) copied++;
      else await staged.discard();
    }
  }
}
