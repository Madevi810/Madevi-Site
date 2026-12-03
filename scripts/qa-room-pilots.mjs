import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import tutorial from "../database/seeds/tutorial-cadangan.json" with {type:"json"};
import school from "../database/seeds/school-pecahan.json" with {type:"json"};
import exploreDraft from "../database/seeds/explore-gaya-apung.json" with {type:"json"};
import writerDraft from "../database/seeds/tutorial-pulihkan-versi-writer.json" with {type:"json"};
import { sessionCookies } from "./qa-browser.mjs";

function api(origin) {
  return async (path,status,{cookie,method="GET",body,from=origin}={})=>{
    const response=await fetch(origin+path,{method,headers:{...(cookie?{cookie}:{}),
      ...(method==="GET"?{}:{origin:from,"content-type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body)});
    const raw=await response.text();
    assert.equal(response.status,status,`${method} ${path}: ${raw.slice(0,350)}`);
    return JSON.parse(raw);
  };
}

function editorial(request,adminCookie) {
  const send=(path,body,status=200,method="POST")=>request(`/api/admin/content${path}`,status,{cookie:adminCookie,method,body});
  const transition=(id,revision,action,status=200)=>send(`/${id}`,{action,expectedRevision:revision},status);
  return {
    create:(fixture,body)=>send("",{...fixture,body},201),
    revise:(id,fixture,body,expectedRevision)=>send(`/${id}`,{title:fixture.title,metadata:fixture.metadata,body,expectedRevision},200,"PATCH"),
    transition,
    async publish(id,revision){for(const action of ["submit","approve","publish"])await transition(id,revision,action);},
  };
}

export async function verifyEditorialPilots({origin,adminCookie,learnerCookie,userCookie}) {
  const request=api(origin);
  const owner=editorial(request,adminCookie);
  const tutorialPath=`/api/content/tutorial/${tutorial.slug}`;
  const incomplete={...tutorial.body,verification:""};
  const {id:tutorialId}=await owner.create(tutorial,incomplete);
  await owner.transition(tutorialId,1,"submit",422);
  await request(tutorialPath,404);
  await owner.revise(tutorialId,tutorial,tutorial.body,1);
  await owner.publish(tutorialId,2);
  assert.deepEqual((await request(tutorialPath,200)).body,tutorial.body);
  const tutorialQuery=`/api/content?space=tutorial&category=${tutorial.metadata.category}&difficulty=`;
  assert.equal((await request(tutorialQuery+"easy",200)).items[0].slug,tutorial.slug);
  assert.equal((await request(tutorialQuery+"advanced",200)).total,0);
  const reversed={...tutorial.body,steps:[...tutorial.body.steps].reverse()};
  await owner.revise(tutorialId,tutorial,reversed,2);
  assert.deepEqual((await request(tutorialPath,200)).body.steps,tutorial.body.steps);
  await owner.publish(tutorialId,3);
  assert.deepEqual((await request(tutorialPath,200)).body.steps,reversed.steps);
  await owner.revise(tutorialId,tutorial,tutorial.body,3);
  await owner.publish(tutorialId,4);
  console.log("F2 lulus: validasi draf, versi publik, urutan langkah, kategori dan kesulitan.");

  const schoolPath=`/api/content/school/${school.slug}`;
  const quizPath=`/api/school/${school.slug}/quiz`;
  const {id:schoolId}=await owner.create(school,{...school.body,questions:[]});
  await owner.transition(schoolId,1,"submit",422);
  await owner.revise(schoolId,school,school.body,1);
  await owner.publish(schoolId,2);
  const publication=await request(schoolPath,200);
  assert.deepEqual(publication.body.questions,school.body.questions.map(({prompt,options})=>({prompt,options})));
  assert.ok(!JSON.stringify(publication).includes(school.body.questions[0].explanation));
  assert.ok((await request("/api/content?space=school&q=Pecahan",200)).items.some(item=>item.slug===school.slug));
  await request(quizPath,401);
  const answers=school.body.questions.map(item=>item.answer);
  const submit=(cookie,revision,answers,status=200)=>request(quizPath,status,{cookie,method:"POST",body:{revision,answers}});
  await submit("",2,answers,401);
  await submit(learnerCookie,2,answers.slice(0,4),400);
  await request(quizPath,403,{cookie:learnerCookie,method:"POST",from:"https://test.example.invalid",body:{revision:2,answers}});
  const bad=answers.map(answer=>(answer+1)%3);
  assert.equal((await submit(learnerCookie,2,bad)).passed,false);
  const result=await submit(learnerCookie,2,answers);
  assert.equal(result.score,5);assert.equal(result.passed,true);assert.equal(result.feedback[0].explanation,school.body.questions[0].explanation);
  await submit(learnerCookie,2,bad);
  assert.deepEqual(await request(quizPath,200,{cookie:learnerCookie}),{revision:2,bestScore:5,attempts:3});
  assert.deepEqual(await request(quizPath,200,{cookie:userCookie}),{revision:2,bestScore:null,attempts:null});
  const changed={...school.body,questions:school.body.questions.map(question=>({...question,answer:(question.answer+1)%3}))};
  await owner.revise(schoolId,school,changed,2);
  assert.equal((await request(quizPath,200,{cookie:learnerCookie})).bestScore,5);
  await owner.publish(schoolId,3);
  await submit(learnerCookie,2,answers,409);
  assert.deepEqual(await request(quizPath,200,{cookie:learnerCookie}),{revision:3,bestScore:null,attempts:null});
  await owner.revise(schoolId,school,school.body,3);
  await owner.publish(schoolId,4);
  console.log("F4 lulus: daftar dan baca bab, kunci privat, penilaian, isolasi akun dan progres per revisi.");
  return {tutorialId,schoolId};
}

export async function verifyEditorialDrafts({origin,adminCookie}) {
  const request=api(origin);
  const owner=editorial(request,adminCookie);
  for(const draft of [exploreDraft,writerDraft]) {
    const {space,slug,body,metadata,title}=draft;
    const query=new URLSearchParams({space,q:title,category:metadata.category});
    if(metadata.difficulty) query.set("difficulty",metadata.difficulty);
    const list=`/api/content?${query}`;
    const published=`/api/content/${space}/${slug}`;
    const pagePath=`/baca/${space}/${slug}`;
    const searchPath=`/cari?${new URLSearchParams({q:title})}`;
    const roomPath=`/ruang/${space}?${query}`;
    const html=async path=>{
      const response=await fetch(origin+path);
      assert.equal(response.status,200,path);
      return response.text();
    };
    const {id}=await owner.create(draft,body);
    assert.deepEqual((await request(`/api/admin/content/${id}`,200,{cookie:adminCookie})).revision.body,body);
    await request(published,404);
    assert.equal((await request(list,200)).total,0);
    await owner.publish(id,1);
    assert.deepEqual((await request(published,200)).body,body);
    assert.equal((await request(list,200)).items[0].slug,slug);
    if(metadata.difficulty) {
      query.set("difficulty","advanced");
      assert.equal((await request(`/api/content?${query}`,200)).total,0);
    }
    for(const path of [searchPath,roomPath]) assert.ok((await html(path)).includes(`href="${pagePath}"`));
    await owner.revise(id,{...draft,title:`Draf revisi ${title}`},body,1);
    assert.equal((await request(published,200)).title,title);
    await owner.transition(id,2,"archive");
    await request(published,404);
    assert.equal((await request(list,200)).total,0);
    assert.ok(!(await html(searchPath)).includes(`href="${pagePath}"`));
  }
  console.log("Dua draf editorial lulus: simpan, baca ulang, filter, pencarian judul, revisi publik dan arsip pada PostgreSQL uji.");
}

export async function verifyLinePilot({origin,adminCookie,learnerCookie,userCookie,db,image}) {
  const request=api(origin);
  const a={cookie:userCookie},b={cookie:learnerCookie};
  const owner=editorial(request,adminCookie);
  const get=(other,handle,status=200)=>request(`/api/line${handle?`?handle=${handle}`:""}`,status,other);
  const action=(actor,action,handle,status=200,extra={})=>request("/api/line",status,{...actor,method:"POST",body:{action,handle,...extra}});
  const profile=(actor,visibility)=>request("/api/line",200,{...actor,method:"PATCH",body:{name:"Profil Uji",bio:"Biodata sintetis",visibility}});
  await get({},null,404);
  await get({cookie:adminCookie},null,404);
  await get(a,null,404);
  await db.exec(`INSERT INTO madevi_line_members(user_id,handle,display_name,visibility)
    SELECT id,CASE username WHEN 'madevi-user' THEN 'line-alfa' ELSE 'line-beta' END,'Profil Uji',
      CASE username WHEN 'madevi-user' THEN 'private' ELSE 'pilot' END
    FROM "user" WHERE username IN ('madevi-user','learner-test')`);
  await get(b,"line-alfa",404);
  assert.equal((await get(a,"line-beta")).handle,"line-beta");
  await request("/api/line",403,{...a,from:"https://test.example.invalid",method:"PATCH",body:{name:"Uji",bio:"",visibility:"pilot"}});
  await action(a,"request","line-beta");
  await action(a,"accept","line-beta",409);
  assert.deepEqual((await get(b)).connections,[{handle:"line-alfa",state:"incoming"}]);
  await action(b,"accept","line-alfa");
  await profile(a,"friends");await profile(b,"friends");
  assert.equal((await get(b,"line-alfa")).bio,"Biodata sintetis");
  assert.equal((await get(a,"line-beta")).bio,"Biodata sintetis");
  await action(b,"remove","line-alfa");
  await get(a,"line-beta",404);
  await profile(a,"pilot");
  await action(b,"request","line-alfa");
  const [accepted,blocked,read]=await Promise.allSettled([
    fetch(`${origin}/api/line`,{method:"POST",headers:{origin,cookie:a.cookie,"content-type":"application/json"},
      body:JSON.stringify({action:"accept",handle:"line-beta"})}),
    action(b,"block","line-alfa"),
    fetch(`${origin}/api/line?handle=line-alfa`,{headers:{cookie:b.cookie}}),
  ]);
  assert.equal(blocked.status,"fulfilled");
  assert.ok(accepted.status==="fulfilled"&&[200,404].includes(accepted.value.status));
  assert.ok(read.status==="fulfilled"&&[200,404].includes(read.value.status));
  await get(b,"line-alfa",404);await get(a,"line-beta",404);
  const overview=await get(a);
  assert.deepEqual(overview.connections,[]);assert.deepEqual(overview.blocked,[]);
  assert.deepEqual((await get(b)).blocked,["line-alfa"]);
  const report={message:"Laporan Line dengan akun sintetis.",requestId:randomUUID()};
  await action(b,"report","line-alfa",200,report);
  await action(b,"report","line-alfa",200,report);
  const adminReports=await request("/api/admin/reports?status=new",200,{cookie:adminCookie});
  assert.equal(adminReports.reports.filter(row=>row.body===report.message&&row.line_subject==="line-alfa").length,1);
  await request("/api/admin/reports",403,a);
  await action(b,"unblock","line-alfa");
  assert.deepEqual((await get(a)).connections,[]);
  assert.deepEqual((await get(b)).connections,[]);
  assert.equal((await get(b,"line-alfa")).handle,"line-alfa");

  const mediaId=randomUUID();
  const media=new FormData();
  media.set("id",mediaId);media.set("name","Lampiran Line sintetis");media.set("visibility","public");
  media.set("file",new Blob([image],{type:"image/png"}),"line.png");
  assert.equal((await fetch(origin+"/api/admin/media",{method:"POST",headers:{origin,cookie:adminCookie},body:media})).status,201);
  const {id}=await owner.create({space:"line",type:"article",title:"Konten Line sintetis",slug:"qa-line",
    metadata:{mediaIds:[mediaId]}},{blocks:["Lampiran sintetis"]});
  for(const action of ["submit","approve"])await owner.transition(id,1,action);
  await owner.transition(id,1,"publish",403);
  // Simulates a legacy published row already present before the new public gate.
  await db.exec("UPDATE madevi_content SET published_revision=1,workflow_status='published' WHERE space='line' AND slug='qa-line'");
  assert.equal((await request("/api/content?q=Konten%20Line",200)).total,0);
  await request("/api/content/line/qa-line",404);
  assert.equal((await fetch(origin+"/baca/line/qa-line")).status,404);
  assert.equal((await fetch(origin+`/api/media/${mediaId}`)).status,404);
  console.log("F5 lulus: akses anggota saja, profil privat, relasi serentak, blokir, laporan, dan gerbang konten serta media.");
}

export async function verifyRoomPilotPages({browser,origin,adminCookie,learnerCookie,logoutCookie,tutorialId,schoolId}) {
  const viewer=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
  const learner=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
  const owner=await browser.newContext({viewport:{width:1440,height:900}});
  const shot=async (page,file)=>{
    if(process.env.MADEVI_TEST_ROOM_SHOTS==="1")await page.screenshot({path:`docs/screenshots/${file}.png`,animations:"disabled"});
  };
  async function checkPage(page,label) {
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),`overflow: ${label}`);
    const result=await new AxeBuilder({page}).include("main").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
    assert.deepEqual(result.violations.map(({id,nodes})=>({id,targets:nodes.map(node=>node.target)})),[],label);
  }
  async function checkLayouts(page,label) {
    const viewport=page.viewportSize();
    for(const theme of ["light","dark"]) {
      await page.evaluate(value=>{document.documentElement.dataset.theme=value;},theme);
      for(const width of [320,1440]) {
        await page.setViewportSize({width,height:viewport.height});
        await checkPage(page,`${label} ${theme} ${width}px`);
      }
    }
    await page.evaluate(()=>{document.documentElement.dataset.theme="light";});
    await page.setViewportSize(viewport);
  }
  try {
    await learner.addCookies(sessionCookies(learnerCookie,origin));
    await owner.addCookies(sessionCookies(adminCookie,origin));
    const page=await viewer.newPage(), signed=await learner.newPage(), admin=await owner.newPage();
    await page.goto(`${origin}/ruang/tutorial`);
    await page.getByLabel("Kategori",{exact:true}).fill(tutorial.metadata.category);
    await page.getByLabel("Kesulitan").selectOption("easy");
    await page.getByRole("button",{name:"Terapkan filter"}).click();
    await page.getByRole("link",{name:new RegExp(tutorial.title)}).click();
    await page.getByRole("heading",{name:"Verifikasi",exact:true}).waitFor();
    const first=page.getByRole("checkbox",{name:tutorial.body.steps[0].text});
    await first.focus();await page.keyboard.press("Space");
    await page.reload();await first.waitFor();
    await page.waitForFunction(()=>[...document.querySelectorAll("main input[type=checkbox]")].some(input=>input.checked));
    assert.equal(await first.isChecked(),true);
    const warned=tutorial.body.steps.find(step=>step.warning);
    const step=page.getByRole("checkbox",{name:warned.text}).locator("xpath=ancestor::li");
    const stepText=await step.innerText();
    assert.ok(stepText.includes(warned.warning)&&stepText.indexOf(warned.warning)<stepText.indexOf(warned.text));
    await checkLayouts(page,"Tutorial");
    const accessibilitySession=await viewer.newCDPSession(page);
    try {
      const {nodes}=await accessibilitySession.send("Accessibility.getFullAXTree");
      assert.ok(nodes.some(node=>node.role?.value==="checkbox"&&node.name?.value===tutorial.body.steps[0].text));
      assert.ok(nodes.some(node=>node.role?.value==="heading"&&node.name?.value==="Verifikasi"));
    } finally {await accessibilitySession.detach();}
    await page.getByRole("heading",{name:"Langkah rinci"}).scrollIntoViewIfNeeded();await shot(page,"tutorial-ceklis");
    await admin.goto(`${origin}/admin?panel=content&room=tutorial`);
    const row=admin.getByText(tutorial.title,{exact:true}).locator("../..");
    await row.getByRole("button",{name:"Ubah",exact:true}).click();
    assert.equal(await admin.getByLabel("Instruksi 1",{exact:true}).inputValue(),tutorial.body.steps[0].text);
    await row.getByRole("button",{name:"Revisi dan pratinjau"}).click();
    await admin.getByRole("button",{name:/Revisi 3/}).click();
    await admin.waitForFunction(text=>document.querySelector("article ol > li")?.textContent?.includes(text),tutorial.body.steps.at(-1).text);

    await page.setViewportSize({width:1440,height:900});
    await page.goto(`${origin}/ruang/tools`);
    await page.getByRole("link",{name:"Konverter satuan panjang"}).click();
    await page.getByText("Hasil 2,54 cm",{exact:true}).waitFor();
    await page.getByLabel("Panjang",{exact:true}).fill("2,5");
    await page.getByLabel("Dari satuan").selectOption("ft");
    await page.getByLabel("Ke satuan").selectOption("mm");
    await page.getByText("Hasil 762 mm",{exact:true}).waitFor();
    await checkLayouts(page,"Konverter");
    await shot(page,"konverter-panjang");
    await page.getByLabel("Panjang",{exact:true}).fill("1e8");
    await page.getByRole("status").getByText(/1–12 digit/).waitFor();
    await page.setViewportSize({width:390,height:844});
    await checkPage(page,"Konverter mobile");

    await page.goto(`${origin}/baca/school/${school.slug}`);
    await page.getByText("Masuk melalui tab Profil di menu untuk menjawab latihan dan menyimpan progres.").waitFor();
    assert.equal(await page.getByRole("button",{name:"Kirim jawaban"}).isDisabled(),true);
    assert.ok(!(await page.content()).includes(school.body.questions[0].explanation));
    await signed.goto(`${origin}/baca/school/${school.slug}`);
    for(const [index,{answer}] of school.body.questions.entries())await signed.getByRole("group",{name:new RegExp(`^${index+1}\\.`)}).getByRole("radio").nth(answer).check();
    await signed.getByRole("button",{name:"Kirim jawaban"}).click();
    await signed.getByRole("heading",{name:"Hasil latihan 5/5"}).waitFor();
    await signed.getByText(school.body.questions[0].explanation,{exact:false}).waitFor();
    await checkLayouts(signed,"School");
    await signed.getByRole("heading",{name:"Hasil latihan 5/5"}).scrollIntoViewIfNeeded();await shot(signed,"school-hasil-kuis");
    await signed.reload();
    await signed.getByText(/Skor latihan terbaik 5\/5 · Target latihan tercapai/).waitFor();
    await admin.goto(`${origin}/admin?panel=content&room=school`);
    await admin.getByText(school.title,{exact:true}).locator("../..").getByRole("button",{name:"Ubah",exact:true}).click();
    assert.equal(await admin.getByLabel("Versi materi").inputValue(),school.body.edition);
    assert.equal(await admin.getByLabel("Kunci jawaban").first().inputValue(),String(school.body.questions[0].answer));

    await page.goto(`${origin}/ruang/line`);
    await page.getByText("Madevi Line masih tertutup.",{exact:true}).waitFor();
    await checkLayouts(page,"Line publik");
    await shot(page,"line-tertutup");
    await signed.goto(`${origin}/ruang/line`);
    await signed.getByLabel("Nama pengguna Line").fill("line-alfa");
    await signed.getByRole("button",{name:"Cari nama pengguna"}).click();
    await signed.getByRole("heading",{name:"Profil Uji @line-alfa",exact:true}).waitFor();
    await signed.getByRole("button",{name:"Ajukan pertemanan ke @line-alfa"}).click();
    await signed.getByText(/@line-alfa · Permintaan dikirim/).waitFor();
    await checkLayouts(signed,"Line pilot");
    await shot(signed,"line-pilot");
    await viewer.addCookies(sessionCookies(logoutCookie,origin));
    await page.reload();
    await page.getByRole("heading",{name:"Profil saya @line-beta"}).waitFor();
    await page.getByRole("button",{name:"Buka menu"}).click();
    await page.getByRole("button",{name:"Profil",exact:true}).click();
    await page.getByRole("button",{name:"Keluar",exact:true}).click();
    await page.getByText("Madevi Line masih tertutup.",{exact:true}).waitFor();
    assert.equal(await page.getByRole("heading",{name:/Profil saya/}).count(),0);

    const request=api(origin);
    const ownerApi=editorial(request,adminCookie);
    await ownerApi.transition(tutorialId,4,"archive");
    await request(`/api/content/tutorial/${tutorial.slug}`,404);
    await ownerApi.transition(schoolId,4,"archive");
    await request(`/api/school/${school.slug}/quiz`,404,{cookie:learnerCookie});
    console.log("F2–F5 lulus Chromium: panel, ceklis keyboard, rumus, kuis, Line tertutup, ponsel/desktop dan axe.");
  } finally {
    await Promise.all([viewer.close(),learner.close(),owner.close()]);
  }
}
