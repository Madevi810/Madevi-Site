import { notFound } from "next/navigation";
import { z } from "zod";
import { PublicPage } from "@/components/public-page";
import { TutorialReading } from "@/components/tutorial";
import { ChapterQuiz,ChapterText } from "@/components/school";
import { publicChapterBody,schoolType } from "@/lib/school";
import { tutorialBody, tutorialType } from "@/lib/tutorial";
import { ExploreReading } from "@/components/explore-article";
import { spaces,slug } from "@/lib/api";
import { readPublishedContent } from "@/lib/content";
import { exploreArticleBody, exploreArticleType, exploreCategoryLabel } from "@/lib/explore-article";
import { ShopProductDetails } from "@/components/shop-product";
import { isShopCategory,shopCategories,shopProductBody,shopProductType } from "@/lib/shop";
import Link from "next/link";

export const dynamic="force-dynamic";
export default async function ReadPage({params}:{params:Promise<{space:string;slug:string}>}) {
  const p=await params;
  if(!z.enum(spaces).safeParse(p.space).success||!slug.safeParse(p.slug).success)notFound();
  const content=await readPublishedContent(p.space,p.slug).catch(()=>undefined);
  if(content===undefined) return <PublicPage page="content" contentTitle="Materi" section={<p role="alert">Materi sementara tidak tersedia.</p>}/>;
  if(!content)notFound();
  if(content.type===shopProductType) {
    const product=shopProductBody.safeParse(content.body);
    const category=content.metadata.category;
    return <PublicPage page="content" contentTitle={content.title} section={product.success && content.files[0] ? <>
      <ShopProductDetails product={product.data} imageId={content.files[0].id}
        category={category&&isShopCategory(category)?shopCategories[category]:undefined}/>
      <Link className="my-3 inline-flex min-h-8 items-center underline" href="/ruang/shop">Kembali ke katalog</Link>
    </>:<p role="alert">Rincian produk sementara tidak tersedia.</p>}/>;
  }
  if(content.type===schoolType) {
    const chapter=publicChapterBody.safeParse(content.body);
    return <PublicPage page="content" contentTitle={content.title} section={chapter.success ? <article lang="id" className="max-w-3xl space-y-5 py-4 leading-relaxed [overflow-wrap:anywhere]">
      {content.metadata.description&&<p>{content.metadata.description}</p>}
      <ChapterText chapter={chapter.data}/>
      <section><h2>Rujukan</h2><ul>{content.metadata.sources?.map((source:{title:string;url:string})=><li key={source.url}><a className="underline" href={source.url} rel="noreferrer">{source.title}</a></li>)}</ul></section>
      {content.files.length>0&&<ul>{content.files.map((file:{id:string;name:string})=><li key={file.id}><a className="underline" href={`/api/media/${file.id}`}>{file.name}</a></li>)}</ul>}
      <ChapterQuiz key={content.revision} chapter={chapter.data} slug={p.slug} revision={content.revision}/>
    </article>:<p role="alert">Format bab sementara tidak dapat ditampilkan.</p>}/>;
  }
  if(content.type===exploreArticleType) {
    const article=exploreArticleBody.safeParse(content.body);
    const {description,category,sources}=content.metadata;
    return <PublicPage page="content" contentTitle={content.title} section={article.success
      ? <ExploreReading article={article.data} summary={description} category={category}
          categoryLabel={exploreCategoryLabel(content.type,category)} sources={sources} files={content.files}/>
      : <p role="alert">Format materi sementara tidak dapat ditampilkan.</p>}/>;
  }
  if(content.type===tutorialType) {
    const guide=tutorialBody.safeParse(content.body);
    return <PublicPage page="content" contentTitle={content.title} section={guide.success ? <article lang="id" className="max-w-3xl space-y-5 py-4">
      {content.metadata.description&&<p>{content.metadata.description}</p>}
      <TutorialReading key={content.revision} value={guide.data} category={content.metadata.category} difficulty={content.metadata.difficulty} storageKey={`madevi:tutorial:${p.slug}:${content.revision}`}/>
      <section><h2>Rujukan</h2><ul className="space-y-1">{content.metadata.sources?.map((source:{url:string;title:string})=><li key={source.url}><a className="inline-block min-h-6 underline" href={source.url} rel="noreferrer">{source.title}</a></li>)}</ul></section>
      {content.files.length>0&&<ul>{content.files.map((file:{id:string;name:string})=><li key={file.id}><a href={`/api/media/${file.id}`}>{file.name}</a></li>)}</ul>}
    </article>:<p role="alert">Format tutorial sementara tidak dapat ditampilkan.</p>}/>;
  }
  const blocks:unknown[]=Array.isArray(content.body?.blocks)?content.body.blocks:[];
  const paragraphs=blocks.flatMap(block=>typeof block==="string"?[block]:block && typeof block==="object" && "text" in block && typeof block.text==="string"?[block.text]:[]);
  return <PublicPage page="content" contentTitle={content.title} section={<article>
    {content.metadata.description && <p>{content.metadata.description}</p>}
    {content.metadata.category && <p>Kategori {content.metadata.category}</p>}
    {content.metadata.tags?.length ? <p>Tag {content.metadata.tags.join(", ")}</p> : null}
    {paragraphs.map((text,index)=><p key={index} className="whitespace-pre-wrap">{text}</p>)}
    {content.files.length>0 && <ul>{content.files.map((file:{id:string;name:string})=><li key={file.id}><a href={`/api/media/${file.id}`}>{file.name}</a></li>)}</ul>}
    {content.metadata.sources?.length ? <section><h2>Rujukan</h2><ul>{content.metadata.sources.map((source:{title:string;url:string})=><li key={source.url}><a rel="noreferrer" href={source.url}>{source.title}</a></li>)}</ul></section> : null}
  </article>}/>;
}
