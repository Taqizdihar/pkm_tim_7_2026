import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import mysql from '../../backend/node_modules/mysql2/promise.js';
import { provisioning } from '../../backend/dist/modules/admin/provision.js';

const origin = 'http://localhost:3000';
const staging = resolve('.artifacts/phase12a');
const root = resolve('docs/manual-book/screenshots');
const scopes = ['introduction','authentication','pet-management','schedules','cultivation-tutorials','tanya-tani','profile','administrator'];
for (const scope of scopes) await mkdir(resolve(root,scope),{recursive:true});
await mkdir(staging,{recursive:true});

const pool = mysql.createPool({host:'127.0.0.1',port:3319,user:'root',database:'dewi_sri_phase12a_manual'});
const suffix = randomUUID().slice(0,8);
const adminEmail = `pengelola-${suffix}@example.test`;
const memberName = 'Ibu Rina (contoh)';
const memberEmail = `rina-${suffix}@example.test`;
const password = randomUUID();
try {
  const health = await (await fetch(`${origin}/api/v1/health/database`)).json();
  assert.equal(health.success,true,'Run the isolated Phase 12A API on port 3001.');
  await provisioning(pool).create('Pengelola Demo',adminEmail,password);
} finally { await pool.end(); }

const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'msedge'});
const memberContext = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block',locale:'id-ID',timezoneId:'Asia/Jakarta'});
const adminContext = await browser.newContext({viewport:{width:1180,height:820},deviceScaleFactor:1.5,serviceWorkers:'block',locale:'id-ID',timezoneId:'Asia/Jakarta'});
const page = await memberContext.newPage();
const admin = await adminContext.newPage();
page.setDefaultTimeout(8500);
admin.setDefaultTimeout(8500);
const selection=process.env.MANUAL_CAPTURE_SECTIONS?.split(',');
const captureIndexPath=resolve('docs/manual-book/screenshot-index.json');
const captured = selection ? JSON.parse(await readFile(captureIndexPath,'utf8').catch(()=>readFile(resolve(staging,'capture-index.json'),'utf8'))).captured : {};
const errors = [];
const button = (target,name) => target.getByRole('button',{name,exact:typeof name==='string'});
const heading = (target,name) => target.getByRole('heading',{name,exact:typeof name==='string'});
const label = (target,name) => target.getByLabel(name,{exact:typeof name==='string'});
const combo = (target,name) => target.getByRole('combobox',{name,exact:true});
const tour = (target,id) => target.locator(`[data-tour="${id}"]`);
const dialog = target => target.getByRole('dialog').last();
const goto = async (target,path) => target.goto(`${origin}${path}`,{waitUntil:'domcontentloaded'});
const screen = (target,id) => goto(target,`/?screen=${id}`);
const openPet = (target,name) => button(target,new RegExp(name)).first().click();

async function api(context,path,method='GET',data,token) {
  const result = await context.request.fetch(`${origin}/api/v1${path}`,{method,data,headers:{Origin:origin,...(token?{'X-CSRF-Token':token}:{})}});
  const envelope = await result.json();
  assert.equal(envelope.success,true,`${method} ${path}: ${envelope.error?.code ?? result.status()}`);
  return envelope.data;
}

async function shot(target,section,name,anchor,marks=[],description='') {
  if (anchor) await anchor.first().scrollIntoViewIfNeeded();
  await target.evaluate(async()=>{await document.fonts.ready;});
  // Only let visible content supply callout coordinates. A second crop can capture scrolled content.
  const positions = [];
  for (const [number,locator] of marks) {
    const rect=await locator.first().boundingBox({timeout:2500}).catch(()=>null);
    const {width,height}=target.viewportSize();
    if (rect && rect.y>=0 && rect.y+rect.height<=height && rect.x>=0 && rect.x+rect.width<=width) {
      positions.push({number,x:rect.x/width,y:rect.y/height,w:rect.width/width,h:rect.height/height});
    }
  }
  const file=`${section}/${name}.png`;
  await target.screenshot({path:resolve(root,file),animations:'disabled',caret:'hide'});
  captured[name]={file,route:new URL(target.url()).pathname+new URL(target.url()).search,marks:positions,description};
  console.log(`Captured ${name}`);
}

async function section(name,action) {
  if (selection&&!selection.includes(name)) return;
  try { await action(); }
  catch(error) {
    errors.push({section:name,message:String(error).slice(0,1300)});
    console.log(`Incomplete ${name}: ${String(error).slice(0,350)}`);
    const target=name.startsWith('admin')?admin:page;
    await target.screenshot({path:resolve(staging,`${name}-diagnostic.png`)}).catch(()=>{});
    const tree=await target.locator('body').ariaSnapshot({timeout:3000}).catch(()=>null);
    if (tree) await writeFile(resolve(staging,`${name}-diagnostic.txt`),tree);
  }
  await writeFile(resolve(staging,'capture-index.json'),JSON.stringify({captured,errors},null,2));
}

try {
  const adminSession=await api(adminContext,'/admin/auth/login','POST',{email:adminEmail,password});
  const member=await api(adminContext,'/admin/members','POST',{name:memberName,email:memberEmail,username:`rina_${suffix}`,
    password,confirm_password:password,must_change_password:false},adminSession.csrfToken);
  const seedContext=await browser.newContext();
  const session=await api(seedContext,'/auth/login','POST',{identifier:memberEmail,password});
  const seed=(path,data,method='POST')=>api(seedContext,`/member${path}`,method,data,session.csrfToken);
  const pets={};
  for (const [slug,nickname,quantity,location] of [
    ['sorgum','Sorgum depan',1,'Halaman'],['sorgum','Sorgum belakang',8,'Bedeng belakang'],
    ['lele','Lele kolam',12,'Kolam'],['petelur','Ayam petelur',4,'Kandang'],['bebek','Bebek kebun',3,'Halaman'],
    ['tomat','Tomat lama',2,'Pot belakang'],
  ]) {
    const saved=await seed('/cultivations',{species_slug:slug,nickname,pet_mode:quantity===1?'individual':'group',quantity,
      location_label:location,ownership_confirmed:true,client_request_id:randomUUID()});
    pets[nickname]=saved.createdCultivationId;
  }
  await seed(`/cultivations/${pets['Tomat lama']}/archive`,{reason:'harvested'});
  await seed('/schedules',{cultivation_id:pets['Sorgum depan'],slot:'action1',enabled:true,time:'07:00'});
  await seed('/schedules',{cultivation_id:pets['Lele kolam'],slot:'action2',enabled:true,time:'23:45'});
  const nearby=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    .format(new Date(Date.now()+4*60*1000));
  await seed('/schedules',{cultivation_id:pets['Sorgum belakang'],slot:'action3',enabled:true,time:nearby});
  await seed('/cultivations/selection',{type:'tunas',cultivation_id:pets['Sorgum depan']},'PUT');
  await seed('/profile',{region:'Bandung'},'PATCH');
  const seedCookies=await seedContext.cookies();
  await seedContext.close();

  await section('authentication',async()=>{
    await goto(page,'/');
    const enter=page.getByRole('link',{name:'Masuk',exact:true});
    await expect(enter).toBeVisible();
    await shot(page,'authentication','landing',null,[[1,enter]]);
    await enter.click();
    const form=page.locator('form');
    const field=label(form,/Nomor HP|email|username/i);
    const passwordField=label(form,'Kata sandi');
    await expect(field).toBeVisible();
    await shot(page,'authentication','login',null,[[1,field],[2,passwordField],[3,button(form,'Masuk')]]);
    await field.fill(memberEmail);
    await passwordField.fill(password);
    await button(form,'Masuk').click();
    await expect(tour(page,'home.my-pets')).toBeVisible({timeout:15000});
  });
  if (selection&&!selection.includes('authentication') ||
    !new URL(page.url()).searchParams.get('screen') && await heading(page,/Masuk/).count()) {
    await memberContext.addCookies(seedCookies);
  }

  await section('introduction',async()=>{
    await screen(page,'beranda');
    await expect(tour(page,'home.my-pets')).toBeVisible({timeout:15000});
    await shot(page,'introduction','home',null,[[1,page.locator('.gh-masthead')],[2,page.locator('.pet-habitat')],[3,page.locator('.app-nav')]]);
    const feature=tour(page,'home.my-pets');
    await shot(page,'introduction','shortcuts',feature,[[1,feature],[2,button(page,'Tutorial Budidaya')],[3,tour(page,'home.care-journal')]]);
    const guide=button(page,/Panduan Aplikasi|^Panduan$/).first();
    if (await guide.count()) {
      await guide.click();
      await shot(page,'introduction','guide',dialog(page),[[1,button(page,/Mulai panduan|Lanjutkan/).first()]]);
    }
  });

  await section('pet-add',async()=>{
    await screen(page,'pet_saya');
    await expect(heading(page,'Pet Saya')).toBeVisible();
    await shot(page,'pet-management','pet-library',null,[[1,button(page,'Tambah Pet')]]);
    const search=page.getByRole('searchbox').first();
    await shot(page,'pet-management','pet-search',search,[[1,search],[2,button(page,'Aktif')],[3,button(page,'Arsip')]]);
    await button(page,'Tambah Pet').click();
    const form=dialog(page);
    await expect(form.getByRole('radio',{name:'Hewan Ternak',exact:true})).toBeVisible();
    await shot(page,'pet-management','pet-category',form.getByRole('radio',{name:'Hewan Ternak',exact:true}),[[1,tour(form,'add-pet.category')]]);
    await form.getByRole('radio',{name:'Tanaman',exact:true}).check();
    const main=form.getByRole('region',{name:'Spesies Utama',exact:true});
    await shot(page,'pet-management','pet-main',main.getByRole('radio',{name:'Sorgum',exact:true}),[[1,heading(main,'Spesies Utama')]]);
    await form.getByRole('searchbox').fill('Jagung');
    await form.getByRole('radio',{name:'Jagung',exact:true}).check();
    await shot(page,'pet-management','pet-additional-plant',form.getByRole('radio',{name:'Jagung',exact:true}),[[2,form.getByText('TAMBAHAN',{exact:true}).first()]]);
    await form.getByRole('searchbox').fill('Tomat');
    await form.getByRole('radio',{name:'Tomat',exact:true}).check();
    await shot(page,'pet-management','pet-additional-tomato',form.getByRole('radio',{name:'Tomat',exact:true}),[[2,form.getByText('TAMBAHAN',{exact:true}).first()]]);
    await form.getByRole('searchbox').clear();
    await form.getByRole('radio',{name:'Hewan Ternak',exact:true}).check();
    const more=form.getByRole('region',{name:'Spesies Tambahan',exact:true});
    await expect(more.getByRole('radio',{name:'Kambing',exact:true})).toBeVisible();
    await shot(page,'pet-management','pet-additional-livestock',more.getByRole('radio',{name:'Bebek',exact:true}),[[2,heading(more,'Spesies Tambahan')]]);
    await form.getByRole('radio',{name:'Bebek',exact:true}).check();
    const nickname=label(form,'Nama Pet');
    await nickname.fill('Bebek depan');
    await form.getByRole('radio',{name:'Kelompok budidaya',exact:true}).check();
    await label(form,'Jumlah hewan').fill('5');
    await label(form,/Lokasi/).fill('Halaman depan');
    await shot(page,'pet-management','pet-group',label(form,'Jumlah hewan'),[[3,nickname],[4,label(form,'Jumlah hewan')],[5,label(form,/Lokasi/)]]);
    await form.getByRole('checkbox').check();
    await shot(page,'pet-management','pet-save',button(form,'Tambahkan Pet'),[[6,form.getByRole('checkbox')],[7,button(form,'Tambahkan Pet')]]);
    await button(form,'Tambahkan Pet').click();
    await expect(button(page,/Bebek depan/)).toHaveCount(1);
  });

  await section('pet-detail',async()=>{
    await screen(page,'pet_saya');
    await openPet(page,'Bebek kebun');
    let box=dialog(page);
    await expect(heading(box,'Bebek kebun')).toBeVisible();
    await shot(page,'pet-management','pet-detail',heading(box,'Bebek kebun'),[[1,heading(box,'Bebek kebun')],[2,box.getByText('Spesies Tambahan',{exact:true})]]);
    await shot(page,'pet-management','pet-detail-actions',button(box,'Ubah Pet'),[[1,button(box,'Ubah Pet')],[2,button(box,'Arsipkan Pet')]]);
    await button(box,'Ubah Pet').click();
    box=dialog(page);
    await label(box,/Lokasi/).fill('Kandang timur');
    await shot(page,'pet-management','pet-edit',label(box,/Lokasi/),[[2,label(box,/Lokasi/)],[3,button(box,'Simpan perubahan')]]);
    await button(box,'Simpan perubahan').click();
    await expect(dialog(page).getByText('Kandang timur',{exact:true})).toBeVisible();
    await button(dialog(page),'Arsipkan Pet').click();
    box=dialog(page);
    await shot(page,'pet-management','pet-archive',button(box,'Arsipkan Pet'),[[2,label(box,'Alasan')],[3,button(box,'Arsipkan Pet')]]);
    await button(box,'Arsipkan Pet').click();
    await button(page,'Arsip').click();
    await openPet(page,'Bebek kebun');
    box=dialog(page);
    await shot(page,'pet-management','pet-restore',button(box,'Pulihkan Pet'),[[4,button(box,'Pulihkan Pet')]]);
    await button(box,'Pulihkan Pet').click();
    await expect(box).toHaveCount(0);
  });

  await section('pet-care',async()=>{
    await screen(page,'pet_saya');
    await openPet(page,'Sorgum depan');
    const details=dialog(page);
    const condition=details.getByText('Kondisi saat ini',{exact:true}).first();
    await shot(page,'pet-management','pet-condition',await condition.count()?condition:heading(details,'Sorgum depan'),[[2,condition]]);
    await button(details,'Rawat').click();
    let box=dialog(page);
    const water=button(box,/Siram/).first();
    await shot(page,'pet-management','care-actions',water,[[1,water]]);
    await water.click();
    const confirm=box.getByRole('checkbox');
    await confirm.check();
    await shot(page,'pet-management','care-record',button(box,'Catat perawatan'),[[2,box.getByText(/Waktu perawatan|Waktu kegiatan/).first()],[3,confirm],[4,button(box,'Catat perawatan')]]);
    await button(box,'Catat perawatan').click();
    await expect(button(box,'Selesai')).toBeVisible();
    await button(box,'Selesai').click();
    await screen(page,'pet_saya');
    await button(page,'Rawat Bersama').click();
    box=dialog(page);
    await combo(box,'Jenis budidaya').selectOption({label:'Sorgum'});
    await button(box,'Pilih semua jenis ini').click();
    await shot(page,'pet-management','bulk-choices',button(box,'Batal pilih semua'),[[1,combo(box,'Jenis budidaya')],[2,button(box,'Batal pilih semua')]]);
    const bulkConfirm=label(box,/Saya sudah melakukan/);
    await bulkConfirm.check();
    const bulkSave=button(box,/^Catat .* bersama$/);
    await shot(page,'pet-management','bulk-save',bulkSave,[[3,bulkConfirm],[4,bulkSave]]);
    await bulkSave.click();
    await expect(button(box,'Selesai')).toBeVisible();
    await button(box,'Selesai').click();
  });
  await section('pet-journal',async()=>{
    await screen(page,'jurnal');
    await expect(heading(page,'Jurnal perawatan')).toBeVisible();
    await shot(page,'pet-management','journal',null,[[1,tour(page,'journal.records')]]);
  });

  await section('schedules',async()=>{
    await screen(page,'jadwal');
    await expect(heading(page,'Jadwal')).toBeVisible();
    const plus=button(page,'Tambah jadwal');
    await shot(page,'schedules','schedule-calendar',null,[[1,plus],[2,page.getByRole('combobox',{name:'Pet',exact:true})],[3,button(page,'Buka kalender bulanan')]]);
    await plus.click();
    const form=dialog(page);
    await shot(page,'schedules','schedule-add',combo(form,'Perawatan'),[[1,combo(form,'Pet')],[2,combo(form,'Perawatan')]]);
    const repeat=combo(form,'Pengulangan');
    if (await repeat.count()) {
      await shot(page,'schedules','schedule-repeat',repeat,[[3,label(form,/Jam|Waktu/).first()],[4,repeat]]);
    }
    const selectPet=combo(form,'Pet');
    await selectPet.selectOption(pets['Lele kolam']);
    await shot(page,'schedules','schedule-save',button(form,'Simpan jadwal'),[[5,form.getByRole('checkbox',{name:'Jadwal aktif'})],[6,button(form,'Simpan jadwal')]]);
    await button(form,'Simpan jadwal').click();
    await expect(form).toHaveCount(0);
    await button(page,'Buka kalender bulanan').click();
    await shot(page,'schedules','schedule-month',dialog(page),[[1,dialog(page)]]);
    await page.keyboard.press('Escape');
    const filters=combo(page,'Status kegiatan');
    await shot(page,'schedules','schedule-filters',filters,[[2,filters]]);
  });
  await section('schedule-record',async()=>{
    await screen(page,'jadwal');
    const firstDay=tour(page,'schedule.week-strip').getByRole('button',{name:/\d kegiatan/}).first();
    await firstDay.click();
    const card=tour(page,'schedule.timeline').getByRole('article').filter({has:heading(page,'Cek cahaya')});
    const record=button(card,'Catat perawatan');
    await expect(record).toBeVisible();
    await record.click();
    const item=dialog(page);
    await label(item,/Saya sudah melakukan/).check();
    const submit=button(item,'Sudah, catat perawatan');
    await shot(page,'schedules','schedule-occurrence',submit,[[3,submit]]);
    await submit.click();
    await expect(button(item,'Selesai')).toBeVisible();
    await button(item,'Selesai').click();
  });

  await section('weather',async()=>{
    const stamp=new Date();
    const time=stamp.toISOString();
    const location={version:1,source:'manual',label:'Bandung (contoh)',timezone:'Asia/Jakarta',countryCode:'ID',confirmedAt:time};
    await page.route('**/api/v1/member/weather**',async route=>{
      const path=new URL(route.request().url()).pathname;
      const data=path.endsWith('/location') ? {location,enabled:true,skyMode:'garden',onboardingDismissed:true} : {
        status:'ready',weather:{provider:'open-meteo',attribution:{label:'Open-Meteo',url:'https://open-meteo.com/'},location,
          fetchedAt:time,validAt:time,expiresAt:new Date(+stamp+900000).toISOString(),staleUntil:new Date(+stamp+21600000).toISOString(),
          freshness:'fresh',hourly:[],daily:[],current:{validAt:time,temperatureC:28,apparentTemperatureC:29,humidityPercent:70,
            precipitationMm:0,precipitationIntervalMinutes:60,cloudCoverPercent:12,windSpeedKmh:6,weatherCode:0,condition:'clear',isDay:true}},advisories:[]};
      return route.fulfill({json:{success:true,data}});
    });
    await screen(page,'beranda');
    const weather=button(page,/Cuaca tani|Cuaca kebun/i).first();
    await weather.click();
    await shot(page,'schedules','weather',dialog(page),[[1,heading(dialog(page),/Cuaca Tani|Cuaca kebun/)],[2,button(dialog(page),'Ubah lokasi')]],'Prakiraan contoh dengan respons lokal.');
    await page.keyboard.press('Escape');
  });
  await section('notifications',async()=>{
    await screen(page,'beranda');
    await button(page,'Buka notifikasi').click();
    await expect(heading(dialog(page),'Notifikasi')).toBeVisible();
    await shot(page,'schedules','notifications',dialog(page),[[1,heading(dialog(page),'Notifikasi')]]);
  });

  await section('tutorial',async()=>{
    await screen(page,'tutorial_budidaya');
    const search=page.getByRole('searchbox',{name:'Cari tutorial atau panduan'});
    await expect(heading(page,'Tutorial Budidaya')).toBeVisible();
    await search.fill('Sorgum');
    const sorgum=button(page,/^Sorgum/).first();
    await shot(page,'cultivation-tutorials','tutorial-library',search,[[1,search],[2,sorgum]]);
    await sorgum.click();
    await expect(heading(page,'Siapkan lahan')).toBeVisible();
    await shot(page,'cultivation-tutorials','tutorial-player',heading(page,'Siapkan lahan'),[[1,heading(page,'Siapkan lahan')],[2,page.getByText('Tips Tani',{exact:true})]]);
    const pause=button(page,'Jeda animasi');
    await shot(page,'cultivation-tutorials','tutorial-controls',button(page,'Ulangi animasi'),[[3,pause],[4,button(page,'Ulangi animasi')]]);
    if (await pause.isEnabled()) {await pause.click();await button(page,/Lanjutkan animasi|Putar animasi/).click();}
    await button(page,'Ulangi animasi').click();
    const next=button(page,'Lanjut');
    await shot(page,'cultivation-tutorials','tutorial-steps',next,[[1,button(page,'Kembali')],[2,next]]);
    for (let i=0;i<9 && await next.count() && await next.isVisible();i++) await next.click();
    const finish=button(page,'Selesaikan tutorial');
    await expect(finish).toBeVisible();
    await shot(page,'cultivation-tutorials','tutorial-finish',finish,[[3,finish]]);
    await finish.click();
    await expect(heading(page,'Tutorial selesai!')).toBeVisible();
    await shot(page,'cultivation-tutorials','tutorial-progress',heading(page,'Tutorial selesai!'),[[4,heading(page,'Tutorial selesai!')]]);
  });
  await section('written',async()=>{
    const search=page.getByRole('searchbox',{name:'Cari tutorial atau panduan'});
    await screen(page,'tutorial_budidaya');
    await search.fill('Bebek');
    await button(page,/^Bebek/).first().click();
    await shot(page,'cultivation-tutorials','tutorial-pending',page.getByText(/Panduan budidaya khusus/).first(),[[2,page.getByText(/Panduan budidaya khusus/).first()]]);
    await screen(page,'tutorial_budidaya');
    await search.fill('Ayam Petelur');
    await button(page,/^Ayam Petelur/i).first().click();
    await shot(page,'cultivation-tutorials','tutorial-written',heading(page,/Ayam Petelur/i).first(),[[1,heading(page,/Ayam Petelur/i).first()]]);
  });

  await section('chat-text',async()=>{
    await screen(page,'chat_ai');
    const topic=button(page,'Daun menguning');
    const composer=label(page,'Tulis pertanyaan');
    await shot(page,'tanya-tani','chat-start',topic,[[1,topic],[2,composer],[3,button(page,'Kirim pertanyaan')]]);
    await topic.click();
    await composer.fill('Daun kangkung saya menguning. Apa yang perlu saya periksa?');
    await button(page,'Kirim pertanyaan').click();
    const answer=page.locator('.consultation-message--assistant,.chat-message--assistant,.consultation-answer').first();
    await page.getByText(/Panduan lokal/i).last().waitFor({state:'visible',timeout:18000});
    await shot(page,'tanya-tani','chat-answer',await answer.count()?answer:composer,[[4,composer]],'Jawaban Panduan lokal dari backend terisolasi.');
    await composer.fill('Bagaimana cara memeriksa media tanamnya?');
    await button(page,'Kirim pertanyaan').click();
    await expect(page.getByText('Bagaimana cara memeriksa media tanamnya?',{exact:true})).toBeVisible();
  });
  await section('chat-photo',async()=>{
    await screen(page,'chat_ai');
    const fileButton=button(page,/Foto kondisi|Lampirkan foto|^Foto$/).first();
    await expect(fileButton).toBeVisible();
    await fileButton.click();
    await shot(page,'tanya-tani','chat-photo-picker',dialog(page),[[1,button(dialog(page),/Ambil foto/)],[2,button(dialog(page),/Pilih dari galeri/)]],
      'Pemilih sumber foto dirender oleh aplikasi. Kamera perangkat fisik belum diuji.');
    await page.keyboard.press('Escape');
    await label(page,'Pilih foto dari galeri').setInputFiles('public/assets/generated/kangkung.png');
    const species=label(page,'Jenis tanaman atau hewan');
    await species.selectOption('kangkung');
    const send=button(page,'Kirim foto');
    await shot(page,'tanya-tani','chat-photo-details',send,[[3,species],[4,label(page,'Apa yang ingin diketahui?')],[5,send]],
      'Ilustrasi proyek sebagai lampiran contoh. Layanan analisis eksternal dinonaktifkan.');
    await send.click();
    await page.getByText(/Panduan lokal/i).last().waitFor({state:'visible',timeout:18000});
  });
  await section('chat-history',async()=>{
    await screen(page,'chat_ai');
    await button(page,'Riwayat').click();
    const saved=button(page,/Buka percakapan/).first();
    await expect(saved).toBeVisible();
    await shot(page,'tanya-tani','chat-history',saved,[[2,saved]]);
    await saved.click();
    await expect(heading(page,'Tanya Tani')).toBeVisible();
  });

  await section('profile',async()=>{
    await screen(page,'pengaturan');
    const edit=button(page,'Ubah profil');
    await shot(page,'profile','profile',edit,[[1,heading(page,'Profil')],[2,edit]]);
    await edit.click();
    const name=label(page,/Nama panggilan/);
    await name.fill(memberName);
    const region=label(page,/Daerah tempat tinggal/);
    await region.fill('Kabupaten Bandung');
    await shot(page,'profile','profile-edit',region,[[1,name],[2,region],[3,label(page,'Nomor HP')]]);
    await button(page,'Simpan perubahan').click();
    await expect(heading(page,'Profil')).toBeVisible();
    await shot(page,'profile','preferences',heading(page,'Ukuran tulisan'),[[1,heading(page,'Ukuran tulisan')],[2,page.getByRole('switch',{name:'Pengingat perawatan'})]]);
    const logout=button(page,'Keluar ke layar awal');
    await logout.click();
    await shot(page,'profile','profile-logout',dialog(page),[[1,button(dialog(page),/Ya|Keluar/).last()]]);
  });

  await section('admin-login',async()=>{
    const guest=await browser.newPage({viewport:{width:1040,height:800},deviceScaleFactor:1.5,serviceWorkers:'block'});
    await goto(guest,'/admin/login');
    await expect(heading(guest,'Masuk administrator')).toBeVisible();
    await shot(guest,'administrator','admin-login',null,[[1,label(guest,'Email')],[2,label(guest,'Kata sandi')],[3,button(guest,'Masuk')]]);
    await guest.close();
    await goto(admin,'/admin');
    await expect(heading(admin,'Dashboard katalog')).toBeVisible();
    await shot(admin,'administrator','admin-dashboard',null,[[1,heading(admin,'Dashboard katalog')],[2,admin.getByRole('link',{name:'Kelola Anggota KWT',exact:true})]]);
  });
  await section('admin-members',async()=>{
    await goto(admin,'/admin/members');
    await expect(heading(admin,'Kelola Anggota KWT')).toBeVisible();
    const add=button(admin,'Tambah Anggota KWT');
    await shot(admin,'administrator','admin-members',add,[[1,add]]);
    await add.click();
    const form=admin.locator('main form').last();
    await shot(admin,'administrator','admin-member-form',form.getByText('Kata sandi awal',{exact:true}).first(),[[2,label(form,'Kata sandi awal')],[3,label(form,/Wajib mengganti kata sandi/)]]);
  });
  await section('admin-catalog',async()=>{
    await goto(admin,'/admin/categories');
    await button(admin,'Tambah kategori').click();
    await shot(admin,'administrator','admin-category',label(admin,'Nama'),[[1,label(admin,'Nama')],[2,label(admin,'Habitat')],[3,button(admin,'Simpan')]]);
    await goto(admin,'/admin/pets');
    await button(admin,'Tambah jenis budidaya').click();
    await shot(admin,'administrator','admin-species',label(admin,'Jenis tambahan'),[[1,label(admin,'Kategori')],[2,label(admin,'Jenis tambahan')],[3,label(admin,'Status')]]);
    await goto(admin,'/admin/pets');
    await button(admin,'Edit Bebek').click();
    const illustration=heading(admin,'Ilustrasi jenis budidaya');
    await shot(admin,'administrator','admin-media',illustration,[[1,illustration],[2,button(admin,'Unggah ilustrasi')]]);
    await goto(admin,'/admin/guides');
    await button(admin,'Tambah panduan').click();
    await shot(admin,'administrator','admin-guides',label(admin,'Judul'),[[1,label(admin,'Jenis budidaya')],[2,label(admin,'Judul')],[3,label(admin,'Status')]]);
  });
} finally {
  await browser.close();
}
if (!errors.length) await writeFile(captureIndexPath,JSON.stringify({captured},null,2)+'\n');
else process.exitCode=1;
