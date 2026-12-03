import { z } from "zod";

export function hasThreeHttpsSources(sources?:{url:string}[]) {
  if (!sources || sources.some(({url})=>new URL(url).protocol!=="https:")) return false;
  return new Set(sources.map(({url})=>{
    const link=new URL(url);
    link.hash="";
    return link.href;
  })).size>=3;
}

export const webReference = z.url({ protocol: /^https?$/ }).max(2048).refine(value => {
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch {
    return false;
  }
});
export const editorialMetadata = z.object({
  category: z.string().trim().min(1).max(80).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  description: z.string().trim().max(300).optional(),
  sources: z.array(z.object({ title: z.string().trim().min(1).max(140), url: webReference }).strict()).max(15).optional(),
  mediaIds: z.array(z.uuid()).max(12).optional(),
}).passthrough();

export function publishedMetadata(metadata: unknown) {
  const result = editorialMetadata.safeParse(metadata);
  if (!result.success) return {};
  const { category, tags, description, sources, difficulty } = result.data;
  return { category, tags, description, sources, ...(difficulty==="easy"||difficulty==="medium"||difficulty==="advanced"?{difficulty}:{}) };
}
