import { z } from "zod";

export const tutorialType = "structured_tutorial";
export const tutorialCategories = {
  "perbaikan-rumah-sanitasi": "Perbaikan Rumah & Sanitasi",
  "kesehatan-p3k": "Kesehatan & P3K",
  "regulasi-mental": "Regulasi Mental",
  "keterampilan-digital": "Keterampilan Digital",
  "rumah-tangga": "Rumah Tangga",
} as const;
export const difficulties = { easy: "Mudah", medium: "Sedang", advanced: "Lanjut" } as const;
export const difficultySchema = z.enum(["easy", "medium", "advanced"]);
const text = z.string().trim().max(2000);
const item = z.object({id:z.uuid(), text}).strict();
const step = item.extend({warning:text, minutes:z.number().int().min(1).max(600).nullable()});
export const tutorialBody = z.object({
  format:z.literal("tutorial.v1"), symptoms:text, tools:z.array(item).max(20),
  steps:z.array(step).max(20), solutions:text, verification:text,
  safety:z.object({risk:z.enum(["routine","elevated"]),stopWhen:text,sourcesChecked:z.boolean()}).strict().optional(),
}).strict().refine(body=>{
  const ids=[...body.tools,...body.steps].map(entry=>entry.id);
  return new Set(ids).size===ids.length;
});
export type Tutorial = z.infer<typeof tutorialBody>;
export const emptyTutorial:Tutorial = {format:"tutorial.v1",symptoms:"",tools:[],steps:[],solutions:"",verification:""};

export function tutorialNeedsSafetyReview(body:Pick<Tutorial,"safety">,category?:string) {
  return category==="kesehatan-p3k" || body.safety?.risk==="elevated";
}

export function tutorialPublicationIssue(body:Tutorial, category?:string, difficulty?:string) {
  if (!category || !Object.hasOwn(tutorialCategories,category) || !difficultySchema.safeParse(difficulty).success) {
    return "Pilih kategori dan tingkat kesulitan tutorial.";
  }
  if (!body.symptoms || !body.solutions || !body.verification || !body.tools.length || !body.steps.length ||
      body.tools.some(entry=>!entry.text) || body.steps.some(entry=>!entry.text || entry.minutes===null)) {
    return "Lengkapi gejala, alat, langkah beserta waktu, solusi, dan verifikasi tutorial.";
  }
  if (tutorialNeedsSafetyReview(body,category)) {
    if (!body.safety?.stopWhen || !body.steps.some(entry=>entry.warning)) {
      return "Isi kondisi berhenti dan peringatan K3 pada langkah yang berisiko.";
    }
    if (!body.safety.sourcesChecked) return "Periksa rujukan keselamatan dan konfirmasikan pemeriksaannya.";
  }
}
