import { z } from "zod";
import type { editorialMetadata } from "./content-metadata";

export const exploreArticleType = "explore_article";
export const exploreArticleFormat = "explore.v1";
export const exploreMinimumWords = 700;

export const exploreCategories = {
  "agama-filsafat": "Agama-Filsafat",
  anatomi: "Anatomi",
  biologis: "Biologis",
  "bumi-geosains": "Bumi-Geosains",
  evolusi: "Evolusi",
  fisika: "Fisika",
  geografi: "Geografi",
  "kehidupan-makhluk-hidup": "Kehidupan-Makhluk-Hidup",
  "kesehatan-medis": "Kesehatan-Medis",
  kimia: "Kimia",
  "luar-angkasa-astronomi": "Luar-Angkasa-Astronomi",
  sejarah: "Sejarah",
  "sel-mikroorganisme": "Sel-Mikroorganisme",
  "seni-budaya": "Seni-Budaya",
  "sosial-humaniora": "Sosial-Humaniora",
  "taksonomi-makhluk-hidup": "Taksonomi-Makhluk-Hidup",
  teknologi: "Teknologi",
} as const;

export const exploreSections = [
  { key: "concept", label: "Penjelasan konsep" },
  { key: "purpose", label: "Fungsi dan peran" },
  { key: "examples", label: "Contoh" },
] as const;

const paragraph = z.string().trim().min(1).max(4000).refine(text=>!/\n\s*\n/.test(text));
const paragraphs = z.array(paragraph).max(24);
export const exploreArticleBody = z.object({
  format: z.literal(exploreArticleFormat),
  concept: paragraphs,
  purpose: paragraphs,
  examples: paragraphs,
}).strict();

export type ExploreArticle = z.infer<typeof exploreArticleBody>;

export function isExploreCategory(category?: string): category is keyof typeof exploreCategories {
  return Boolean(category && Object.hasOwn(exploreCategories, category));
}

export function exploreCategoryLabel(type: string, category?: string) {
  return type === exploreArticleType && isExploreCategory(category) ? exploreCategories[category] : category;
}

export function exploreWordCount(article: ExploreArticle): number {
  const prose = exploreSections.flatMap(({key}) => article[key]).join(" ");
  return prose.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export function explorePublicationIssue(article: ExploreArticle, metadata: z.infer<typeof editorialMetadata>) {
  if (!isExploreCategory(metadata.category) || !metadata.description || exploreSections.some(({key}) => !article[key].length)) {
    return "Isi ringkasan, kategori dan seluruh bagian artikel Explore.";
  }
  if (exploreWordCount(article) < exploreMinimumWords) {
    return `Isi artikel Explore memerlukan minimal ${exploreMinimumWords} kata.`;
  }
  const references = new Set(metadata.sources?.map(({url}) => {
    const link = new URL(url);
    link.hash = "";
    return link.href;
  }));
  if (references.size < 3 || metadata.sources?.some(({url})=>new URL(url).protocol!=="https:")) {
    return "Cantumkan minimal tiga rujukan HTTPS yang berbeda.";
  }
}
