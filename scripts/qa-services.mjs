import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { sessionCookies } from "./qa-browser.mjs";

const brief = "Contoh sintetis. Rancang identitas visual untuk Klub Baca Lentera, perkumpulan fiktif.";
const scope = "Satu logo untuk penggunaan digital, satu draf dan satu hasil WebP.";
const endpoint = "/api/services/orders";

export async function verifyServices({ origin, adminCookie, customerCookie, otherCookie, image, db }) {
  const id = randomUUID();
  const path = `${endpoint}/${id}`;
  async function call(url, status, { cookie, method = "GET", data, form, requestOrigin = origin } = {}) {
    const response = await fetch(origin+url, { method, headers: {
      ...(cookie ? { cookie } : {}),
      ...(method !== "GET" ? { origin: requestOrigin } : {}),
      ...(data ? { "content-type": "application/json" } : {}),
    }, body: form ?? (data ? JSON.stringify(data) : undefined) });
    assert.equal(response.status, status, `${method} ${url}: ${response.status===status?"":await response.text()}`);
    return response;
  }
  const post = (cookie, data, status) => call(endpoint, status, { cookie, method:"POST", data });
  const change = (cookie, action, version, status, fields = {}) =>
    call(path, status, { cookie, method:"PATCH", data:{ action,expectedVersion:version,...fields } });
  const upload = (cookie, kind, version, status, buffer=image) => {
    const form=new FormData();
    form.set("expectedVersion",String(version));
    form.set("file",new Blob([buffer],{type:"image/png"}),"visual.png");
    return call(`${path}/files/${kind}`,status,{ cookie,method:"POST",form });
  };
  const file = (cookie, kind, version, status) => call(`${path}/files/${kind}?version=${version}`,status,{cookie});

  await call(endpoint, 401);
  await call(endpoint, 403, { cookie:customerCookie, method:"POST",data:{id,brief},requestOrigin:"https://qa.example.invalid" });
  await post(adminCookie, {id,brief}, 403);
  await post(customerCookie, {id,brief:"Pendek"}, 400);
  await post(customerCookie, {id,brief}, 201);
  await post(customerCookie, {id,brief}, 200);
  await post(customerCookie, {id,brief:brief+" Berubah."}, 409);
  await post(otherCookie, {id,brief}, 409);
  await call(path, 404, {cookie:otherCookie});
  const outsider = await (await call(endpoint,200,{cookie:otherCookie})).json();
  assert.ok(outsider.items.every(item=>item.id!==id));
  await change(customerCookie, "analyze", 1, 403);
  await change(adminCookie, "analyze", 1, 200);
  await change(adminCookie, "start", 2, 409);
  await change(adminCookie, "quote", 2, 200, {scope,amount:450000});
  await change(adminCookie, "quote", 3, 200, {scope:scope+" Satu kali tinjau.",amount:500000});
  await change(customerCookie, "accept_quote", 3, 409);
  const accept = () => fetch(origin+path,{method:"PATCH",headers:{origin,cookie:customerCookie,"content-type":"application/json"},
    body:JSON.stringify({action:"accept_quote",expectedVersion:4})});
  assert.deepEqual((await Promise.all([accept(),accept()])).map(result=>result.status).sort(),[200,409]);
  await change(adminCookie, "quote", 5, 409, {scope,amount:750000});
  await change(adminCookie, "start", 5, 200);
  await upload(customerCookie, "draft", 6, 403);
  await upload(adminCookie, "draft", 6, 400, Buffer.from("teks sintetis"));
  await upload(adminCookie, "draft", 6, 200);
  await file(otherCookie, "draft", 7, 404);
  await file(customerCookie, "draft", 6, 404);
  const preview=await file(customerCookie, "draft", 7, 200);
  assert.equal(preview.headers.get("content-type"),"image/webp");
  assert.equal(preview.headers.get("cache-control"),"private, no-store");
  await upload(adminCookie, "delivery", 7, 409);

  await change(customerCookie, "request_changes", 7, 200, {note:"Tolong perjelas ukuran teks pada draf sintetis."});
  await file(customerCookie, "draft", 7, 404);
  await upload(adminCookie, "draft", 8, 200);
  await change(customerCookie, "approve_draft", 9, 200);
  await upload(adminCookie, "delivery", 10, 200);
  await file(otherCookie, "delivery", 11, 404);
  await file(undefined, "delivery", 11, 401);
  const delivered=await file(customerCookie, "delivery", 11, 200);
  assert.match(delivered.headers.get("content-disposition"),/^attachment/);
  assert.equal(Buffer.from(await delivered.arrayBuffer()).subarray(8,12).toString(),"WEBP");
  const detail=await (await call(path,200,{cookie:customerCookie})).json();
  assert.equal(detail.quoteAmount,500000);
  assert.equal(detail.events.length,11);
  assert.equal(detail.events[0].action,"deliver");
  assert.ok(new Date(detail.deliveryExpiresAt).getTime()>Date.now()+29*86400_000);
  assert.doesNotMatch(JSON.stringify(detail),/customer_id/);

  await db.exec(`UPDATE madevi_service_orders SET delivery_expires_at=now()-interval '1 second' WHERE id='${id}'`);
  await file(customerCookie, "delivery", 11, 404);
  await db.exec(`UPDATE madevi_service_orders SET delivery_expires_at=now()+interval '1 day' WHERE id='${id}'`);
  await change(adminCookie, "revoke", 11, 200, {note:"Akses dicabut untuk pengujian lokal."});
  await file(customerCookie, "delivery", 11, 404);
  await file(customerCookie, "delivery", 12, 404);
  const audit=await db.exec(`SELECT action FROM madevi_audit WHERE target_id='${id}' AND action LIKE 'services.file.%' ORDER BY id`);
  assert.deepEqual(audit.rows.map(row=>row.action),["services.file.draft","services.file.delivery"]);
  console.log("F6 API lulus: idempotensi, konflik versi, penawaran, batas peran, dua revisi, berkas privat, kedaluwarsa, pencabutan, dan audit.");
}

export async function verifyServicesUI({browser,origin,adminCookie,customerCookie,image}) {
  const buyer=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
  const owner=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"reduce"});
  const file={name:"visual-uji.png",mimeType:"image/png",buffer:image};
  try {
    await buyer.addCookies(sessionCookies(customerCookie,origin));
    await owner.addCookies(sessionCookies(adminCookie,origin));
    const client=await buyer.newPage(), admin=await owner.newPage();
    await client.goto(origin+"/ruang/services");
    await client.getByLabel("Brief desain",{exact:true}).fill(brief+" Percobaan melalui layar.");
    const [created]=await Promise.all([
      client.waitForResponse(response=>response.url().endsWith(endpoint)&&response.request().method()==="POST"),
      client.getByRole("button",{name:"Kirim brief",exact:true}).click(),
    ]);
    assert.equal(created.status(),201);
    const {id}=await created.json();
    const label=`Pesanan ${id.slice(0,8)}`;
    const current=client.getByRole("article",{name:label});
    await current.getByText("Pesanan diterima · Versi 1",{exact:true}).waitFor();
    await admin.goto(origin+"/admin");
    await admin.getByRole("button",{name:"Pesanan jasa",exact:true}).click();
    await admin.getByRole("button",{name:new RegExp(label)}).click();
    const detail=admin.getByRole("article",{name:label});
    await detail.getByRole("button",{name:"Mulai analisis"}).click();
    await detail.getByLabel("Lingkup pekerjaan").fill(scope);
    await detail.getByLabel("Harga penawaran (rupiah)").fill("480000");
    await detail.getByRole("button",{name:"Simpan penawaran"}).click();
    await detail.getByText("Analisis brief · Versi 3",{exact:true}).waitFor();
    await client.getByRole("button",{name:"Muat ulang pesanan",exact:true}).click();
    client.once("dialog",dialog=>dialog.accept());
    await current.getByRole("button",{name:"Setujui lingkup dan harga"}).click();
    await current.getByText("Analisis brief · Versi 4",{exact:true}).waitFor();
    await admin.getByRole("button",{name:"Muat ulang pesanan",exact:true}).click();
    await detail.getByRole("button",{name:"Mulai pengerjaan"}).click();
    await detail.getByLabel("Berkas draf visual").setInputFiles(file);
    await detail.getByRole("button",{name:"Kirim draf"}).click();
    await detail.getByText("Peninjauan klien · Versi 6",{exact:true}).waitFor();
    await client.getByRole("button",{name:"Muat ulang pesanan",exact:true}).click();
    const draft=current.getByRole("img",{name:"Draf visual yang dikirim pemilik"});
    await draft.waitFor();
    await client.waitForFunction(()=>document.querySelector('img[alt="Draf visual yang dikirim pemilik"]')?.naturalWidth>0);
    client.once("dialog",dialog=>dialog.accept());
    await current.getByRole("button",{name:"Setujui draf"}).click();
    await current.getByText("Draf sudah disetujui.",{exact:true}).waitFor();
    await admin.getByRole("button",{name:"Muat ulang pesanan",exact:true}).click();
    await detail.getByLabel("Berkas hasil akhir").setInputFiles(file);
    await detail.getByRole("button",{name:"Serahkan hasil"}).click();
    await detail.getByText("Serah terima · Versi 8",{exact:true}).waitFor();
    await client.getByRole("button",{name:"Muat ulang pesanan",exact:true}).click();
    const link=current.getByRole("link",{name:"Unduh hasil WebP"});
    const [download]=await Promise.all([client.waitForEvent("download"),link.click()]);
    assert.equal(download.suggestedFilename(),"identitas-visual.webp");
    const accessibility=await new AxeBuilder({page:client}).include("main").withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
    assert.deepEqual(accessibility.violations.map(rule=>({id:rule.id,targets:rule.nodes.map(node=>node.target)})),[]);
    if(process.env.MADEVI_TEST_ROOM_SHOTS==="1") {
      await current.getByRole("heading",{name:"Hasil akhir"}).scrollIntoViewIfNeeded();
      await client.screenshot({path:"docs/screenshots/services-serah-terima.png",animations:"disabled"});
      await detail.getByRole("heading",{name:"Hasil akhir"}).scrollIntoViewIfNeeded();
      await admin.screenshot({path:"docs/screenshots/services-panel.png",animations:"disabled"});
    }
    console.log("F6 Chromium lulus: kirim brief, navigasi panel, persetujuan, tinjau draf, serah terima, unduh dan axe.");
  } finally {
    await Promise.all([buyer.close(),owner.close()]);
  }
}
