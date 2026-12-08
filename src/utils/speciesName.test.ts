import assert from 'node:assert/strict';
import {test} from 'node:test';
import {speciesDisplayName} from '../../backend/src/modules/catalog/species-name.ts';

test('uses the catalog spelling correction only for Kangkung',()=>{
  assert.equal(speciesDisplayName('kangkung',' Kangkun '),'Kangkung');
  assert.equal(speciesDisplayName('kangkung','Kangkung darat'),'Kangkung darat');
  assert.equal(speciesDisplayName('jenis-baru','Kangkun'),'Kangkun');
});
