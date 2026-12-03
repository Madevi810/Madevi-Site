import "server-only";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { can, canEdit } from "./permissions";
import type { z } from "zod";
import { contentInput, revisionInput, transitionInput, queryInput } from "./api";
import { editorialMetadata, hasThreeHttpsSources, publishedMetadata } from "./content-metadata";
import { exploreArticleBody, exploreArticleType, explorePublicationIssue, isExploreCategory } from "./explore-article";
import { tutorialBody, tutorialCategories, tutorialNeedsSafetyReview, tutorialPublicationIssue, tutorialType } from "./tutorial";
import { editorialSizeIssue,measureEditorial } from "./editorial-size";
import { chapterBody,chapterIssue,publicChapter,schoolType } from "./school";
import { isShopCategory,shopProductBody,shopProductType,shopPublicationIssue } from "./shop";
import { contentSearch } from "./search";

type Actor = { id:string; role:string };
type Query = z.infer<typeof queryInput>;
type Item = { id:string; author_id:string; workflow_status:string; latest_revision:number; space:string; content_type:string };
export class ContentError extends Error { constructor(public status:number, message:string){super(message)} }
async function tx<T>(fn:(client:PoolClient)=>Promise<T>):Promise<T>{const client=await pool.connect();try{await client.query("BEGIN");const result=await fn(client);await client.query("COMMIT");return result}catch(error){await client.query("ROLLBACK").catch(()=>{});throw error}finally{client.release()}}
async function lock(client:PoolClient,id:string):Promise<Item>{const r=await client.query("SELECT id,author_id,workflow_status,latest_revision,space,content_type FROM madevi_content WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",[id]);if(!r.rowCount)throw new ContentError(404,"Konten tidak ditemukan");return r.rows[0]}
function checkRevision(item:Item, revision:number){if(item.latest_revision!==revision)throw new ContentError(409,"Data berubah; muat ulang sebelum menyimpan")}
async function audit(client:PoolClient,actor:Actor,action:string,id:string){await client.query("INSERT INTO madevi_audit (actor_id,action,target_id) VALUES ($1,$2,$3)",[actor.id,action,id])}

function validateEditorialSize(input: unknown) {
  const issue=editorialSizeIssue(measureEditorial(input));
  if (issue) throw new ContentError(400,issue);
}

function validateEditorialDraft(space:string,type:string,body:unknown,metadata:z.infer<typeof editorialMetadata>) {
  const {category,mediaIds}=metadata;
  if (type === shopProductType) {
    if (space !== "shop" || !shopProductBody.safeParse(body).success ||
        (category && !isShopCategory(category)) || (mediaIds && mediaIds.length>1)) {
      throw new ContentError(400,"Periksa format, kategori, foto dan tautan HTTPS produk.");
    }
    return;
  }
  if (type === schoolType) {
    if (space !== "school" || !chapterBody.safeParse(body).success) throw new ContentError(400,"Format bab School tidak valid.");
    return;
  }
  if (type === tutorialType) {
    if (space !== "tutorial" || !tutorialBody.safeParse(body).success || category && !Object.hasOwn(tutorialCategories,category)) {
      throw new ContentError(400,"Format atau kategori tutorial tidak valid.");
    }
    return;
  }
  if (type !== exploreArticleType) return;
  if (space !== "explore" || !exploreArticleBody.safeParse(body).success) {
    throw new ContentError(400,"Format artikel Explore tidak valid.");
  }
  if (category && !isExploreCategory(category)) throw new ContentError(400,"Kategori Explore tidak dikenal.");
}

async function validateEditorialPublication(client:PoolClient,item:Item) {
  const {rows:[revision]} = await client.query(
    "SELECT body,metadata FROM madevi_content_revisions WHERE content_id=$1 AND revision=$2",
    [item.id,item.latest_revision],
  );
  const metadata=editorialMetadata.safeParse(revision?.metadata);
  if (item.content_type===shopProductType) {
    const body=shopProductBody.safeParse(revision?.body);
    if (!body.success || !metadata.success) throw new ContentError(422,"Periksa format produk.");
    const issue=shopPublicationIssue(body.data,metadata.data.category,metadata.data.mediaIds);
    if (issue) throw new ContentError(422,issue);
    const image=await client.query(`SELECT m.id FROM madevi_revision_files f JOIN madevi_library m ON m.id=f.media_id
      WHERE f.content_id=$1 AND f.revision=$2 AND m.id=$3 AND m.visibility='public' AND m.mime_type='image/webp'`,
    [item.id,item.latest_revision,metadata.data.mediaIds?.[0]]);
    if (!image.rowCount) throw new ContentError(422,"Foto produk belum tersedia pada revisi ini.");
    return;
  }
  if (item.content_type===schoolType) {
    const body=chapterBody.safeParse(revision?.body);
    if (!body.success || !metadata.success) throw new ContentError(422,"Periksa format bab School.");
    const issue=chapterIssue(body.data);
    if (issue) throw new ContentError(422,issue);
    if (!metadata.data.sources?.length || metadata.data.sources.some(source=>new URL(source.url).protocol!=="https:")) {
      throw new ContentError(422,"Cantumkan rujukan materi School dengan tautan HTTPS.");
    }
    return;
  }
  if (item.content_type===tutorialType) {
    const body=tutorialBody.safeParse(revision?.body);
    if (!body.success || !metadata.success) throw new ContentError(422,"Periksa format tutorial.");
    const issue=tutorialPublicationIssue(body.data,metadata.data.category,typeof metadata.data.difficulty==="string"?metadata.data.difficulty:undefined);
    if (issue) throw new ContentError(422,issue);
    if (!hasThreeHttpsSources(metadata.data.sources)) throw new ContentError(422,"Cantumkan tiga rujukan HTTPS yang berbeda.");
    return tutorialNeedsSafetyReview(body.data,metadata.data.category);
  }
  if (item.space==="tutorial") {
    if (metadata.success && tutorialNeedsSafetyReview({},metadata.data.category?.toLowerCase())) {
      throw new ContentError(422,"Gunakan format Tutorial terstruktur untuk materi yang memerlukan tinjauan K3.");
    }
    return;
  }
  const body=exploreArticleBody.safeParse(revision?.body);
  if (!body.success || !metadata.success) throw new ContentError(422,"Periksa format dan rujukan artikel Explore.");
  const issue=explorePublicationIssue(body.data,metadata.data);
  if (issue) throw new ContentError(422,issue);
}

export function listContent(query:Query, actor?:Actor) {
  return queryContent(query,actor);
}
export function listShopCatalog(query:Query) {
  return queryContent({...query,space:"shop"},undefined,true);
}

async function queryContent(query:Query, actor?:Actor, shopCards=false){
  const values:unknown[]=[];const where:string[]=actor&&can(actor.role,"content.readAny")?[]:["c.deleted_at IS NULL"];const add=(value:unknown)=>{values.push(value);return `$${values.length}`};
  if(!actor)where.push("c.space <> 'line'", "c.published_revision IS NOT NULL", "c.workflow_status <> 'archived'");
  else if(!can(actor.role,"content.readAny"))where.push(`c.author_id = ${add(actor.id)}`);
  if(query.space)where.push(`c.space = ${add(query.space)}`);if(query.type)where.push(`c.content_type = ${add(query.type)}`);
  if (query.category) where.push(`lower(r.metadata->>'category')=lower(${add(query.category)}::text)`);
  if (query.difficulty) where.push(`r.metadata->>'difficulty'=${add(query.difficulty)}`);
  if (query.tag) where.push(`(r.metadata->'tags') ? ${add(query.tag)}`);
  if (actor && query.trash) where.push(query.trash === "only" ? "c.deleted_at IS NOT NULL" : "c.deleted_at IS NULL");
  if(query.status && actor)where.push(`c.workflow_status = ${add(query.status)}`);
  if(query.q)where.push(contentSearch.clause(add(query.q)));
  const wh=where.length?`WHERE ${where.join(" AND ")}`:"";const column={updated:"c.updated_at",created:"c.created_at",title:"r.title"}[query.sort];const direction=query.order==="asc"?"ASC":"DESC";
  const join=`JOIN madevi_content_revisions r ON r.content_id=c.id AND r.revision=${actor?"c.latest_revision":"c.published_revision"}`;
  const count=await pool.query(`SELECT count(*)::int AS total FROM madevi_content c ${join} ${wh}`,values);
  const fields=actor?"c.id,c.space,c.content_type AS type,c.slug,c.workflow_status,c.latest_revision,c.published_revision,c.created_at,c.updated_at,c.deleted_at,r.title,r.metadata,r.body":"c.id,c.space,c.content_type AS type,c.slug,c.created_at,c.updated_at,r.title,r.metadata";
  const catalogFields=shopCards?`, CASE WHEN c.content_type='shop_product' THEN r.body END AS body,
    (SELECT m.id FROM madevi_revision_files f JOIN madevi_library m ON m.id=f.media_id
     WHERE c.content_type='shop_product' AND f.content_id=c.id AND f.revision=c.published_revision
       AND m.visibility='public' AND m.mime_type='image/webp' ORDER BY m.id LIMIT 1) AS "imageId"`:"";
  const result=await pool.query(`SELECT ${fields}${catalogFields} FROM madevi_content c ${join} ${wh} ORDER BY ${column} ${direction},c.id ASC LIMIT ${add(query.limit)} OFFSET ${add((query.page-1)*query.limit)}`,values);
  return {items:actor ? result.rows : result.rows.map(row => ({...row,metadata:publishedMetadata(row.metadata)})),page:query.page,limit:query.limit,total:count.rows[0].total};
}
export async function createContent(actor:Actor,input:z.infer<typeof contentInput>){
  if(!can(actor.role,"content.create"))throw new ContentError(403,"Tidak diizinkan");
  validateEditorialSize(input);
  validateEditorialDraft(input.space,input.type,input.body,input.metadata);
  return tx(async client=>{const existing=await client.query("SELECT 1 FROM madevi_content WHERE space=$1 AND slug=$2",[input.space,input.slug]);if(existing.rowCount)throw new ContentError(409,"Slug sudah digunakan");const id=randomUUID();const inserted=await client.query("INSERT INTO madevi_content (id,space,content_type,slug,author_id,latest_revision) VALUES ($1,$2,$3,$4,$5,1) ON CONFLICT (space,slug) DO NOTHING RETURNING id",[id,input.space,input.type,input.slug,actor.id]);if(!inserted.rowCount)throw new ContentError(409,"Slug sudah digunakan");await client.query("INSERT INTO madevi_content_revisions (content_id,revision,title,body,metadata,created_by) VALUES ($1,1,$2,$3,$4,$5)",[id,input.title,JSON.stringify(input.body),JSON.stringify(input.metadata),actor.id]);await attach(client,id,1,input.metadata.mediaIds,input.type===shopProductType);await audit(client,actor,"content.create",id);return {id,revision:1,status:"draft"}});
}
export async function getContent(actor:Actor,id:string,revision?:number){
  const item=await pool.query("SELECT id,author_id,space,content_type AS type,slug,workflow_status,latest_revision,published_revision,created_at,updated_at FROM madevi_content WHERE id=$1 AND deleted_at IS NULL",[id]);
  if(!item.rowCount)throw new ContentError(404,"Konten tidak ditemukan");const row=item.rows[0];
  if(!can(actor.role,"content.readAny") && !(can(actor.role,"content.readOwn")&&actor.id===row.author_id))throw new ContentError(403,"Tidak diizinkan");
  const rev=revision??row.latest_revision;const data=await pool.query("SELECT revision,title,body,metadata,created_at FROM madevi_content_revisions WHERE content_id=$1 AND revision=$2",[id,rev]);if(!data.rowCount)throw new ContentError(404,"Revisi tidak ditemukan");return {...row,revision:data.rows[0]};
}
export async function reviseContent(actor:Actor,id:string,input:z.infer<typeof revisionInput>) {
  validateEditorialSize(input);
  return tx(async client=>{
    const item=await lock(client,id);
    if(!canEdit(actor.role,actor.id,item.author_id))throw new ContentError(403,"Tidak diizinkan");
    checkRevision(item,input.expectedRevision);
    if(!["draft","published"].includes(item.workflow_status))throw new ContentError(409,"Revisi hanya dapat dibuat saat draf atau setelah terbit");
    validateEditorialDraft(item.space,item.content_type,input.body,input.metadata);
    const rev=item.latest_revision+1;
    await client.query("INSERT INTO madevi_content_revisions (content_id,revision,title,body,metadata,created_by) VALUES ($1,$2,$3,$4,$5,$6)",[id,rev,input.title,JSON.stringify(input.body),JSON.stringify(input.metadata),actor.id]);
    await attach(client,id,rev,input.metadata.mediaIds,item.content_type===shopProductType);
    await client.query("UPDATE madevi_content SET latest_revision=$2,workflow_status='draft',updated_at=now() WHERE id=$1",[id,rev]);
    await audit(client,actor,"content.revise",id);
    return {id,revision:rev,status:"draft"};
  });
}
export async function transitionContent(actor:Actor,id:string,input:z.infer<typeof transitionInput>){return tx(async client=>{const item=await lock(client,id);checkRevision(item,input.expectedRevision);const old=item.workflow_status;let next:string;
  if(input.action==="submit"&&old==="draft"&&(can(actor.role,"content.submitAny")||(actor.id===item.author_id&&can(actor.role,"content.submitOwn"))))next="in_review";
  else if(input.action==="approve"&&old==="in_review"&&can(actor.role,"content.review"))next="approved";
  else if(input.action==="approve"&&old==="approved"&&item.content_type===tutorialType&&actor.role==="admin"&&input.safetyReviewed)next="approved";
  else if(input.action==="publish"&&old==="approved"&&can(actor.role,"content.publish"))next="published";
  else if(input.action==="archive"&&old!=="archived"&&can(actor.role,"content.moderate"))next="archived";
  else if(input.action==="reopen"&&old==="archived"&&can(actor.role,"content.moderate"))next="draft";
  else throw new ContentError(403,"Transisi tidak diizinkan untuk status atau peran ini");
  if (item.space==="line" && next==="published") throw new ContentError(403,"Madevi Line masih tertutup.");
  const requiresValidation=(item.space==="tutorial" || [exploreArticleType,schoolType,shopProductType].includes(item.content_type)) &&
    (next==="in_review" || next==="published" || next==="approved" && item.space==="tutorial");
  const needsSafety=requiresValidation && await validateEditorialPublication(client,item);
  let reviewedRevision:number|null=null;
  if(next==="approved"&&needsSafety) {
    if(actor.role!=="admin")throw new ContentError(403,"Tinjauan K3 harus dikonfirmasi pemilik.");
    if(!input.safetyReviewed)throw new ContentError(422,"Konfirmasi tinjauan K3 untuk revisi ini.");
    reviewedRevision=item.latest_revision;
  } else if (next==="approved"&&old==="approved") {
    throw new ContentError(403,"Konfirmasi ulang hanya tersedia untuk tinjauan K3.");
  }
  if(next==="published"&&needsSafety) {
    const approval=await client.query("SELECT 1 FROM madevi_moderation_events WHERE content_id=$1 AND k3_approved_revision=$2 LIMIT 1",[id,item.latest_revision]);
    if(!approval.rowCount)throw new ContentError(422,"Pemilik perlu mengonfirmasi tinjauan K3 untuk revisi ini sebelum diterbitkan.");
  }
  await client.query(`UPDATE madevi_content SET workflow_status=$2, published_revision=CASE WHEN $2='published' THEN latest_revision WHEN $2='archived' OR $2='draft' AND $3='archived' THEN NULL ELSE published_revision END, updated_at=now() WHERE id=$1`,[id,next,old]);
  await client.query("INSERT INTO madevi_moderation_events (content_id,actor_id,from_status,to_status,note,k3_approved_revision) VALUES ($1,$2,$3,$4,$5,$6)",[id,actor.id,old,next,input.note||null,reviewedRevision]);await audit(client,actor,`content.${input.action}`,id);return {id,revision:item.latest_revision,status:next};});}


async function attach(client:PoolClient,id:string, revision:number, ids?:string[], imageOnly=false) {
  const mediaIds = [...new Set(ids || [])];
  if (!mediaIds.length) return;
  const media = await client.query("SELECT id FROM madevi_library WHERE id=ANY($1::uuid[]) AND visibility='public' AND (mime_type='image/webp' OR (NOT $2 AND publication_reviewed_at IS NOT NULL)) FOR KEY SHARE",[mediaIds,imageOnly]);
  if (media.rowCount !== mediaIds.length) throw new ContentError(400,"Lampiran publik tidak ditemukan");
  await client.query("INSERT INTO madevi_revision_files(content_id,revision,media_id) SELECT $1,$2,unnest($3::uuid[])",[id,revision,mediaIds]);
}

export async function readPublishedContent(space:string, slug:string) {
  if(space==="line") return null;
  const {rows} = await pool.query(`SELECT c.space,c.content_type AS type,c.slug,r.revision,r.title,r.body,r.metadata,c.updated_at,
    (SELECT coalesce(json_agg(json_build_object('id',m.id,'name',m.name) ORDER BY m.name,m.id),'[]'::json)
     FROM madevi_revision_files f JOIN madevi_library m ON m.id=f.media_id
     WHERE f.content_id=c.id AND f.revision=c.published_revision AND m.visibility='public' AND (m.mime_type='image/webp' OR m.publication_reviewed_at IS NOT NULL)) AS files
    FROM madevi_content c JOIN madevi_content_revisions r ON r.content_id=c.id AND r.revision=c.published_revision
    WHERE c.space=$1 AND c.slug=$2 AND c.deleted_at IS NULL AND c.workflow_status<>'archived'`,[space,slug]);
  const item = rows[0];
  if (!item) return null;
  if (item.type===shopProductType) {
    const product=shopProductBody.safeParse(item.body);
    return {...item,body:product.success?product.data:null,metadata:publishedMetadata(item.metadata)};
  }
  const chapter=item.type===schoolType?chapterBody.safeParse(item.body):null;
  const body=chapter ? chapter.success?publicChapter(chapter.data):null : item.body;
  return {...item,body,metadata:publishedMetadata(item.metadata)};
}

export async function listRevisions(actor:Actor,id:string,before?:number) {
  await getContent(actor,id);
  const {rows} = await pool.query(`SELECT revision,title,created_at FROM madevi_content_revisions
    WHERE content_id=$1 AND ($2::integer IS NULL OR revision<$2) ORDER BY revision DESC LIMIT 26`,[id,before??null]);
  return {items:rows.slice(0,25), next:rows.length>25 ? rows[24].revision : null};
}

export async function copyRevision(actor:Actor,id:string,data:{revision:number; expectedRevision?:number; slug?:string}) {
  const source = await getContent(actor,id,data.revision);
  const {title,body,metadata} = source.revision;
  if (data.slug) {
    const input = contentInput.safeParse({space:source.space,type:source.type,slug:data.slug,title,body,metadata});
    if (!input.success) throw new ContentError(400,"Data salinan revisi tidak valid.");
    return createContent(actor,input.data);
  }
  const input=revisionInput.safeParse({title,body,metadata,expectedRevision:data.expectedRevision});
  if (!input.success) throw new ContentError(400,"Data pemulihan revisi tidak valid.");
  return reviseContent(actor,id,input.data);
}
