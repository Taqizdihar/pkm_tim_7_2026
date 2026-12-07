import assert from 'node:assert/strict';
import {test} from 'node:test';
import {petNicknameLimit,suggestPetName} from '../features/pets/petNaming.ts';
import {speciesDisplayName} from '../../backend/src/modules/catalog/species-name.ts';

const kangkung={slug:'kangkung',name:'Kangkun',type:'tunas'} as const;
const pet=(nickname:string,petMode:'individual'|'group'='individual')=>({nickname,petMode,species:{
  slug:kangkung.slug,id:'1',name:'Kangkung',type:'tunas' as const,images:{},careActions:[],guides:[],
  categoryName:'Tanaman',status:'published',
}});

test('uses the catalog spelling correction only for Kangkung',()=>{
  assert.equal(speciesDisplayName('kangkung',' Kangkun '),'Kangkung');
  assert.equal(speciesDisplayName('kangkung','Kangkung darat'),'Kangkung darat');
  assert.equal(speciesDisplayName('jenis-baru','Kangkun'),'Kangkun');
  assert.equal(suggestPetName(kangkung,'individual',[]),'Kangkung 1');
  assert.equal(suggestPetName(kangkung,'group',[]),'Bedeng Kangkung 1');
  assert.equal(suggestPetName({slug:'lele',name:'Lele',type:'koki'},'group',[]),'Kolam Lele 1');
});

test('keeps earlier nicknames and avoids collisions independently for each representation',()=>{
  const pets=[pet('Kangkun 1'),pet('KANGKUNG 3'),pet('Bedeng samping rumah','group')];
  assert.equal(suggestPetName(kangkung,'individual',pets),'Kangkung 4');
  assert.equal(suggestPetName(kangkung,'group',pets),'Bedeng Kangkung 2');
  assert.deepEqual(pets.map(item=>item.nickname),['Kangkun 1','KANGKUNG 3','Bedeng samping rumah']);
});

test('a long species name still leaves room for the sequence number',()=>{
  const name=suggestPetName({...kangkung,name:'Tanaman '.repeat(17).trim()},'group',[]);
  assert.ok(name.endsWith(' 1'));
  assert.ok(name.length<=petNicknameLimit);
});
