import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import fixture from "../database/seeds/tutorial-cadangan.json" with {type:"json"};

export async function verifyEditorialAudit({origin,adminCookie,db}) {
  const endpoint="/api/admin/content";
  async function request(path, status, {method="GET",body,raw,publicRead=false}={}) {
    const response=await fetch(origin+path,{method,headers:publicRead?{}:{cookie:adminCookie,origin,"content-type":"application/json"},
      body:raw??(body===undefined?undefined:JSON.stringify(body))});
    assert.equal(response.status,status,`${method} ${path}`);
    const data=await response.json();
    if(status>=400) assert.equal(data.requestId,response.headers.get("x-request-id"));
    return data;
  }
  const create=(data,status=201)=>request(endpoint,status,{method:"POST",body:data});
  const update=(id,data,status=200)=>request(`${endpoint}/${id}`,status,{method:"PATCH",body:data});
  const transition=(id,revision,action,status=200,extra={})=>request(`${endpoint}/${id}`,status,
    {method:"POST",body:{action,expectedRevision:revision,...extra}});
  const bodyAtLimit={blocks:['"Pagi"\nCafé dan arsip 😃 ']};
  bodyAtLimit.blocks[0]+="a".repeat(32000-JSON.stringify(bodyAtLimit).length);
  const title="Audit batas editorial";
  const textDraft={space:"tools",type:"article",slug:"qa-batas-editorial",title,body:bodyAtLimit,metadata:{description:"Ringkasan dan emoji 🌿"}};
  const item=await create(textDraft);
  const saved=await request(`${endpoint}/${item.id}`,200);
  assert.deepEqual(saved.revision.body,bodyAtLimit);
  assert.equal(JSON.stringify(saved.revision.body).length,32000);
  const plusOne={blocks:[bodyAtLimit.blocks[0]+"a"]};
  const over=await update(item.id,{title,body:plusOne,metadata:textDraft.metadata,expectedRevision:1},400);
  assert.ok(over.error.message.includes("Isi konten"));
  const metadataAtLimit={note:"é"};
  metadataAtLimit.note+="m".repeat(20000-JSON.stringify(metadataAtLimit).length);
  await update(item.id,{title,body:bodyAtLimit,metadata:metadataAtLimit,expectedRevision:1});
  const metadataOver=await update(item.id,{title,body:bodyAtLimit,metadata:{note:metadataAtLimit.note+"m"},expectedRevision:2},400);
  assert.ok(metadataOver.error.message.startsWith("Metadata"));
  const copied=await request(`${endpoint}/${item.id}/revisions`,200,{method:"POST",body:{revision:2,slug:"qa-salin-batas-editorial"}});
  const copiedDetails=await request(`${endpoint}/${copied.id}`,200);
  assert.deepEqual(copiedDetails.revision.body,bodyAtLimit);
  assert.equal(copiedDetails.revision.metadata.note,metadataAtLimit.note);

  const exact={...textDraft,slug:"qa-tepat-batas-byte",body:{blocks:["Isi uji 🗂️"]}};
  const encoded=JSON.stringify(exact);
  const raw=encoded+" ".repeat(64000-Buffer.byteLength(encoded));
  const oversized=await request(endpoint,413,{method:"POST",raw:raw+" "});
  assert.equal(oversized.error.code,"BODY_TOO_LARGE");
  await request(endpoint,201,{method:"POST",raw});
  const compact=JSON.stringify({...exact,slug:"qa-ukuran-unicode",body:{blocks:["界".repeat(21800)]}});
  assert.ok(compact.length<32000&&Buffer.byteLength(compact)>64000);
  assert.equal((await request(endpoint,413,{method:"POST",raw:compact})).error.code,"BODY_TOO_LARGE");

  const longSteps=Array.from({length:12},(_,index)=>({id:randomUUID(),text:`Langkah ${index+1}. `+"U".repeat(1770),warning:"",minutes:1}));
  const long={...fixture,slug:"qa-tutorial-dua-belas",title:"Audit dua belas langkah",body:{...fixture.body,steps:longSteps}};
  assert.ok(JSON.stringify(long.body).length>20000);
  const guide=await create(long);
  const longDraft=await request(`${endpoint}/${guide.id}`,200);
  assert.deepEqual(longDraft.revision.body.steps,longSteps);

  const neutral={...fixture.body,symptoms:"Kartu uji belum terurut.",solutions:"Tata ulang kartu latihan.",verification:"Bandingkan urutan kartu.",
    tools:[{id:randomUUID(),text:"Kartu warna sintetis"}],
    steps:[{id:randomUUID(),text:"Urutkan kartu warna pada meja uji.",warning:"",minutes:1}]};
  const risky={...fixture,slug:"qa-k3-sintetis",title:"Fixture netral untuk pengujian K3",body:neutral,
    metadata:{...fixture.metadata,category:"kesehatan-p3k"}};
  const safety=await create(risky);
  await transition(safety.id,1,"submit",422);
  await transition(safety.id,1,"publish",403);
  const prepared={...neutral,steps:neutral.steps.map(step=>({...step,warning:"Pisahkan kartu uji terlebih dahulu."})),
    safety:{risk:"routine",stopWhen:"Hentikan latihan jika kartu belum lengkap.",sourcesChecked:false}};
  await update(safety.id,{title:risky.title,body:prepared,metadata:risky.metadata,expectedRevision:1});
  const noSourceCheck=await transition(safety.id,2,"submit",422);
  assert.match(noSourceCheck.error.message,/rujukan keselamatan/i);
  const ready={...prepared,safety:{...prepared.safety,sourcesChecked:true}};
  await update(safety.id,{title:risky.title,body:ready,metadata:risky.metadata,expectedRevision:2});
  await transition(safety.id,3,"submit");
  await transition(safety.id,3,"approve",422);
  // Simulate an existing approval from before the review column was added.
  await db.exec(`UPDATE madevi_content SET workflow_status='approved' WHERE id='${safety.id}'`);
  await transition(safety.id,3,"publish",422);
  await transition(safety.id,3,"approve",200,{safetyReviewed:true});
  await transition(safety.id,3,"publish");
  const published=await request(`/api/content/tutorial/${risky.slug}`,200,{publicRead:true});
  assert.equal(published.body.safety.stopWhen,ready.safety.stopWhen);
  assert.equal((await db.exec(`SELECT k3_approved_revision FROM madevi_moderation_events WHERE content_id='${safety.id}' AND k3_approved_revision IS NOT NULL`)).rows[0].k3_approved_revision,3);
  const duplicate=await request(`${endpoint}/${safety.id}/revisions`,200,{method:"POST",body:{revision:3,slug:"qa-k3-salin"}});
  await transition(duplicate.id,1,"submit");
  await transition(duplicate.id,1,"approve",422);
  await update(safety.id,{title:risky.title,body:{...ready,solutions:"Catat susunan kartu setelah latihan."},metadata:risky.metadata,expectedRevision:3});
  await transition(safety.id,4,"submit");
  await transition(safety.id,4,"approve",422);
  assert.equal((await request(`/api/content/tutorial/${risky.slug}`,200,{publicRead:true})).revision,3);
  await transition(safety.id,4,"archive");

  const flagged=await create({...risky,slug:"qa-k3-lintas",metadata:fixture.metadata,
    body:{...neutral,safety:{risk:"elevated",stopWhen:"",sourcesChecked:false}}});
  await transition(flagged.id,1,"submit",422);
  const legacy=await create({...risky,slug:"qa-k3-teks",type:"article",body:{blocks:["Urutkan kartu uji."]}});
  const legacyIssue=await transition(legacy.id,1,"submit",422);
  assert.match(legacyIssue.error.message,/Tutorial terstruktur/);
  console.log("Audit editorial API lulus: batas karakter dan byte, 12 langkah, salin revisi, dan K3 terikat persetujuan pemilik per revisi.");
}

export async function verifyEditorialLimitsUI({admin,origin,title="Audit dua belas langkah"}) {
  await admin.goto(origin+"/admin?panel=content&room=tutorial");
  const row=admin.getByText(title,{exact:true}).locator("../..");
  await row.getByRole("button",{name:"Ubah",exact:true}).click();
  const penultimateStep=admin.getByLabel("Instruksi 11",{exact:true});
  const lastStep=admin.getByLabel("Instruksi 12",{exact:true});
  await lastStep.waitFor();
  assert.match(await lastStep.inputValue(),/^Langkah 12\./);
  const save=admin.getByRole("button",{name:"Simpan revisi"});
  const budget=admin.locator("#editorial-budget");
  assert.match(await budget.innerText(),/karakter JSON.*byte UTF-8/);
  const oversized="界".repeat(1880);
  for(let index=1;index<=12;index++){
    await admin.getByLabel(`Instruksi ${index}`,{exact:true}).fill(oversized);
  }
  assert.equal(await save.getAttribute("aria-disabled"),"true");
  await save.focus();
  await admin.keyboard.press("Enter");
  const issue=admin.locator("#editorial-limit");
  await issue.waitFor();
  await admin.waitForFunction(()=>document.activeElement?.id==="editorial-limit");
  assert.match(await issue.innerText(),/64\.000 byte UTF-8/);
  assert.equal(await lastStep.inputValue(),oversized);
  const axe=await new AxeBuilder({page:admin}).include("form").withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
  assert.deepEqual(axe.violations.map(({id,nodes})=>({id,targets:nodes.map(node=>node.target)})),[]);
  // Shorten two instructions so the remaining UTF-8 budget also covers the rest of the form.
  await penultimateStep.fill("Langkah 11. Periksa hasil uji.");
  const lastText="Langkah 12. Catat hasil uji.";
  await lastStep.fill(lastText);
  await issue.waitFor({state:"hidden"});
  assert.equal(await save.getAttribute("aria-disabled"),null);
  await save.click();
  await row.getByText("tutorial · draft · revisi 2",{exact:true}).waitFor();
  await row.getByRole("button",{name:"Ubah",exact:true}).click();
  await lastStep.waitFor();
  assert.equal(await lastStep.inputValue(),lastText);
  assert.equal(await admin.getByLabel("Instruksi 1",{exact:true}).inputValue(),oversized);
  console.log("Editor Tutorial Chromium lulus: batas byte, fokus pesan via keyboard, dan urutan isian setelah simpan ulang.");
}
