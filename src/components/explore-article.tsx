import Link from "next/link";
import { exploreSections, exploreWordCount, type ExploreArticle } from "@/lib/explore-article";
import { pillActive, pillButton, pillTabs } from "./styles";

export function ExploreArticleSections({article, heading: Heading = "h3"}: {article:ExploreArticle; heading?:"h2" | "h3" | "h4"}) {
  return exploreSections.map(({key,label})=>article[key].length>0 && <section key={key} className="mt-7">
    <Heading className="mb-3 text-xl font-bold">{label}</Heading>
    {article[key].map((paragraph,index)=><p key={index} className="my-4 whitespace-pre-wrap">{paragraph}</p>)}
  </section>);
}

type Reference = {title:string;url:string};
type Attachment = {id:string;name:string};

export function ExploreReading({article, summary, category, categoryLabel, sources, files}: {
  article:ExploreArticle; summary?:string; category?:string; categoryLabel?:string; sources?:Reference[]; files:Attachment[];
}) {
  const minutes = Math.max(1,Math.ceil(exploreWordCount(article)/200));
  return <article lang="id" className="mb-8 max-w-[72ch] break-words text-base leading-[1.8]">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-madevi-muted">
      <Link href="/ruang/explore" className="underline">Explore &amp; Learn</Link>
      {category && categoryLabel && <Link href={`/ruang/explore?${new URLSearchParams({category})}`} className="underline">{categoryLabel}</Link>}
      <p className="m-0">{minutes} menit baca</p>
    </div>
    {summary && <p className="my-6 text-lg">{summary}</p>}
    <div className="flex flex-wrap items-center gap-3">
      <div className={pillTabs} role="tablist" aria-label="Format materi">
        <button type="button" id="explore-material-tab" role="tab" aria-selected="true" aria-controls="explore-material" className={`${pillButton} ${pillActive}`}>Materi</button>
      </div>
      <span className="text-sm text-madevi-muted">Video belum tersedia.</span>
    </div>
    <div id="explore-material" role="tabpanel" aria-labelledby="explore-material-tab" tabIndex={0}>
      <ExploreArticleSections article={article} heading="h2"/>
      {files.length>0 && <section className="mt-7"><h2 className="text-xl font-bold">Lampiran</h2>
        <ul>{files.map(file=><li key={file.id}><a className="underline" href={`/api/media/${file.id}`}>{file.name}</a></li>)}</ul>
      </section>}
      {sources?.length ? <section className="mt-7"><h2 className="text-xl font-bold">Rujukan</h2>
        <ul>{sources.map((source,index)=><li key={`${source.url}-${index}`}><a className="underline" rel="noreferrer" href={source.url}>{source.title}</a></li>)}</ul>
      </section> : null}
    </div>
  </article>;
}
