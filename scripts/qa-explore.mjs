import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import pilot from "../database/seeds/explore-fotosintesis.json" with {type:"json"};
import { sessionCookies } from "./qa-browser.mjs";

export async function verifyExploreArticle({browser,origin,adminCookie,image}) {
  const owner = await browser.newContext({viewport:{width:1440,height:900}});
  const viewer = await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
  try {
    await owner.addCookies(sessionCookies(adminCookie,origin));
    const admin = await owner.newPage();
    const page = await viewer.newPage();
    const roomPath = "/ruang/explore";
    const articlePath = `/baca/explore/${pilot.slug}`;
    const mediaId = randomUUID();
    const mediaPath = `/api/media/${mediaId}`;
    const upload = await admin.request.post(`${origin}/api/admin/media`,{
      headers:{origin},multipart:{id:mediaId,name:"Ilustrasi untuk uji Explore",visibility:"public",
        file:{name:"ilustrasi.png",mimeType:"image/png",buffer:image}},
    });
    assert.equal(upload.status(),201,await upload.text());

    await admin.goto(`${origin}/admin?panel=content&room=explore`);
    const editor = admin.locator("form").filter({has:admin.getByLabel("Slug")});
    await editor.getByLabel("Slug").fill(pilot.slug);
    await editor.getByLabel("Judul",{exact:true}).fill(pilot.title);
    await editor.getByLabel("Kategori",{exact:true}).selectOption(pilot.metadata.category);
    await editor.getByLabel("Ringkasan").fill(pilot.metadata.description);
    await editor.getByLabel(/^Rujukan,/).fill(pilot.metadata.sources.map(({title,url})=>`${title} | ${url}`).join("\n"));
    await editor.getByLabel(/^ID media publik/).fill(mediaId);
    for (const label of ["Penjelasan konsep","Fungsi dan peran","Contoh"]) {
      await editor.getByLabel(label,{exact:true}).fill("Paragraf draf singkat.");
    }
    const row = () => admin.getByText(pilot.title,{exact:true}).locator("../..");
    await editor.getByRole("button",{name:"Simpan draf"}).click();
    await row().getByText("explore · draft · revisi 1",{exact:true}).waitFor();
    await row().getByRole("button",{name:"Ajukan"}).click();
    await admin.getByText("Isi artikel Explore memerlukan minimal 700 kata.",{exact:true}).waitFor();
    assert.equal((await page.request.get(`${origin}${articlePath}`)).status(),404);
    assert.equal((await page.request.get(`${origin}${mediaPath}`)).status(),404);

    await row().getByRole("button",{name:"Ubah",exact:true}).click();
    assert.equal(await editor.getByLabel("Ringkasan").inputValue(),pilot.metadata.description);
    for (const [label,key] of [["Penjelasan konsep","concept"],["Fungsi dan peran","purpose"],["Contoh","examples"]]) {
      await editor.getByLabel(label,{exact:true}).fill(pilot.body[key].join("\n\n"));
    }
    await editor.getByRole("button",{name:"Simpan revisi"}).click();
    await row().getByText("explore · draft · revisi 2",{exact:true}).waitFor();
    await row().getByRole("button",{name:"Revisi dan pratinjau"}).click();
    const preview = admin.locator("article").filter({has:admin.getByRole("heading",{name:pilot.title,exact:true})});
    await preview.getByText(pilot.body.examples.at(-1),{exact:true}).waitFor();
    assert.equal(await preview.getByRole("link",{name:pilot.metadata.sources[0].title}).getAttribute("href"),pilot.metadata.sources[0].url);
    await admin.getByRole("button",{name:"Tutup riwayat"}).click();
    for (const action of ["Ajukan","Setujui","Terbitkan"]) await row().getByRole("button",{name:action,exact:true}).click();
    await row().getByText("explore · published · revisi 2",{exact:true}).waitFor();

    await page.goto(`${origin}${roomPath}`);
    await page.getByLabel("Kategori",{exact:true}).fill(pilot.metadata.category);
    await page.getByRole("button",{name:"Terapkan filter"}).click();
    await page.waitForURL(url=>url.searchParams.get("category")===pilot.metadata.category);
    await page.getByRole("link",{name:`${pilot.title} · Biologis`}).waitFor();
    await page.goto(`${origin}/cari?q=fotosintesis`);
    await page.getByRole("link",{name:`${pilot.title} · Biologis`}).click();
    await page.getByRole("heading",{name:pilot.title,level:1}).waitFor();
    const article = page.getByRole("article");
    for (const label of ["Penjelasan konsep","Fungsi dan peran","Contoh","Rujukan"]) {
      await article.getByRole("heading",{name:label,exact:true}).waitFor();
    }
    for (const {title,url} of pilot.metadata.sources) {
      assert.equal(await article.getByRole("link",{name:title}).getAttribute("href"),url);
    }
    await article.getByText(/^\d+ menit baca$/).waitFor();
    await article.getByText("Video belum tersedia.").waitFor();
    const tab = article.getByRole("tab",{name:"Materi",selected:true});
    await tab.focus();
    await page.keyboard.press("Tab");
    assert.equal(await article.getByRole("tabpanel").evaluate(panel=>panel===document.activeElement),true);
    assert.equal(await article.getAttribute("lang"),"id");
    const accessibilitySession = await viewer.newCDPSession(page);
    try {
      const {nodes} = await accessibilitySession.send("Accessibility.getFullAXTree");
      assert.ok(nodes.some(node=>node.role?.value==="heading"&&node.name?.value===pilot.title));
      assert.ok(nodes.some(node=>node.role?.value==="tab"&&node.name?.value==="Materi"));
      assert.ok(nodes.some(node=>node.role?.value==="link"&&node.name?.value===pilot.metadata.sources[0].title));
    } finally {
      await accessibilitySession.detach();
    }
    assert.equal((await page.request.get(`${origin}${mediaPath}`)).status(),200);
    const published = await (await page.request.get(`${origin}/api/content/explore/${pilot.slug}`)).json();
    assert.deepEqual(published.body,pilot.body);

    for (const theme of ["light","dark"]) {
      await page.evaluate(value=>localStorage.setItem("madevi-theme",value),theme);
      await page.reload();
      await page.waitForFunction(value=>document.documentElement.dataset.theme===value,theme);
      for (const viewport of [{width:320,height:844},{width:1440,height:900}]) {
        await page.setViewportSize(viewport);
        await page.waitForFunction(width=>window.innerWidth===width,viewport.width);
        const layout = await page.evaluate(()=>{
          const {clientWidth,scrollWidth}=document.documentElement;
          const overflow=[...document.querySelectorAll("body *")].filter(node=>node.getBoundingClientRect().right>clientWidth+1)
            .slice(0,8).map(node=>node.tagName);
          return {clientWidth,scrollWidth,overflow};
        });
        assert.ok(layout.scrollWidth<=layout.clientWidth,`${theme}, ${viewport.width}px: ${JSON.stringify(layout)}`);
        const accessibility = await new AxeBuilder({page}).include("main").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
        assert.deepEqual(accessibility.violations.map(({id})=>id),[],`${theme}, ${viewport.width}px`);
      }
    }

    await row().getByRole("button",{name:"Ubah",exact:true}).click();
    assert.equal(await editor.getByLabel("Fungsi dan peran").inputValue(),pilot.body.purpose.join("\n\n"));
    assert.equal(await editor.getByLabel(/^ID media publik/).inputValue(),mediaId);
    const privateTitle = "Revisi privat fotosintesis";
    await editor.getByLabel("Judul",{exact:true}).fill(privateTitle);
    await editor.getByLabel(/^ID media publik/).fill("");
    await editor.getByRole("button",{name:"Simpan revisi"}).click();
    const privateRow = admin.getByText(privateTitle,{exact:true}).locator("../..");
    await privateRow.getByText("explore · draft · revisi 3",{exact:true}).waitFor();
    assert.match(await (await page.request.get(`${origin}${articlePath}`)).text(),/Apa Itu Fotosintesis/);
    assert.doesNotMatch(await (await page.request.get(`${origin}/cari?q=Revisi+privat+fotosintesis`)).text(),/href="\/baca\/explore\/apa-itu-fotosintesis"/);
    assert.equal((await page.request.get(`${origin}${mediaPath}`)).status(),200);
    admin.once("dialog",dialog=>dialog.accept());
    await privateRow.getByRole("button",{name:"Arsipkan",exact:true}).click();
    await privateRow.getByText("explore · archived · revisi 3",{exact:true}).waitFor();
    assert.equal((await page.request.get(`${origin}${articlePath}`)).status(),404);
    assert.equal((await page.request.get(`${origin}${mediaPath}`)).status(),404);
    await page.goto(`${origin}/cari?q=fotosintesis`);
    await page.getByText("Tidak ada konten yang cocok.",{exact:true}).waitFor();
    await page.goto(`${origin}${roomPath}?category=biologis`);
    await page.getByText("Tidak ada konten yang cocok.",{exact:true}).waitFor();
    console.log("Explore lulus: draf, revisi, terbit, pencarian, filter, baca, akses lampiran, arsip, keyboard dan axe.");
  } finally {
    await Promise.all([viewer.close(),owner.close()]);
  }
}
