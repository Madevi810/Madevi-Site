import assert from "node:assert/strict";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { sessionCookies } from "./qa-browser.mjs";

export async function verifyShopUI({browser,origin,adminCookie,image,screenshotDirectory=process.env.MADEVI_TEST_SHOP_SHOTS==="1"?"docs/screenshots":undefined}) {
  const publicContext=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
  const owner=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"reduce"});
  const shop="/ruang/shop";
  const slug="produk-sintetis-shop";
  const title="Produk Sintetis Madevi";
  const productPath=`/baca/shop/${slug}`;
  const apiPath=`/api/content/shop/${slug}`;
  const affiliate="https://toko.example.invalid/barang?ref=madevi&kode=uji";
  const imageAlt="Bentuk warna sintetis untuk uji katalog";
  const checked=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"})
    .format(new Date());
  async function assertLayout(page) {
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));
    const results=await new AxeBuilder({page}).include("main").withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
    assert.deepEqual(results.violations.map(({id,nodes})=>({id,targets:nodes.map(node=>node.target)})),[]);
  }
  try {
    await owner.addCookies(sessionCookies(adminCookie,origin));
    const page=await publicContext.newPage(),admin=await owner.newPage();
    await page.goto(origin+shop);
    await page.getByRole("heading",{name:"Katalog belum tersedia"}).waitFor();
    assert.equal(await page.locator("a[rel~=sponsored]").count(),0);
    await assertLayout(page);
    if(screenshotDirectory){
      await page.screenshot({path:join(screenshotDirectory,"shop-katalog-kosong.png"),animations:"disabled"});
    }
    await admin.goto(origin+"/admin?panel=content&room=shop");
    const editor=admin.locator("form").filter({has:admin.getByLabel("Nama produk",{exact:true})});
    await editor.getByLabel("Nama produk",{exact:true}).waitFor();
    if(screenshotDirectory){
      await admin.screenshot({path:join(screenshotDirectory,"shop-editor.png"),animations:"disabled"});
    }
    await editor.getByLabel("Slug",{exact:true}).fill(slug);
    await editor.getByLabel("Nama produk",{exact:true}).fill(title);
    await editor.getByRole("button",{name:"Simpan draf"}).click();
    const row=admin.getByText(title,{exact:true}).locator("../..");
    await row.getByText("shop · draft · revisi 1",{exact:true}).waitFor();
    await row.getByRole("button",{name:"Ajukan",exact:true}).click();
    await admin.getByText("Pilih kategori produk.",{exact:true}).waitFor();
    assert.equal((await page.request.get(origin+productPath)).status(),404);

    await row.getByRole("button",{name:"Ubah",exact:true}).click();
    await editor.getByLabel("Kategori",{exact:true}).selectOption("peralatan-belajar");
    await editor.getByLabel("Deskripsi produk",{exact:true}).fill("Contoh sintetis untuk menguji foto dan deskripsi yang tampil.");
    await editor.getByLabel("Toko mitra",{exact:true}).fill("Toko Uji");
    await editor.getByLabel("Tautan afiliasi HTTPS",{exact:true}).fill(affiliate);
    await editor.getByLabel("Harga indikatif (rupiah, opsional)",{exact:true}).fill("45000");
    await editor.getByLabel("Tanggal pemeriksaan",{exact:true}).fill(checked);
    await editor.getByLabel("Ketersediaan",{exact:true}).selectOption("available");
    await editor.getByLabel("Unggah foto produk",{exact:true}).setInputFiles({
      name:"foto-sintetis.png",mimeType:"image/png",buffer:image,
    });
    await editor.getByLabel("Teks alternatif foto",{exact:true}).fill(imageAlt);
    await editor.getByLabel("Sumber dan atribusi foto",{exact:true}).fill("Ilustrasi sintetis Madevi untuk uji lokal.");
    await editor.getByRole("checkbox",{name:/Foto dan deskripsi/}).check();
    const list=await (await admin.request.get(origin+"/api/admin/content?space=shop")).json();
    const item=list.items.find(entry=>entry.slug===slug);
    const draftApi=origin+`/api/admin/content/${item.id}`;
    const detail=await (await admin.request.get(draftApi)).json();
    const competing=await admin.request.patch(draftApi,{headers:{origin},data:{
      title,body:{...detail.revision.body,merchant:"Toko dari revisi lain"},
      metadata:detail.revision.metadata,expectedRevision:1,
    }});
    assert.equal(competing.status(),200);

    let mediaId;
    let uploads=0;
    const mediaApi=origin+"/api/admin/media";
    await admin.route(mediaApi,async route=>{
      if(route.request().method()!=="POST") return route.fallback();
      const uploaded=await route.fetch();
      uploads++;
      if(uploads===1) {
        assert.equal(uploaded.status(),201);
        mediaId=(await uploaded.json()).id;
        await route.abort("failed");
      } else {
        assert.equal(uploaded.status(),200);
        assert.equal((await uploaded.json()).id,mediaId);
        await route.fulfill({response:uploaded});
      }
    });
    await editor.getByRole("button",{name:"Simpan revisi"}).click();
    await editor.getByText(/dengan ID yang sama/).waitFor();
    const photoPath=`/api/media/${mediaId}`;
    assert.equal((await page.request.get(origin+photoPath)).status(),404);
    await editor.getByRole("button",{name:"Simpan revisi"}).click();
    await editor.getByRole("heading",{name:"Periksa revisi yang lebih baru"}).waitFor();
    await editor.getByText(/Foto sudah ada di pustaka. Draf belum tersimpan/).waitFor();
    assert.equal(await editor.getByLabel("Toko mitra",{exact:true}).inputValue(),"Toko Uji");
    assert.equal(await editor.getByLabel("ID foto dari pustaka (opsional)",{exact:true}).inputValue(),mediaId);
    await editor.getByRole("button",{name:"Lihat revisi terbaru"}).click();
    await editor.getByRole("heading",{name:`Revisi 2 · ${title}`}).waitFor();
    if(screenshotDirectory){
      await editor.getByRole("heading",{name:"Periksa revisi yang lebih baru"}).scrollIntoViewIfNeeded();
      await admin.screenshot({path:join(screenshotDirectory,"shop-pemulihan-foto.png"),animations:"disabled"});
    }
    await editor.getByRole("button",{name:"Pakai revisi 2 sebagai dasar"}).click();
    const requestId="qa-shop-editorial-unavailable";
    await admin.route(draftApi,async route=>{
      if(route.request().method()!=="PATCH") return route.fallback();
      await route.fulfill({status:503,headers:{"x-request-id":requestId},json:{
        error:{code:"UNAVAILABLE",message:"Penyimpanan sementara belum tersedia."},requestId,
      }});
    },{times:1});
    await editor.getByRole("button",{name:"Simpan revisi"}).click();
    await admin.getByText(new RegExp(requestId)).waitFor();
    assert.equal(await editor.getByLabel("ID foto dari pustaka (opsional)",{exact:true}).inputValue(),mediaId);
    assert.equal((await page.request.get(origin+photoPath)).status(),404);
    await editor.getByRole("button",{name:"Simpan revisi"}).click();
    await row.getByText("shop · draft · revisi 3",{exact:true}).waitFor();
    assert.equal(uploads,2);
    const library=await (await admin.request.get(mediaApi)).json();
    assert.equal(library.items.filter(entry=>entry.name===title).length,1);
    assert.equal((await page.request.get(origin+photoPath)).status(),404);

    async function publish(revision) {
      for(const action of ["Ajukan","Setujui","Terbitkan"])await row.getByRole("button",{name:action,exact:true}).click();
      await row.getByText(`shop · published · revisi ${revision}`,{exact:true}).waitFor();
    }
    await publish(3);
    await page.goto(origin+shop);
    await page.getByRole("img",{name:imageAlt}).waitFor();
    await page.getByLabel("Kategori",{exact:true}).selectOption("produk-edukasi");
    await page.getByRole("button",{name:"Terapkan filter"}).click();
    await page.getByText("Tidak ada produk yang cocok.",{exact:true}).waitFor();
    await page.getByRole("link",{name:"Lihat semua produk"}).click();
    await page.getByRole("link",{name:title,exact:true}).click();
    const cta=page.getByRole("link",{name:"Lihat di Toko Uji",exact:true});
    assert.equal(await cta.getAttribute("href"),affiliate);
    assert.deepEqual((await cta.getAttribute("rel")).split(" ").sort(),["noopener","noreferrer","sponsored"]);
    await page.getByText(/Madevi dapat menerima komisi/).waitFor();
    await page.getByText("Harga indikatif Rp 45.000",{exact:true}).waitFor();
    assert.equal((await page.request.get(origin+photoPath)).status(),200);
    await assertLayout(page);
    await page.setViewportSize({width:1440,height:900});
    await assertLayout(page);
    const result=await (await page.request.get(origin+`/api/content?space=shop&q=${encodeURIComponent(title)}`)).json();
    assert.equal(result.total,1);

    await row.getByRole("button",{name:"Ubah",exact:true}).click();
    assert.equal(await editor.getByLabel("ID foto dari pustaka (opsional)",{exact:true}).inputValue(),mediaId);
    await editor.getByLabel("Status tautan",{exact:true}).selectOption("unavailable");
    await editor.getByLabel("Tanggal pemeriksaan",{exact:true}).fill("2020-01-01");
    await editor.getByRole("button",{name:"Simpan revisi"}).click();
    await row.getByText("shop · draft · revisi 4",{exact:true}).waitFor();
    const stillPublic=await (await page.request.get(origin+apiPath)).json();
    assert.equal(stillPublic.body.linkState,"active");
    assert.equal(stillPublic.revision,3);
    await publish(4);
    await page.reload();
    await page.getByText("Tautan toko sementara tidak tersedia.",{exact:true}).waitFor();
    await page.getByText("Cek harga terbaru di toko mitra.",{exact:true}).waitFor();
    assert.equal(await cta.count(),0);
    assert.equal(await page.getByText(/45\.000/).count(),0);
    admin.once("dialog",dialog=>dialog.accept());
    await row.getByRole("button",{name:"Arsipkan",exact:true}).click();
    await row.getByText("shop · archived · revisi 4",{exact:true}).waitFor();
    await page.goto(origin+shop);
    await page.getByRole("heading",{name:"Katalog belum tersedia"}).waitFor();
    assert.equal((await page.request.get(origin+productPath)).status(),404);
    assert.equal((await page.request.get(origin+photoPath)).status(),404);
    const after=await (await page.request.get(origin+`/api/content?space=shop&q=${encodeURIComponent(title)}`)).json();
    assert.equal(after.total,0);

    console.log("F7 Chromium lulus: katalog kosong, satu objek foto saat ulang unggah, pemulihan draf 409/503, izin media, publikasi, filter, tautan sponsor dan arsip.");
  } finally {
    await Promise.all([publicContext.close(),owner.close()]);
  }
}
