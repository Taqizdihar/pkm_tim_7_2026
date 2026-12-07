import assert from 'node:assert/strict';
import { createPhotoCdn } from '../src/integrations/cdn/client.js';

export function photoCdnFixture() {
  const objects = new Map<string, Buffer>();
  const deletes: string[] = [];
  const baseUrl = 'https://cdn.example.test/api/bridge';
  let serial = 0;
  const mode = {uploadStatus:201, viaMetadata:false, pendingViews:0};
  const cdn = createPhotoCdn({baseUrl, apiKey:'fixture-key', projectId:'fixture-project'}, async (input, init) => {
    const url = new URL(String(input));
    const key = new Headers(init?.headers).get('x-api-key');
    const id = url.pathname.split('/').at(-1)!;
    const stored = objects.get(id);
    if (url.hostname === 'drive.usercontent.google.com') {
      assert.equal(key, null);
      return stored ? new Response(new Uint8Array(stored), {headers:{'Content-Type':'application/octet-stream'}}) : new Response(null, {status:404});
    }
    assert.equal(url.origin, new URL(baseUrl).origin);
    assert.equal(key, 'fixture-key');
    if (init?.method === 'POST') {
      assert.equal(url.href, baseUrl + '/upload');
      assert.equal(init.redirect, 'error');
      assert.ok(init.body instanceof FormData);
      assert.equal(init.body.get('projectId'), 'fixture-project');
      assert.equal(init.body.get('projectName'), 'fixture-project/virtual-farm-private');
      const file = init.body.get('file');
      assert.ok(file instanceof File);
      assert.match(file.name, /^[a-f0-9-]{36}\.bin$/);
      assert.equal(file.type, 'application/octet-stream');
      if (mode.uploadStatus !== 201) return Response.json({}, {status:mode.uploadStatus});
      const fileId = 'fixture-' + ++serial;
      objects.set(fileId, Buffer.from(await file.arrayBuffer()));
      return Response.json({fileId, status:'processing'}, {status:201});
    }
    if (init?.method === 'DELETE') {
      assert.equal(url.href, `${baseUrl}/files/${id}`);
      objects.delete(id);
      deletes.push(id);
      return new Response(null, {status:204});
    }
    if (!stored) return new Response(null, {status:404});
    const urlToRead = 'https://drive.usercontent.google.com/' + id;
    if (url.pathname.startsWith('/api/bridge/files/')) {
      return Response.json(mode.viaMetadata ? {directUrl:urlToRead} : {status:'processing'});
    }
    if (mode.pendingViews > 0) {
      mode.pendingViews--;
      return new Response(null, {status:404});
    }
    if (mode.viaMetadata) return new Response('<p>Preview</p>', {headers:{'Content-Type':'text/html'}});
    return Response.redirect(urlToRead);
  });
  return {cdn, objects, deletes, mode};
}
