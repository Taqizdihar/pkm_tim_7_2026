import {test,expect} from '@playwright/test';

test('schedule readiness distinguishes the schema from published care profiles', async ({page})=>{
  const ready={status:'ready',issues:[]};
  await page.route('**/api/v1/admin/**', route=>{
    const path=new URL(route.request().url()).pathname;
    const data=path.endsWith('/auth/me')?{id:'fixture',name:'Admin Uji',csrfToken:'fixture'}:
      path.endsWith('/settings')?{app_name:'Dewi Sri',welcome_message:''}:
      path.endsWith('/ai/status')?{enabled:false,externalMode:'off',localFallback:true,effectiveMode:'local',
        gemini:{configured:false,state:'not_configured',model:'fixture',keys:[]},
        rag:{configured:false,enabled:false,mode:'full_first',knowledgeBaseId:'kb_dewi_sri'}}:
      {planning:true,publishedCareProfiles:0,condition:ready,notifications:ready,push:ready};
    return route.fulfill({json:{success:true,data}});
  });
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:850});
    await page.goto('/admin/settings');
    const panel=page.getByRole('region',{name:'Kesiapan jadwal dan pengingat'});
    await panel.getByRole('button',{name:'Periksa kesiapan basis data'}).press('Enter');
    await expect(panel.getByText('Skema standar perawatan · Siap',{exact:true})).toBeVisible();
    await expect(panel.getByText('Belum ada standar perawatan terbit.',{exact:true})).toBeVisible();
    await expect(panel.getByText('Kondisi dan jadwal · Siap',{exact:true})).toBeVisible();
  }
});

test('CMS AI diagnostics stays read-only until an explicit quota-consuming test',async({page})=>{
  const calls:string[]=[];
  const status={enabled:true,effectiveMode:'full_first',localFallback:true,externalMode:'demo',
    gemini:{configured:true,state:'not_tested',model:'gemini-3.5-flash-lite',keys:[{slot:'primary',state:'ready'},{slot:'fallback',state:'ready'}]},
    rag:{configured:true,enabled:true,mode:'full_first',knowledgeBaseId:'kb_dewi_sri',full:{circuit:{state:'open'}},
      retrieval:{circuit:{state:'closed'}},cache:{enabled:true,entries:1,maxEntries:200,hits:3,misses:1,evictions:0,ttlSeconds:300}},
    lastTests:{} as Record<string,unknown>};
  await page.route('**/api/v1/admin/**',route=>{
    const p=new URL(route.request().url()).pathname;
    if(p.endsWith('/auth/me'))return route.fulfill({json:{success:true,data:{id:'9',name:'Fixture',csrfToken:'fixture'}}});
    if(p.endsWith('/settings'))return route.fulfill({json:{success:true,data:{app_name:'Dewi Sri',welcome_message:''}}});
    if(p.endsWith('/ai/test')){
      const {target}=route.request().postDataJSON();
      calls.push(target);
      status.lastTests[target]={state:target==='full'?'circuit_open':'verified',at:'2026-12-03T00:00:00Z',latencyMs:123};
      return route.fulfill({json:{success:true,data:status.lastTests[target]}});
    }
    if(p.endsWith('/ai/status'))return route.fulfill({json:{success:true,data:status}});
    throw Error(p);
  });
  for(const width of [320,360,390,430,768,1024,1440]){
    await page.setViewportSize({width,height:900});await page.goto('/admin/settings');
    await expect(page.getByRole('heading',{name:'Integrasi AI & RAG',exact:true})).toBeVisible();
    await expect(page.getByText('kb_dewi_sri',{exact:true})).toBeVisible();
    expect(calls).toEqual([]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  for(const name of ['Uji Full RAG','Uji Retrieval Aiones','Uji Hybrid RAG','Uji Gemini']){
    await page.getByRole('button',{name,exact:true}).press('Enter');
    await expect(page.getByRole('button',{name,exact:true})).toBeEnabled();
  }
  await expect(page.getByText(/Uji terakhir panggilan ditunda/)).toBeVisible();
  await expect(page.getByText(/Uji terakhir berhasil diuji/)).toHaveCount(3);
  expect(calls).toEqual(['full','retrieval','hybrid','gemini']);
  await page.screenshot({path:'.artifacts/tanya-tani-review/cms-ai-1440.png',fullPage:true});
});
