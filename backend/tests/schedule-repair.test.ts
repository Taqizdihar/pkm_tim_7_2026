import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const sql = (name: string) => readFileSync(new URL('../../docs/database/'+name, import.meta.url),'utf8').replaceAll('\r','');
const tables = ['cultivation_condition_tracking','care_schedule_revisions','care_schedule_occurrences','member_notifications',
  'member_push_subscriptions','member_push_deliveries'];

test('compatibility repair archives all six related tables in one statement and retains strict preflights',()=>{
  const step=sql('10E_01_archive_legacy_schedule.sql');
  assert.equal(step.match(/RENAME TABLE/g)?.length,1);
  for(const name of tables){
    assert.ok(step.includes(`EXISTS (SELECT 1 FROM ${name})`));
    assert.ok(step.includes(`${name} TO legacy_10e_${name}`));
  }
  assert.match(step,/TABLE_SCHEMA<>DATABASE\(\)/);
  assert.doesNotMatch(step,/FOREIGN_KEY_CHECKS|DROP TABLE|TRUNCATE|INSERT INTO/i);
});

test('compatibility install uses the exact canonical definitions except the two delivery foreign key names',()=>{
  const definitions=(text:string)=>[...text.matchAll(/^\s*(CREATE TABLE IF NOT EXISTS [\s\S]*?;)\s*$/gm)]
    .map(match=>match[1].split('\n').map(line=>line.trim()).join('\n'));
  const installed=definitions(sql('10E_02_install_canonical_schedule.sql'));
  const canonical=definitions(['09c_condition_engine_ddl.sql','09d_member_notifications_ddl.sql','09g_web_push_ddl.sql'].map(sql).join('\n'));
  assert.equal(installed.length,tables.length);
  assert.deepEqual(installed.map(table=>table.replace(/(fk_mpd_(?:notification|subscription))_10e/g,'$1')),canonical);
  assert.doesNotMatch(sql('10E_02_install_canonical_schedule.sql'),/FOREIGN_KEY_CHECKS|DROP TABLE|TRUNCATE|INSERT INTO/i);
});
