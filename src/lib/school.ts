import { z } from "zod";

export const schoolType="school_chapter";
export const minimumChapterWords=500;
export const questionCount=5;
export const schoolSections=[
  ["concept","Konsep dan analogi"],["glossary","Glosarium"],["caseStudy","Studi kasus"],["summary","Rangkuman"],
] as const;
export const schoolDetails=[
  ["level","Jenjang"],["grade","Kelas"],["semester","Semester"],["subject","Mata pelajaran"],["edition","Versi materi"],
] as const;
const unitText=z.string().trim().max(120);
const sectionText=z.string().trim().max(3000);
const option=z.string().trim().max(240);
const publicQuestion=z.object({prompt:z.string().trim().max(500),options:z.tuple([option,option,option])}).strict();
const question=publicQuestion.extend({answer:z.number().int().min(0).max(2),explanation:z.string().trim().max(600)});
const lesson=z.object({
  format:z.literal("school.v1"),level:unitText,grade:unitText,semester:unitText,subject:unitText,edition:unitText,
  concept:sectionText,glossary:sectionText,caseStudy:sectionText,summary:sectionText,
}).strict();
export const chapterBody=lesson.extend({questions:z.array(question).max(questionCount)});
export const publicChapterBody=lesson.extend({questions:z.array(publicQuestion).length(questionCount)});
export type Chapter=z.infer<typeof chapterBody>;
export type PublicChapter=z.infer<typeof publicChapterBody>;
export const emptyChapter:Chapter={
  format:"school.v1",level:"",grade:"",semester:"",subject:"",edition:"",
  concept:"",glossary:"",caseStudy:"",summary:"",questions:[],
};
export function chapterWords(chapter:Chapter) {
  return schoolSections.map(([key])=>chapter[key]).join(" ").match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)?.length??0;
}
export function chapterIssue(chapter:Chapter) {
  if(schoolDetails.some(([key])=>!chapter[key]))return "Lengkapi jenjang, kelas, semester, mata pelajaran, dan versi materi.";
  if(schoolSections.some(([key])=>!chapter[key])||chapterWords(chapter)<minimumChapterWords)return "Isi empat bagian bab dengan total minimal 500 kata.";
  if(chapter.questions.length!==questionCount||chapter.questions.some(item=>
    !item.prompt||!item.explanation||item.options.some(option=>!option)||new Set(item.options.map(option=>option.toLocaleLowerCase("id"))).size!==3
  ))return "Lengkapi lima soal dengan pilihan berbeda, kunci jawaban, dan pembahasan.";
}
export function publicChapter(chapter:Chapter):PublicChapter {
  return {...chapter,questions:chapter.questions.map(({prompt,options})=>({prompt,options}))};
}
const choice=z.number().int().min(0).max(2);
export const quizInput=z.object({revision:z.number().int().min(1).max(2147483647),answers:z.array(choice).length(questionCount)}).strict();
export function gradeChapter(chapter:Chapter,answers:number[]) {
  const feedback=chapter.questions.map(({answer,explanation},index)=>({correct:answer===answers[index],answer,explanation}));
  const score=feedback.filter(item=>item.correct).length;
  return {score,passed:score>=4,feedback};
}
