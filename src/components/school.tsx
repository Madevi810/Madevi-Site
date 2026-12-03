"use client";

import { useEffect,useState } from "react";
import { chapterWords,questionCount,schoolDetails,schoolSections,type Chapter,type PublicChapter } from "@/lib/school";
import { authClient } from "@/lib/auth-client";
import { fieldLabel,inputControl,primaryButton,textAreaControl,textButton } from "./styles";

export function ChapterEditor({value,onChange}:{value:Chapter;onChange:(chapter:Chapter)=>void}) {
  return <>
    {schoolDetails.map(([key,label])=><div key={key} className={fieldLabel}>
      <label htmlFor={`school-${key}`}>{label}</label>
      <input id={`school-${key}`} className={inputControl} maxLength={120} value={value[key]} onChange={event=>onChange({...value,[key]:event.target.value})}/>
    </div>)}
    <p>{chapterWords(value)} kata dari minimal 500 kata untuk pengajuan.</p>
    {schoolSections.map(([key,label])=><div key={key} className={fieldLabel}>
      <label htmlFor={`school-${key}`}>{label}</label>
      <textarea id={`school-${key}`} className={textAreaControl} rows={5} maxLength={3000} value={value[key]} onChange={event=>onChange({...value,[key]:event.target.value})}/>
    </div>)}
    <fieldset className="space-y-3"><legend>Soal formatif</legend>
      {value.questions.map((question,index)=>{
        function update(fields:Partial<Chapter["questions"][number]>) {
          onChange({...value,questions:value.questions.map((entry,i)=>i===index?{...entry,...fields}:entry)});
        }
        return <fieldset key={index} className="space-y-2 rounded-lg border border-madevi-line p-3"><legend>Soal {index+1}</legend>
          <label className={fieldLabel}>Pertanyaan<input className={inputControl} maxLength={500} value={question.prompt} onChange={event=>update({prompt:event.target.value})}/></label>
          {question.options.map((option,choice)=><label className={fieldLabel} key={choice}>Pilihan {choice+1}
            <input className={inputControl} maxLength={240} value={option} onChange={event=>{
              const options:typeof question.options=[...question.options];options[choice]=event.target.value;update({options});
            }}/>
          </label>)}
          <label className={fieldLabel}>Kunci jawaban<select className={inputControl} value={question.answer} onChange={event=>update({answer:Number(event.target.value)})}>
            <option value={0}>Pilihan 1</option><option value={1}>Pilihan 2</option><option value={2}>Pilihan 3</option>
          </select></label>
          <label className={fieldLabel}>Pembahasan<textarea className={textAreaControl} maxLength={600} value={question.explanation} onChange={event=>update({explanation:event.target.value})}/></label>
          <button className={textButton} type="button" onClick={()=>onChange({...value,questions:value.questions.filter((_,i)=>i!==index)})}>Hapus soal {index+1}</button>
        </fieldset>;
      })}
      <button className={textButton} type="button" disabled={value.questions.length>=questionCount} onClick={()=>onChange({...value,questions:[...value.questions,{prompt:"",options:["","",""],answer:0,explanation:""}]})}>Tambah soal</button>
    </fieldset>
  </>;
}

export function ChapterText({chapter}:{chapter:PublicChapter}) {
  return <>
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {schoolDetails.map(([key,label])=><div key={key}><dt className="text-sm text-madevi-muted">{label}</dt><dd>{chapter[key]}</dd></div>)}
    </dl>
    {schoolSections.map(([key,label])=><section key={key}><h2 className="font-semibold">{label}</h2><p className="whitespace-pre-wrap">{chapter[key]}</p></section>)}
  </>;
}

type Progress={revision:number;bestScore:number|null;attempts:number|null};
type QuizResult=Progress&{score:number;passed:boolean;feedback:{correct:boolean;answer:number;explanation:string}[]};
type QuizProps={chapter:PublicChapter;slug:string;revision:number};
export function ChapterQuiz(props:QuizProps) {
  const {data:session,isPending}=authClient.useSession();
  if(isPending)return <p role="status">Memeriksa sesi untuk latihan…</p>;
  return <QuizForm key={session?.user.id??"anonymous"} signedIn={Boolean(session?.user.id)} {...props}/>;
}

function QuizForm({chapter,slug,revision,signedIn}:QuizProps&{signedIn:boolean}) {
  const path=`/api/school/${slug}/quiz`;
  const [progress,setProgress]=useState<Progress|null>(null);
  const [answers,setAnswers]=useState<Record<number,number>>({});
  const [result,setResult]=useState<QuizResult|null>(null);
  const [message,setMessage]=useState("");
  const [anonymous,setAnonymous]=useState(!signedIn);
  const [pending,setPending]=useState(false);
  useEffect(()=>{
    if(!signedIn)return;
    const controller=new AbortController();
    async function load() {
      try {
        const response=await fetch(path,{signal:controller.signal});
        if(response.status===401){setAnonymous(true);return;}
        if(!response.ok)throw Error("Progres belum tersedia.");
        const next:Progress=await response.json();
        if(!controller.signal.aborted) {
          if(next.revision===revision)setProgress(next);
          else setMessage("Latihan sudah berubah. Muat ulang bab ini.");
        }
      } catch(error) {
        if(!controller.signal.aborted)setMessage((error as Error).message);
      }
    }
    void load();
    return ()=>controller.abort();
  },[path,revision,signedIn]);

  async function submit(event:React.FormEvent) {
    event.preventDefault();
    setPending(true);setMessage("");setResult(null);
    try {
      const response=await fetch(path,{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({revision,answers:chapter.questions.map((_,index)=>answers[index])})});
      const next=await response.json();
      if(!response.ok) {
        if(response.status===401)setAnonymous(true);
        throw Error(next.error?.message||"Jawaban belum tersimpan.");
      }
      setProgress(next);setResult(next);
    } catch(error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  }
  return <section className="space-y-3">
    <h2 className="font-semibold">Latihan formatif</h2>
    <p>Target latihan adalah empat jawaban benar dari lima. Anda dapat mencoba lagi dan melihat pembahasan setelah menjawab.</p>
    {progress?.bestScore!=null&&<p>Skor latihan terbaik {progress.bestScore}/5 · {progress.bestScore>=4?"Target latihan tercapai":"Target latihan belum tercapai"} · {progress.attempts} percobaan</p>}
    {anonymous&&<p>Masuk melalui tab Profil di menu untuk menjawab latihan dan menyimpan progres.</p>}
    <form className="space-y-3" onSubmit={submit}>
      {chapter.questions.map((question,index)=><fieldset className="space-y-2 rounded-lg border border-madevi-line p-3" key={index} disabled={!progress||pending}>
        <legend>{index+1}. {question.prompt}</legend>
        {question.options.map((option,choice)=><label key={choice} className="flex items-start gap-2">
          <input className="size-6 shrink-0" type="radio" name={`question-${index}`} value={choice} checked={answers[index]===choice}
            onChange={()=>setAnswers(current=>({...current,[index]:choice}))} required/>{option}
        </label>)}
      </fieldset>)}
      <button className={primaryButton} disabled={pending||!progress}>Kirim jawaban</button>
    </form>
    {message&&<p role="alert">{message}</p>}
    {result&&<div className="rounded-lg bg-madevi-soft p-4">
      <h3 className="font-semibold" aria-live="polite">Hasil latihan {result.score}/5</h3>
      <ol className="list-decimal space-y-2 pl-6">
        {result.feedback.map(({answer,correct,explanation},index)=><li key={index}>
          <strong>{correct?"Benar.":"Perlu ditinjau."}</strong> Jawaban {chapter.questions[index].options[answer]}. {explanation}
        </li>)}
      </ol>
    </div>}
  </section>;
}
