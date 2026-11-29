import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Cultivation,MemberBootstrap} from '../api/memberTypes.ts';
import {createCareReactionTracker} from '../features/pets/careAnimation.ts';

const hen: Cultivation = {
  id:'hen-a', nickname:'Kandang Belakang', petMode:'group', quantity:12, locationLabel:'',
  visualState:'sick', metrics:{stat1:15,stat2:40,stat3:40}, ownershipConfirmed:true, status:'active',
  startedAt:'2026-11-01T00:00:00Z', archivedAt:null, archiveReason:null,
  species:{id:'1',slug:'petelur',name:'Ayam Petelur',type:'kuning',categoryName:'Ayam',status:'published',
    images:{normal:'/assets/generated/ayam-petelur.webp'},careActions:[],guides:[]},
};
const response = (pet = hen, extra: Partial<NonNullable<MemberBootstrap['careResult']>> = {}) => ({
  cultivations:[pet],
  careResult:{batchId:null,affectedPetCount:1,representedQuantity:12,updatedCultivationIds:[pet.id],actionCode:'beri_minum',...extra},
}) as MemberBootstrap;

test('care feedback uses the confirmed semantic action and latest eligible cultivation exactly once', () => {
  const takeReaction = createCareReactionTracker();
  const result = response();
  assert.deepEqual(takeReaction(result,'request-1',hen.id,1), {
    pet:hen, event:{id:'request-1',action:'beri_minum',priority:2,cueLimit:1},
  });
  assert.equal(takeReaction(result,'request-1',hen.id),undefined);
  assert.equal(takeReaction(result,'request-2','unrelated'),undefined);
  assert.equal(takeReaction(result,'request-2',hen.id),undefined);
  assert.equal(takeReaction(response(hen,{alreadyCompleted:true}),'request-3',hen.id),undefined);
  assert.equal(takeReaction(response(hen,{actionCode:undefined}),'request-4',hen.id),undefined);
});

test('care results do not animate an incompatible catalog image, an archive or an unconfirmed Pet', () => {
  const takeReaction = createCareReactionTracker();
  const unavailable: Cultivation[] = [
    {...hen,ownershipConfirmed:false},
    {...hen,status:'archived'},
    {...hen,species:{...hen.species,images:{normal:'/uploads/catalog/replaced.webp'}}},
    {...hen,species:{...hen.species,slug:'ayam-lain'}},
  ];
  for (const [index,pet] of unavailable.entries()) {
    assert.equal(takeReaction(response(pet),`request-${index}`,pet.id),undefined);
  }
});
