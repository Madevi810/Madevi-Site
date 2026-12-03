"use client";

import { useEffect, useRef, useState } from "react";
import { AdminRequestError, adminJson, adminRequest, localDate, splitLines, useAdminData } from "./admin-data";
import { TutorialEditor, TutorialReading } from "./tutorial";
import { ChapterEditor,ChapterText } from "./school";
import { chapterBody,emptyChapter,publicChapter,schoolType } from "@/lib/school";
import { difficulties, emptyTutorial, tutorialBody, tutorialCategories, tutorialNeedsSafetyReview, tutorialType } from "@/lib/tutorial";
import { editorialLimits,editorialSizeIssue,measureEditorial } from "@/lib/editorial-size";
import { ExploreArticleSections } from "./explore-article";
import { rooms } from "@/lib/rooms";
import { ShopProductEditor } from "./admin-shop-product";
import { ShopProductDetails } from "./shop-product";
import { emptyShopProduct, isShopCategory, shopCategories, shopProductBody, shopProductType } from "@/lib/shop";
import { editorialMetadata } from "@/lib/content-metadata";
import { exploreArticleBody, exploreArticleFormat, exploreArticleType, exploreCategories, exploreMinimumWords, exploreSections, exploreWordCount, type ExploreArticle } from "@/lib/explore-article";
import { adminTitle, adminPanel, userRow, fieldLabel, inputControl, textAreaControl, formLayout, statusMessage, primaryButton, outlineButton, textButton } from "./styles";
type Item = {
  id: string;
  space: string;
  type: string;
  slug: string;
  title: string;
  workflow_status: string;
  latest_revision: number;
  deleted_at: string | null;
  body: {
    blocks?: unknown;
  };
  metadata: Record<string, unknown>;
};
type ResponseData = {
  items?: Item[];
  total?: number;
  error?: {
    message?: string;
  };
};
type LatestContent = Pick<Item,"latest_revision"|"workflow_status"> & {
  revision: {title:string;body:unknown;metadata:Record<string,unknown>};
};
const emptyExploreText = { concept:"", purpose:"", examples:"" };

function splitParagraphs(text:string) {
  return text.split(/\n\s*\n/).map(paragraph=>paragraph.trim()).filter(Boolean);
}

function needsK3(row:Item) {
  if (row.type!==tutorialType) return false;
  const parsed=tutorialBody.safeParse(row.body);
  return parsed.success&&tutorialNeedsSafetyReview(parsed.data,typeof row.metadata.category==="string"?row.metadata.category:undefined);
}

export function AdminContent({room}: {room?:string}) {
  const [filter, setFilter] = useState({q:"",category:"",tag:"",status:"",sort:"updated",order:"desc"});
  const [category,setCategory]=useState(""),[tags,setTags]=useState(""),[description,setDescription]=useState("");
  const [sources,setSources]=useState(""),[media,setMedia]=useState("");
  const [history,setHistory]=useState<Item|null>(null),[before,setBefore]=useState<number>(),[selected,setSelected]=useState<number>();
  const revisions=useAdminData<{items:{revision:number;title:string;created_at:string}[];next:number|null}>(history?`/api/admin/content/${history.id}/revisions${before?`?before=${before}`:""}`:"");
  const preview=useAdminData<{revision:{title:string;body:{blocks?:unknown[]};metadata:Record<string,unknown>}}>(history&&selected?`/api/admin/content/${history.id}?revision=${selected}`:"");
  const previewArticle=history?.type===exploreArticleType ? exploreArticleBody.safeParse(preview.data?.revision.body) : null;
  const previewTutorial=history?.type===tutorialType ? tutorialBody.safeParse(preview.data?.revision.body) : null;
  const previewSchool=history?.type===schoolType ? chapterBody.safeParse(preview.data?.revision.body) : null;
  const previewShop=history?.type===shopProductType ? shopProductBody.safeParse(preview.data?.revision.body) : null;
  const previewMetadata=previewArticle?.success ? editorialMetadata.safeParse(preview.data?.revision.metadata) : null;
  function setOption(key:keyof typeof filter,value:string) {
    setFilter(previous=>({...previous,[key]:value}));setPage(1);
  }
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [edit, setEdit] = useState<Item | null>(null);
  const [space, setSpace] = useState(room??"explore");
  const defaultType = room === "explore" ? exploreArticleType : room === "tutorial" ? tutorialType :
    room === "school" ? schoolType : room === "shop" ? shopProductType : "article";
  const [type, setType] = useState(defaultType);
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tutorial,setTutorial]=useState(emptyTutorial);
  const [chapter,setChapter]=useState(emptyChapter);
  const [shopProduct,setShopProduct]=useState(emptyShopProduct);
  const shopUpload=useRef<{file:File;id:string;name:string}|null>(null);
  const [photo,setPhoto]=useState<File|null>(null);
  const [storedPhoto,setStoredPhoto]=useState("");
  const [conflict,setConflict]=useState(false);
  const [latest,setLatest]=useState<LatestContent|null>(null);
  const limitsAlert=useRef<HTMLParagraphElement>(null);
  const [difficulty,setDifficulty]=useState("");
  const isTutorial=space==="tutorial" && type===tutorialType;
  const isSchool=space==="school" && type===schoolType;
  const isShop=space==="shop" && type===shopProductType;
  const [exploreText, setExploreText] = useState(emptyExploreText);
  const exploreBody: ExploreArticle | null = space === "explore" && type === exploreArticleType ? {
    format:exploreArticleFormat,
    concept:splitParagraphs(exploreText.concept),
    purpose:splitParagraphs(exploreText.purpose),
    examples:splitParagraphs(exploreText.examples),
  } : null;
  const product=isShop?shopProductBody.safeParse(shopProduct):null;
  const revisionBody=product?.success?product.data:isShop?shopProduct:
    isSchool?chapter:isTutorial?tutorial:exploreBody??{blocks:splitParagraphs(body)};
  function payload(mediaIds:string[]) {
    const metadata={...edit?.metadata,category:category.trim()||undefined,tags:tags.split(",").map(x=>x.trim()).filter(Boolean),
      description:isShop?undefined:description,...(isTutorial?{difficulty:difficulty||undefined}:{}),
      sources:isShop?undefined:splitLines(sources).map(line=>{const [title,url]=line.split(" | ");return {title,url};}),mediaIds};
    return edit?{title,body:revisionBody,metadata,expectedRevision:edit.latest_revision}:{space,type,slug,title,body:revisionBody,metadata};
  }
  function updateTutorialCategory(value:string) {
    setCategory(value);
    if(tutorial.safety) setTutorial({...tutorial,safety:{...tutorial.safety,sourcesChecked:false}});
  }
  function updateSources(value:string) {
    setSources(value);
    if(isTutorial&&tutorial.safety?.sourcesChecked) setTutorial({...tutorial,safety:{...tutorial.safety,sourcesChecked:false}});
  }
  // A new photo is represented by one UUID of the same serialized length as its future ID.
  const size=measureEditorial(payload(isShop&&photo?["00000000-0000-4000-8000-000000000000"]:splitLines(media)));
  const sizeIssue=editorialSizeIssue(size);
  const latestPhoto=latest&&Array.isArray(latest.revision.metadata.mediaIds)?latest.revision.metadata.mediaIds[0]:undefined;
  const latestProduct=latest?shopProductBody.safeParse(latest.revision.body):null;
  async function load(signal?: AbortSignal) {
    setLoading(true);
    try {
      const query=new URLSearchParams({limit:"25",page:String(page),trash:filter.status==="trash"?"only":"active"});
      if(room)query.set("space",room);
      for(const [key,value] of Object.entries(filter))if(value&&!(key==="status"&&value==="trash"))query.set(key,value);
      const r = await fetch(`/api/admin/content?${query}`, {cache:"no-store", signal});
      const data: ResponseData = await r.json();
      if (!r.ok) throw Error(data.error?.message || "Data tidak tersedia.");
      if (!signal?.aborted) { setItems(data.items || []);setTotal(data.total || 0); }
    } catch { if (!signal?.aborted) { setItems([]);setTotal(0);setMessage("Daftar konten belum tersedia."); } }
    finally { if (!signal?.aborted) setLoading(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [page,filter,room]);
  function reset() {
    setEdit(null);
    setSpace(room??"explore");
    setType(defaultType);
    setSlug("");
    setTitle("");
    setChapter(emptyChapter);
    setShopProduct(emptyShopProduct);
    shopUpload.current=null;
    setPhoto(null);setStoredPhoto("");setConflict(false);setLatest(null);
    setBody("");setExploreText(emptyExploreText);setTutorial(emptyTutorial);setDifficulty("");setCategory("");setTags("");setDescription("");setSources("");setMedia("");
  }
  function start(row: Item) {
    const article = row.type === exploreArticleType ? exploreArticleBody.safeParse(row.body) : null;
    const guide = row.type === tutorialType ? tutorialBody.safeParse(row.body) : null;
    const school = row.type === schoolType ? chapterBody.safeParse(row.body) : null;
    const product = row.type === shopProductType ? shopProductBody.safeParse(row.body) : null;
    shopUpload.current=null;
    setPhoto(null);setStoredPhoto("");setConflict(false);setLatest(null);
    if (product?.success) {
      setShopProduct(product.data);
    } else if (school?.success) {
      setChapter(school.data);
    } else if (guide?.success) {
      setTutorial(guide.data);
    } else if (article?.success) {
      setExploreText({
        concept:article.data.concept.join("\n\n"),
        purpose:article.data.purpose.join("\n\n"),
        examples:article.data.examples.join("\n\n"),
      });
      setBody("");
    } else {
      if (product || school || guide || article || !row.body || Object.keys(row.body).some(k => k !== "blocks") || !Array.isArray(row.body.blocks) || !row.body.blocks.every(x => typeof x === "string")) {
        setMessage("Format materi ini belum dapat diubah melalui formulir ini.");
        return;
      }
      setBody(row.body.blocks.join("\n\n"));
      setExploreText(emptyExploreText);
    }
    setEdit(row);
    setSpace(row.space);
    setType(row.type);
    setSlug(row.slug);
    setTitle(row.title);
    setDifficulty(typeof row.metadata.difficulty==="string"?row.metadata.difficulty:"");
    setCategory(typeof row.metadata.category==="string"?row.metadata.category:"");
    setTags(Array.isArray(row.metadata.tags)?row.metadata.tags.join(", "):"");
    setDescription(typeof row.metadata.description==="string"?row.metadata.description:"");
    setSources(Array.isArray(row.metadata.sources)?row.metadata.sources.map(link=>`${link.title} | ${link.url}`).join("\n"):"");
    setMedia(Array.isArray(row.metadata.mediaIds)?row.metadata.mediaIds.join("\n"):"");
    setMessage("");
  }
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if(sizeIssue) {limitsAlert.current?.focus();return;}
    if(conflict) return;
    const photoField=e.currentTarget.elements.namedItem("shop-image");
    setPending(true);
    setMessage("");
    let savingDraft=false;
    try {
      let mediaIds=splitLines(media);
      if (isShop) {
        if (!product?.success) throw Error("Periksa isian produk. Gunakan tautan afiliasi HTTPS.");
        const file=photo;
        if(file) {
          if (file.size>2_000_000||!["image/jpeg","image/png","image/webp"].includes(file.type)) throw Error("Pilih foto JPEG, PNG, atau WebP maksimal 2 MB.");
          const upload=shopUpload.current?.file===file?shopUpload.current:{file,id:crypto.randomUUID(),name:title.trim().slice(0,120)};
          shopUpload.current=upload;
          const form=new FormData();
          form.set("file",upload.file);form.set("name",upload.name);form.set("id",upload.id);form.set("visibility","public");
          const result=await adminRequest<{id:string;mime:string}>("/api/admin/media",{method:"POST",body:form});
          if(result.mime!=="image/webp") throw Error("Pilih berkas foto yang dapat ditampilkan.");
          mediaIds=[result.id];
          setMedia(result.id);
          setStoredPhoto(result.id);
          setPhoto(null);
          shopUpload.current=null;
          if(photoField instanceof HTMLInputElement)photoField.value="";
        }
      }
      savingDraft=true;
      const request=measureEditorial(payload(mediaIds));
      const issue=editorialSizeIssue(request);
      if(issue) throw Error(issue);
      await adminRequest(edit ? `/api/admin/content/${edit.id}` : "/api/admin/content", {
        method: edit ? "PATCH" : "POST",
        headers: {
          "content-type": "application/json"
        },
        body: request.serialized
      });
      reset();
      setMessage("Draf tersimpan.");
      await load();
    } catch (err) {
      if(savingDraft && isShop && edit && err instanceof AdminRequestError && err.status===409) {
        setConflict(true);setLatest(null);
      }
      setMessage(err instanceof Error ? err.message : "Konten tidak tersimpan.");
    } finally {
      setPending(false);
    }
  }
  async function loadConflictingRevision() {
    if(!edit||pending)return;
    setPending(true);
    try {
      setLatest(await adminRequest<LatestContent>(`/api/admin/content/${edit.id}`));
    } catch(error) {setMessage((error as Error).message);}
    finally {setPending(false);}
  }
  async function trash(row: Item, action: "trash" | "restore") {
    if (action === "trash" && !window.confirm("Pindahkan konten yang diarsipkan ke tempat sampah?")) return;
    setPending(true);
    try {
      const response = await fetch(`/api/admin/content/${row.id}/trash`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          action,
          expectedRevision: row.latest_revision
        })
      });
      if (!response.ok) throw Error("Konten belum dapat diproses.");
      setMessage(action === "trash" ? "Konten dipindahkan ke tempat sampah." : "Konten dipulihkan ke arsip.");
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Gagal.");
    } finally {
      setPending(false);
    }
  }
  async function transition(row: Item, action: string) {
    if (action === "archive" && !window.confirm("Arsipkan konten ini?")) return;
    const safetyReviewed=action==="approve"&&needsK3(row);
    if(safetyReviewed&&!window.confirm(`Konfirmasi tinjauan pemilik untuk revisi ${row.latest_revision}. Saya sudah memeriksa rujukan keselamatan, kondisi berhenti, dan peringatan sebelum tindakan terkait.`))return;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/content/${row.id}`, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          action,
          expectedRevision: row.latest_revision,
          ...(safetyReviewed?{safetyReviewed:true}:{})
        })
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error?.message || "Status tidak berubah.");
      setMessage("Status diperbarui.");
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Status tidak berubah.");
    } finally {
      setPending(false);
    }
  }
  async function copy() {
    if(!history||!selected)return;
    const slug=window.prompt("Slug draf salinan");
    if(!slug)return;
    await applyRevision({revision:selected,slug});
  }
  async function applyRevision(payload:unknown) {
    if(!history)return;
    setPending(true);
    try {
      await adminRequest(`/api/admin/content/${history.id}/revisions`,adminJson("POST",payload));
      setMessage("Draf tersimpan.");setHistory(null);await load();
    } catch(error){setMessage((error as Error).message);}
    finally{setPending(false);}
  }
  return <><div className={adminTitle}><div><h1>{room?rooms.find(item=>item.slug===room)?.name:"Konten"}</h1><p>Kelola draf dan penerbitan Madevi.</p></div></div>{message && <p className={statusMessage} role="status">{message}</p>}<section className={adminPanel}><h2>{edit ? "Ubah draf" : "Buat draf"}</h2><form className={formLayout} onSubmit={save}>
  <label className={fieldLabel}>Ruang<select className={inputControl} value={space} onChange={e=>{
    setSpace(e.target.value);
    if ((type===exploreArticleType && e.target.value!=="explore") || (type===tutorialType && e.target.value!=="tutorial") ||
        (type===schoolType && e.target.value!=="school") || (type===shopProductType && e.target.value!=="shop")) { setType("article"); setCategory(""); }
  }} disabled={Boolean(edit)||Boolean(room)}>{rooms.map(r=><option key={r.slug} value={r.slug}>{r.name}</option>)}</select></label>
  {space==="explore" && <label className={fieldLabel}>Format materi<select className={inputControl} value={exploreBody?exploreArticleType:"text"} disabled={Boolean(edit)} onChange={e=>{
    setType(e.target.value===exploreArticleType?exploreArticleType:"article");
    setCategory("");
  }}><option value="text">Teks umum</option><option value={exploreArticleType}>Artikel Explore</option></select></label>}
  {space==="tutorial" && <div className={fieldLabel}><label htmlFor="tutorial-format">Format tutorial</label><select id="tutorial-format" className={inputControl} value={isTutorial?tutorialType:"article"} disabled={Boolean(edit)} onChange={event=>{setType(event.target.value);setCategory("");}}><option value="article">Teks umum</option><option value={tutorialType}>Tutorial terstruktur</option></select></div>}
  {space==="school" && <label className={fieldLabel}>Format bab<select className={inputControl} value={isSchool?schoolType:"article"} disabled={Boolean(edit)} onChange={event=>{setType(event.target.value);setCategory("");}}><option value="article">Teks umum</option><option value={schoolType}>Bab dengan latihan formatif</option></select></label>}
  {space==="shop" && <label className={fieldLabel}>Format katalog<select className={inputControl} value={isShop?shopProductType:"article"} disabled={Boolean(edit)||pending} onChange={event=>{
    setType(event.target.value);setCategory("");setMedia("");shopUpload.current=null;setPhoto(null);setStoredPhoto("");
  }}><option value="article">Teks umum</option><option value={shopProductType}>Produk afiliasi</option></select></label>}
  {!exploreBody && !isTutorial && !isSchool && !isShop && <label className={fieldLabel}>Jenis<input className={inputControl} value={type} onChange={e=>setType(e.target.value)} pattern="[a-z][a-z0-9_-]{1,49}" disabled={Boolean(edit)} required/></label>}
  <label className={fieldLabel}>Slug<input className={inputControl} value={slug} onChange={e=>setSlug(e.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" disabled={Boolean(edit)} required/></label>
  <label className={fieldLabel}>{isShop?"Nama produk":"Judul"}<input className={inputControl} value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} required/></label>
  {isShop ? <ShopProductEditor key={edit?.id??"new"} product={shopProduct} onChange={setShopProduct} category={category} onCategory={setCategory}
    mediaId={media} onMediaId={setMedia} onPhoto={setPhoto} pending={pending}/> : isSchool ? <>
    <label className={fieldLabel}>Kategori<input className={inputControl} value={category} onChange={event=>setCategory(event.target.value)} maxLength={80}/></label>
    <ChapterEditor value={chapter} onChange={setChapter}/>
  </> : isTutorial ? <>
    <div className={fieldLabel}><label htmlFor="tutorial-category">Kategori</label><select id="tutorial-category" className={inputControl} value={category} onChange={event=>updateTutorialCategory(event.target.value)}><option value="">Pilih kategori</option>{Object.entries(tutorialCategories).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></div>
    <div className={fieldLabel}><label htmlFor="tutorial-difficulty">Kesulitan</label><select id="tutorial-difficulty" className={inputControl} value={difficulty} onChange={event=>setDifficulty(event.target.value)}><option value="">Pilih kesulitan</option>{Object.entries(difficulties).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></div>
    <TutorialEditor value={tutorial} category={category} onChange={setTutorial}/>
  </> : exploreBody ? <>
    <p className="m-0 text-sm text-madevi-muted" id="explore-editor-help">{exploreWordCount(exploreBody)} kata. Untuk diajukan, isi minimal {exploreMinimumWords} kata, ringkasan, kategori, dan tiga rujukan HTTPS yang berbeda.</p>
    {exploreSections.map(({key,label})=><div key={key} className={fieldLabel}>
      <label htmlFor={`explore-editor-${key}`}>{label}</label>
      <textarea id={`explore-editor-${key}`} className={textAreaControl} rows={5} value={exploreText[key]}
        aria-describedby="explore-editor-help" onChange={event=>setExploreText(previous=>({...previous,[key]:event.target.value}))}/>
    </div>)}
    <div className={fieldLabel}><label htmlFor="explore-editor-category">Kategori</label><select id="explore-editor-category" className={inputControl} value={category} onChange={e=>setCategory(e.target.value)}>
      <option value="">Pilih kategori</option>{Object.entries(exploreCategories).map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select></div>
  </> : <>
    <label className={fieldLabel}>Materi teks<textarea className={textAreaControl} rows={6} value={body} onChange={e=>setBody(e.target.value)}/></label>
    <label className={fieldLabel}>Kategori<input className={inputControl} value={category} onChange={e=>setCategory(e.target.value)} maxLength={80}/></label>
  </>}
  <label className={fieldLabel}>Tag, pisahkan dengan koma<input className={inputControl} value={tags} onChange={e=>setTags(e.target.value)}/></label>
  {!isShop && <><label className={fieldLabel}>Ringkasan<textarea className={textAreaControl} value={description} onChange={e=>setDescription(e.target.value)} maxLength={300}/></label>
  <label className={fieldLabel}>Rujukan, satu per baris dengan format Judul | https://contoh.invalid<textarea className={textAreaControl} value={sources} onChange={e=>updateSources(e.target.value)}/></label>
  <label className={fieldLabel}>ID media publik, satu per baris<textarea className={textAreaControl} value={media} onChange={e=>setMedia(e.target.value)}/></label></>}
  <div className="space-y-2">
    <p id="editorial-budget" className="text-sm text-madevi-muted">
      Sisa isi {editorialLimits.body-size.body} karakter JSON · metadata {editorialLimits.metadata-size.metadata} karakter JSON · permintaan {editorialLimits.bytes-size.bytes} byte UTF-8
    </p>
    {sizeIssue&&<p id="editorial-limit" ref={limitsAlert} tabIndex={-1} role="status" className={statusMessage}>{sizeIssue} Kurangi bagian tersebut sebelum menyimpan.</p>}
    {storedPhoto&&<p role="status">Foto sudah ada di pustaka. Draf belum tersimpan. ID foto <span className="break-all">{storedPhoto}</span></p>}
    {shopUpload.current&&message&&!storedPhoto&&<p>Pilih Simpan lagi untuk memeriksa unggahan dengan ID yang sama.</p>}
    {conflict&&edit&&<section className="rounded-lg border border-madevi-line p-3">
      <h3>Periksa revisi yang lebih baru</h3>
      <p>Isian dan foto Anda masih tersedia. Bandingkan dengan revisi terbaru, lalu gabungkan perubahan di formulir.</p>
      <button className={outlineButton} type="button" disabled={pending} onClick={()=>void loadConflictingRevision()}>Lihat revisi terbaru</button>
      {latest&&<>
        <h4>Revisi {latest.latest_revision} · {latest.revision.title}</h4>
        <p>Status {latest.workflow_status} · Kategori {String(latest.revision.metadata.category??"—")} · ID foto {typeof latestPhoto==="string"?latestPhoto:"—"}</p>
        {latestProduct?.success && <ShopProductDetails product={latestProduct.data} imageId={typeof latestPhoto==="string"?latestPhoto:undefined} preview/>}
        {["draft","published"].includes(latest.workflow_status) ? <button type="button" className={outlineButton}
          disabled={pending} onClick={()=>{
            setEdit({...edit,latest_revision:latest.latest_revision,metadata:latest.revision.metadata});
            setConflict(false);setLatest(null);setMessage("Revisi dasar diperbarui. Periksa gabungan isian sebelum menyimpan.");
          }}>Pakai revisi {latest.latest_revision} sebagai dasar</button> : <p>Selesaikan peninjauan revisi tersebut sebelum membuat draf baru.</p>}
      </>}
    </section>}
  </div>
  <button className={primaryButton} disabled={pending||conflict} aria-disabled={sizeIssue?true:undefined}
    aria-describedby={sizeIssue?"editorial-budget editorial-limit":"editorial-budget"}>{edit ? "Simpan revisi" : "Simpan draf"}</button>{edit && <button type="button" className={textButton} disabled={pending} onClick={reset}>Batal</button>}</form></section><section className={adminPanel}><h2>Daftar konten</h2>
  <div className="grid gap-3 sm:grid-cols-2">
    <label className={fieldLabel}>Cari konten<input className={inputControl} value={filter.q} onChange={e=>setOption("q",e.target.value)} maxLength={100}/></label>
    <label className={fieldLabel}>Filter kategori<input className={inputControl} value={filter.category} onChange={e=>setOption("category",e.target.value)} maxLength={80}/></label>
    <label className={fieldLabel}>Filter tag<input className={inputControl} value={filter.tag} onChange={e=>setOption("tag",e.target.value)} maxLength={60}/></label>
    <label className={fieldLabel}>Status<select className={inputControl} value={filter.status} onChange={e=>setOption("status",e.target.value)}><option value="">Semua yang aktif atau diarsipkan</option><option value="draft">Draf</option><option value="in_review">Ditinjau</option><option value="approved">Disetujui</option><option value="published">Terbit</option><option value="archived">Arsip</option><option value="trash">Tempat sampah</option></select></label>
    <label className={fieldLabel}>Urutkan<select className={inputControl} value={filter.sort} onChange={e=>setOption("sort",e.target.value)}><option value="updated">Waktu diperbarui</option><option value="created">Waktu dibuat</option><option value="title">Judul</option></select></label>
    <label className={fieldLabel}>Arah urut<select className={inputControl} value={filter.order} onChange={e=>setOption("order",e.target.value)}><option value="desc">Menurun</option><option value="asc">Menaik</option></select></label>
  </div>{items.length ? items.map(row => <div className={userRow} key={row.id}><div><strong>{row.title}</strong><p>{row.space} · {row.deleted_at ? "tempat sampah" : row.workflow_status} · revisi {row.latest_revision}</p></div><div>{!row.deleted_at&&<button className={textButton} onClick={()=>{setHistory(row);setSelected(row.latest_revision);setBefore(undefined);}}>Revisi dan pratinjau</button>}{row.deleted_at ? <button className={textButton} disabled={pending} onClick={() => void trash(row, "restore")}>Pulihkan ke arsip</button> : <>{["draft", "published"].includes(row.workflow_status) && <button className={outlineButton} disabled={pending} onClick={() => start(row)}>Ubah</button>}{row.workflow_status === "draft" && <button className={textButton} disabled={pending} onClick={() => void transition(row, "submit")}>Ajukan</button>}{row.workflow_status === "in_review" && <button className={textButton} disabled={pending} onClick={() => void transition(row, "approve")}>Setujui</button>}{row.workflow_status === "approved" && needsK3(row) && <button className={textButton} disabled={pending} onClick={() => void transition(row, "approve")}>Konfirmasi K3</button>}{row.workflow_status === "approved" && <button className={textButton} disabled={pending} onClick={() => void transition(row, "publish")}>Terbitkan</button>}{row.workflow_status !== "archived" ? <button className={textButton} disabled={pending} onClick={() => void transition(row, "archive")}>Arsipkan</button> : <><button className={textButton} disabled={pending} onClick={() => void transition(row, "reopen")}>Buka lagi</button><button className={textButton} disabled={pending} onClick={() => void trash(row, "trash")}>Hapus</button></>}</>}</div></div>) : <p className="text-madevi-muted">{loading ? "Memuat konten…" : "Belum ada konten."}</p>}<div className="mt-madevi-12 flex items-center gap-madevi-12" aria-label="Halaman konten"><button className={textButton} type="button" disabled={page === 1 || loading || pending} onClick={() => setPage(value => value - 1)}>Sebelumnya</button><span aria-live="polite">Halaman {page}</span><button className={textButton} type="button" disabled={page * 25 >= total || loading || pending} onClick={() => setPage(value => value + 1)}>Berikutnya</button></div></section>
  {history&&<section className={adminPanel}><h2>Revisi dan pratinjau {history.title}</h2>
    <button className={textButton} onClick={()=>setHistory(null)}>Tutup riwayat</button>
    {revisions.error?<p role="alert">{revisions.error}</p>:revisions.data?<><ul>{revisions.data.items.map(r=><li key={r.revision}><button aria-pressed={selected===r.revision} className={textButton} onClick={()=>setSelected(r.revision)}>Revisi {r.revision} · {r.title} · {localDate(r.created_at)}</button></li>)}</ul>
    {revisions.data.next&&<button className={textButton} onClick={()=>setBefore(revisions.data?.next??undefined)}>Revisi lebih lama</button>}{before&&<button className={textButton} onClick={()=>setBefore(undefined)}>Kembali ke terbaru</button>}</>:<p role="status">Memuat revisi…</p>}
    {preview.error?<p role="alert">{preview.error}</p>:preview.data&&<article className="my-4 rounded-lg border border-madevi-line p-4"><h3>{preview.data.revision.title}</h3>
    {previewShop ? previewShop.success ? <ShopProductDetails product={previewShop.data}
      imageId={Array.isArray(preview.data.revision.metadata.mediaIds)?preview.data.revision.metadata.mediaIds[0]:undefined}
      category={typeof preview.data.revision.metadata.category==="string"&&isShopCategory(preview.data.revision.metadata.category)
        ?shopCategories[preview.data.revision.metadata.category]:undefined} preview/>
    : <p>Format produk belum dapat dipratinjau.</p> : previewSchool ? previewSchool.success ? <>
      <ChapterText chapter={publicChapter(previewSchool.data)}/>
      <h4>Soal latihan dan pembahasan</h4>
      <ol>{previewSchool.data.questions.map(({prompt,options,answer,explanation},index)=><li key={index}>{prompt} {options[answer]}. {explanation}</li>)}</ol>
    </> : <p>Format bab belum dapat dipratinjau.</p> : previewTutorial ? previewTutorial.success ? <TutorialReading value={previewTutorial.data}/> : <p>Format tutorial belum dapat dipratinjau.</p> : previewArticle ? previewArticle.success ? <>
      {previewMetadata?.success && <p>{previewMetadata.data.description}</p>}
      <ExploreArticleSections article={previewArticle.data} heading="h4"/>
      {previewMetadata?.success && previewMetadata.data.sources?.length ? <ul>{previewMetadata.data.sources.map((source,index)=><li key={`${source.url}-${index}`}><a href={source.url} rel="noreferrer">{source.title}</a></li>)}</ul> : null}
    </> : <p role="status">Format revisi ini belum dapat dipratinjau.</p> :
      Array.isArray(preview.data.revision.body?.blocks) && preview.data.revision.body.blocks.map((block,i)=><p className="whitespace-pre-wrap" key={i}>{typeof block==="string"?block:typeof block==="object"&&block&&"text" in block?String(block.text):""}</p>)}
    {Array.isArray(preview.data.revision.metadata.mediaIds)&&preview.data.revision.metadata.mediaIds.map((id:string,i:number)=><p key={i}><a href={`/api/media/${id}`}>Lihat lampiran {i+1}</a></p>)}
    <button className={textButton} disabled={pending} onClick={()=>void copy()}>Gandakan sebagai draf</button>
    {selected!==history.latest_revision&&["draft","published"].includes(history.workflow_status)&&<button className={textButton} disabled={pending} onClick={()=>{if(window.confirm("Jadikan revisi ini draf baru?"))void applyRevision({revision:selected,expectedRevision:history.latest_revision});}}>Pulihkan sebagai draf</button>}
    </article>}
  </section>}
  </>;
}
