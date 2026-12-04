import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mysql, { type Pool, type ResultSetHeader } from 'mysql2/promise';
import { createCatalogRepository } from '../src/modules/catalog/repository.js';

const schema=process.env.PHASE11B_TEST_SCHEMA;
test('published guide source excludes draft, archived and inactive category descendants in MySQL', {skip:!schema},async()=>{
  assert.match(schema!,/^dewi_sri_phase(?:9f|11b)_[a-z0-9_]+$/);
  const pool=mysql.createPool({host:'127.0.0.1',user:process.env.PHASE9C_TEST_USER??'root',
    password:process.env.PHASE9C_TEST_PASSWORD??'',port:Number(process.env.PHASE9C_TEST_PORT??3306),database:schema,
    supportBigNumbers:true,bigNumberStrings:true});
  const db=await pool.getConnection();
  const suffix=randomUUID().slice(0,8);
  try {
    await db.beginTransaction();
    const insert=async(sql:string,params:unknown[])=>String((await db.execute<ResultSetHeader>(sql,params))[0].insertId);
    const root=await insert('INSERT INTO cultivation_categories (name,slug,is_active) VALUES (?,?,1)',['KB test',`kb-root-${suffix}`]);
    const hidden=await insert('INSERT INTO cultivation_categories (name,slug,is_active) VALUES (?,?,0)',['KB inactive',`kb-hidden-${suffix}`]);
    const child=await insert('INSERT INTO cultivation_categories (name,slug,parent_id,is_active) VALUES (?,?,?,1)',
      ['KB descendant',`kb-child-${suffix}`,hidden]);
    const visible=await insert('INSERT INTO species (category_id,name,slug,status) VALUES (?,?,?,?)',[root,'Test visible',`kb-a-${suffix}`,'published']);
    const archived=await insert('INSERT INTO species (category_id,name,slug,status) VALUES (?,?,?,?)',[root,'Test archived',`kb-b-${suffix}`,'archived']);
    const inactive=await insert('INSERT INTO species (category_id,name,slug,status) VALUES (?,?,?,?)',[child,'Test inactive',`kb-c-${suffix}`,'published']);
    for(const [species,status] of [[visible,'published'],[visible,'draft'],[visible,'archived'],[archived,'published'],[inactive,'published']]) {
      await insert('INSERT INTO cultivation_guides (species_id,title,body_text,status) VALUES (?,?,?,?)',
        [species,`${suffix} ${species} ${status}`,'Isi contoh pengujian terpencil.',status]);
    }
    const catalog=createCatalogRepository(db as unknown as Pool);
    const found=(await catalog.knowledgeGuides()).filter(item=>item.title.startsWith(suffix));
    assert.deepEqual(found.map(item=>item.slug),[`kb-a-${suffix}`]);
    await db.execute("UPDATE cultivation_guides SET status='archived' WHERE species_id=?",[visible]);
    assert.equal((await catalog.knowledgeGuides()).filter(item=>item.title.startsWith(suffix)).length,0);
  } finally {await db.rollback();db.release();await pool.end();}
});
