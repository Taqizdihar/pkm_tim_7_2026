import { expect, test, type Page } from '@playwright/test';
import { cultivationProgressPath } from '../../backend/src/content/cultivation.ts';
import { fixtureCatalog, memberFixture } from './memberFixture';

const password = '  kata sandi baru  ';
const newMember = {name:'Anggota Daftar Mandiri',phone_number:'081244400001',password,confirm_password:password};

test.beforeEach(async ({page}) => {
  await memberFixture(page,false,{empty:true,inviteTutorial:true});
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:fixtureCatalog}}));
  await page.route(`**/api/v1${cultivationProgressPath}`,route=>{
    expect(route.request().method()).toBe('GET');
    return route.fulfill({json:{success:true,data:{schemaVersion:1,tutorials:{}}}});
  });
  await page.route(url=>url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com',route=>route.abort());
});

async function fillRegistration(page: Page, confirmation = password) {
  await page.getByLabel('Nama lengkap').fill(newMember.name);
  await page.getByLabel('Nomor HP',{exact:true}).fill('+62 812-4440-0001');
  await page.getByLabel('Kata sandi',{exact:true}).fill(password);
  await page.getByLabel('Ulangi kata sandi',{exact:true}).fill(confirmation);
}

for (const [width,height] of [[320,568],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1440,900]]) {
  test(`registration opens directly, scrolls and keeps accessible controls at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height});
    await page.goto('/register');
    const heading=page.getByRole('heading',{name:'Buat akun baru'});
    await expect(heading).toBeFocused();
    await page.reload();
    await expect(heading).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByLabel('Nomor HP',{exact:true})).toHaveAttribute('type','tel');
    await expect(page.getByLabel('Nomor HP',{exact:true})).toHaveAttribute('autocomplete','tel-national');
    await expect(page.getByLabel('Email (opsional)')).toHaveAttribute('type','email');
    const secret=page.getByLabel('Kata sandi',{exact:true});
    const repeated=page.getByLabel('Ulangi kata sandi',{exact:true});
    await expect(secret).toHaveAttribute('autocomplete','new-password');
    await expect(repeated).toHaveAttribute('autocomplete','new-password');
    await secret.focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button',{name:'Tampilkan kata sandi',exact:true})).toBeFocused();
    await page.keyboard.press('Space');
    await expect(secret).toHaveAttribute('type','text');
    await expect(repeated).toHaveAttribute('type','password');
    await page.getByRole('button',{name:'Tampilkan ulangan kata sandi'}).click();
    await page.getByRole('button',{name:'Sembunyikan kata sandi',exact:true}).click();
    await expect(secret).toHaveAttribute('type','password');
    await expect(repeated).toHaveAttribute('type','text');
    await page.getByRole('button',{name:'Sembunyikan ulangan kata sandi'}).click();
    if (width===320||width===768||width===1440) await page.screenshot({path:`.artifacts/phase-11d1/register-${width}.png`,fullPage:true});
    const login=page.getByRole('link',{name:'Masuk',exact:true});
    await login.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByRole('link',{name:'Daftar',exact:true}).click();
    await expect(page).toHaveURL(/\/register$/);
    await page.goBack();
    await expect(page.getByRole('heading',{name:'Selamat datang kembali'})).toBeVisible();
  });
}

test('validation, offline form preservation, network recovery and identity conflict', async ({page,context}) => {
  let submissions=0;
  await page.route('**/api/v1/auth/register',route=>{
    submissions++;
    if(submissions===1)return route.abort('failed');
    return route.fulfill({status:409,json:{success:false,error:{code:'IDENTIFIER_CONFLICT',message:'Nomor HP atau email ini sudah terdaftar atau tidak dapat digunakan.'}}});
  });
  await page.goto('/register');
  const submit=page.getByRole('button',{name:'Daftar',exact:true});
  await submit.click();
  await expect(page.getByLabel('Nama lengkap')).toBeFocused();
  for(const message of ['Isi nama lengkap.','Isi nomor HP yang valid','Gunakan minimal 8 karakter untuk kata sandi.','Ulangi kata sandi.'])
    await expect(page.getByText(message,{exact:!message.includes('valid')})).toBeVisible();
  await fillRegistration(page,'konfirmasi berbeda');
  const email=page.getByLabel('Email (opsional)');
  await email.fill('email-tanpa-alamat');
  await submit.click();
  await expect(page.getByText('Isi alamat email yang valid atau kosongkan.')).toBeVisible();
  await expect(page.getByLabel('Ulangi kata sandi',{exact:true})).toHaveAttribute('aria-invalid','true');
  expect(submissions).toBe(0);
  await email.fill('nama@example.test');
  await page.getByLabel('Ulangi kata sandi',{exact:true}).fill(password);
  await context.setOffline(true);
  await expect(page.getByText('Sambungkan perangkat ke internet untuk mendaftar.')).toBeVisible();
  await expect(submit).toBeDisabled();
  await context.setOffline(false);
  await expect(email).toHaveValue('nama@example.test');
  await expect(submit).toBeEnabled();
  expect(submissions).toBe(0);
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('Periksa koneksi');
  await expect(page.getByRole('alert')).toContainText('Jika akun sudah dibuat, silakan masuk');
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('Nomor HP atau email ini sudah terdaftar');
  await expect(page.getByRole('link',{name:'Masuk',exact:true})).toBeVisible();
  expect(submissions).toBe(2);
});

test('one submission starts an empty account and allows logout and phone login', async ({page}) => {
  let submissions=0;
  let finish!:()=>void;
  const pending=new Promise<void>(resolve=>{finish=resolve;});
  await page.route('**/api/v1/auth/register',async route=>{
    submissions++;
    expect(route.request().postDataJSON()).toEqual(newMember);
    await pending;
    return route.fallback();
  });
  await page.goto('/register');
  await fillRegistration(page);
  await page.locator('form').evaluate(form=>{
    (form as HTMLFormElement).requestSubmit();
    (form as HTMLFormElement).requestSubmit();
  });
  await expect(page.getByRole('button',{name:'Mendaftarkan akun…'})).toBeDisabled();
  await expect.poll(()=>submissions).toBe(1);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  finish();
  await expect(page).toHaveURL(/screen=beranda/);
  await expect(page.getByText('Akun berhasil dibuat. Selamat datang di Dewi Sri!')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Belum ada Pet'})).toBeVisible();
  const invitation=page.getByRole('complementary',{name:'Undangan panduan'});
  await invitation.getByRole('button',{name:'Nanti saja',exact:true}).click();
  await page.getByRole('button',{name:'Panduan Aplikasi'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Tutorial Budidaya',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Tutorial Budidaya',exact:true})).toBeVisible();
  await page.locator('[data-tour="navigation.home"]').click();
  await page.getByRole('button',{name:'Tambah Pet',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Tambah Pet'})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('[data-tour="home.my-pets"]').click();
  await expect(page.getByRole('heading',{name:'Pet Saya'})).toBeVisible();
  await page.locator('[data-tour="navigation.tanya-tani"]').click();
  await expect(page.locator('#consultation-question')).toBeVisible();
  await page.goto('/?screen=pengaturan');
  await expect(page.getByRole('heading',{name:newMember.name})).toBeVisible();
  await page.getByRole('button',{name:'Keluar ke layar awal',exact:true}).click();
  await page.getByRole('button',{name:'Ya, keluar'}).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Nomor HP, email, atau username').fill(newMember.phone_number);
  await page.getByLabel('Kata sandi',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Belum ada Pet'})).toBeVisible();
  expect(submissions).toBe(1);
});

for (const [width,height] of [[320,568],[768,1024],[1440,900]]) {
  test(`registration toast and home actions adapt at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height});
    const reducedMotion=width===768;
    await page.emulateMedia({reducedMotion:reducedMotion?'reduce':'no-preference'});
    let releaseBootstrap: (()=>void)|undefined;
    if(width===320){
      const bootstrapPending=new Promise<void>(resolve=>{releaseBootstrap=resolve;});
      await page.route('**/api/v1/member/bootstrap',async route=>{
        await bootstrapPending;
        await route.fallback();
      },{times:1});
    }
    await page.route('**/api/v1/member/notifications?*',route=>route.fulfill({json:{success:true,data:{
      status:'ready',remindersEnabled:true,unreadCount:0,items:[],nextCursor:null,
    }}}));
    await page.goto('/register');
    await fillRegistration(page);
    await page.getByRole('button',{name:'Daftar',exact:true}).click();

    const notice=page.getByRole('status').filter({hasText:'Akun berhasil dibuat. Selamat datang di Dewi Sri!'});
    await expect(notice).toBeInViewport();
    await expect(notice).toHaveCSS('position','fixed');
    await expect(notice).toHaveCSS('animation-name',reducedMotion?'none':'registration-toast-slide');
    await expect(notice).toHaveCSS('opacity','1');
    releaseBootstrap?.();
    const toastBounds=(await notice.boundingBox())!;
    expect(toastBounds.x).toBeGreaterThanOrEqual(14);
    expect(toastBounds.x+toastBounds.width).toBeLessThanOrEqual(width-14);
    if(width>=768) expect(toastBounds.width).toBeLessThanOrEqual(420);

    const masthead=page.locator('[data-tour="home.header"]');
    await expect(masthead).toBeVisible();
    const bell=page.getByRole('button',{name:'Buka notifikasi',exact:true});
    const sound=page.getByRole('button',{name:'Aktifkan suara',exact:true});
    const guide=page.getByRole('button',{name:'Panduan Aplikasi'});
    const bellBounds=(await bell.boundingBox())!;
    const soundBounds=(await sound.boundingBox())!;
    const guideBounds=(await guide.boundingBox())!;
    const greetingBounds=(await page.locator('.gh-greeting').boundingBox())!;
    expect(bellBounds.x+bellBounds.width).toBeLessThan(soundBounds.x);
    expect(bellBounds.y).toBe(soundBounds.y);
    expect(guideBounds.x+guideBounds.width).toBeCloseTo(greetingBounds.x+greetingBounds.width,0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({path:`.artifacts/phase-11d1/registration-toast-${width}.png`});

    const mastheadTop=(await masthead.boundingBox())!.y;
    await expect(notice).toHaveCount(0,{timeout:6000});
    expect((await masthead.boundingBox())!.y).toBe(mastheadTop);
    if(width===320){
      await bell.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog',{name:'Notifikasi'})).toBeVisible();
      await expect(page.getByRole('heading',{name:'Belum ada notifikasi'})).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(bell).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(sound).toBeFocused();
    }
  });
}

test('account creation with email falls back to login when the cookie cannot be restored', async ({page})=>{
  let submitted=false;
  await page.route('**/api/v1/auth/register',route=>{
    expect(route.request().postDataJSON()).toMatchObject({email:'nama@example.test'});
    submitted=true;
    return route.fallback();
  });
  await page.route('**/api/v1/auth/me',route=>submitted
    ?route.fulfill({status:401,json:{success:false,error:{code:'AUTH_REQUIRED',message:'Silakan masuk.'}}})
    :route.fallback());
  await page.goto('/register');
  await fillRegistration(page);
  await page.getByLabel('Email (opsional)').fill('nama@example.test');
  await page.getByRole('button',{name:'Daftar',exact:true}).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('main').getByText(/Akun berhasil dibuat. Silakan masuk/)).toBeVisible();
  await page.getByLabel('Nomor HP, email, atau username').fill('nama@example.test');
  await page.getByLabel('Kata sandi',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Belum ada Pet'})).toBeVisible();
});
