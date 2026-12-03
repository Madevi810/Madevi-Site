"use client";

import { useEffect, useState } from "react";
import { difficulties, tutorialCategories, tutorialNeedsSafetyReview, type Tutorial } from "@/lib/tutorial";
import { fieldLabel, inputControl, textAreaControl, textButton } from "./styles";

const textFields = [["symptoms","Gejala"],["solutions","Solusi"],["verification","Verifikasi"]] as const;

export function TutorialEditor({value,category,onChange}:{value:Tutorial;category:string;onChange:(value:Tutorial)=>void}) {
  const safety=value.safety??{risk:"routine",stopWhen:"",sourcesChecked:false};
  const needsSafety=tutorialNeedsSafetyReview(value,category);
  return <>
    <fieldset className="min-w-0 space-y-2 rounded-lg border border-madevi-line p-3">
      <legend>Tinjauan K3</legend>
      {category==="kesehatan-p3k" ? <p>Kategori Kesehatan &amp; P3K memerlukan tinjauan pemilik.</p> :
        <label className="flex items-start gap-2"><input type="checkbox" className="size-6" checked={safety.risk==="elevated"}
          onChange={event=>onChange({...value,safety:{...safety,risk:event.target.checked?"elevated":"routine",sourcesChecked:false}})}/>
          Topik perlu tinjauan keselamatan
        </label>}
      {needsSafety&&<>
        <label className={fieldLabel}>Kapan pembaca harus berhenti
          <textarea className={textAreaControl} maxLength={2000} value={safety.stopWhen}
            onChange={event=>onChange({...value,safety:{...safety,stopWhen:event.target.value}})}/>
        </label>
        <p>Isi peringatan sebelum langkah terkait. Pemilik mengonfirmasi tinjauan saat menyetujui revisi.</p>
        <label className="flex items-start gap-2"><input type="checkbox" className="size-6" checked={safety.sourcesChecked}
          onChange={event=>onChange({...value,safety:{...safety,sourcesChecked:event.target.checked}})}/>
          Rujukan keselamatan sudah diperiksa
        </label>
      </>}
    </fieldset>
    {textFields.map(([key,label])=><div key={key} className={fieldLabel}>
      <label htmlFor={`tutorial-${key}`}>{label}</label>
      <textarea id={`tutorial-${key}`} className={textAreaControl} value={value[key]} maxLength={2000}
        onChange={event=>onChange({...value,[key]:event.target.value})}/>
    </div>)}
    <fieldset className="min-w-0 space-y-3"><legend>Daftar alat</legend>
      {value.tools.map((item,index)=><div key={item.id} className="flex flex-wrap items-end gap-2">
        <div className={`${fieldLabel} flex-1 min-w-0`}><label htmlFor={item.id}>Alat {index+1}</label>
          <input id={item.id} className={inputControl} value={item.text} maxLength={2000}
            onChange={event=>onChange({...value,tools:value.tools.map(entry=>entry.id===item.id?{...entry,text:event.target.value}:entry)})}/></div>
        <button type="button" className={textButton} onClick={()=>onChange({...value,tools:value.tools.filter(entry=>entry.id!==item.id)})}>Hapus alat {index+1}</button>
      </div>)}
      <button type="button" className={textButton} disabled={value.tools.length>=20} onClick={()=>onChange({...value,tools:[...value.tools,{id:crypto.randomUUID(),text:""}]})}>Tambah alat</button>
    </fieldset>
    <fieldset className="min-w-0 space-y-3"><legend>Urutan langkah</legend>
      {value.steps.map((item,index)=>{
        const update=(fields:Partial<Tutorial["steps"][number]>)=>onChange({...value,steps:value.steps.map(entry=>entry.id===item.id?{...entry,...fields}:entry)});
        const moveUp=()=>{
          const steps=[...value.steps];
          [steps[index-1],steps[index]]=[steps[index],steps[index-1]];
          onChange({...value,steps});
        };
        return <fieldset key={item.id} className="min-w-0 space-y-2 rounded-lg border border-madevi-line p-3">
          <legend>Langkah {index+1}</legend>
          <div className={fieldLabel}><label htmlFor={`${item.id}-text`}>Instruksi {index+1}</label><textarea id={`${item.id}-text`} className={textAreaControl} value={item.text} maxLength={2000} onChange={event=>update({text:event.target.value})}/></div>
          <div className={fieldLabel}><label htmlFor={`${item.id}-mins`}>Menit untuk langkah {index+1}</label><input id={`${item.id}-mins`} className={inputControl} type="number" min={1} max={600} value={item.minutes??""} onChange={event=>update({minutes:event.target.value?Number(event.target.value):null})}/></div>
          <div className={fieldLabel}><label htmlFor={`${item.id}-warning`}>Peringatan K3 untuk langkah {index+1}</label><textarea id={`${item.id}-warning`} className={textAreaControl} value={item.warning} maxLength={2000} onChange={event=>update({warning:event.target.value})}/></div>
          <button type="button" className={textButton} disabled={index===0} onClick={moveUp}>Naikkan langkah {index+1}</button>
          <button type="button" className={textButton} onClick={()=>onChange({...value,steps:value.steps.filter(entry=>entry.id!==item.id)})}>Hapus langkah {index+1}</button>
        </fieldset>;
      })}
      <button type="button" className={textButton} disabled={value.steps.length>=20} onClick={()=>onChange({...value,steps:[...value.steps,{id:crypto.randomUUID(),text:"",warning:"",minutes:null}]})}>Tambah langkah</button>
    </fieldset>
  </>;
}

export function TutorialReading({value,storageKey,category,difficulty}:{value:Tutorial;storageKey?:string;category?:string;difficulty?:keyof typeof difficulties}) {
  const [checked,setChecked]=useState<string[]>([]);
  useEffect(()=>{
    if (!storageKey) return;
    try {
      const stored:unknown=JSON.parse(localStorage.getItem(storageKey)??"[]");
      if (Array.isArray(stored)) setChecked(stored.filter(entry=>typeof entry==="string"));
    } catch { setChecked([]); }
  },[storageKey]);
  function toggle(id:string) {
    const next=checked.includes(id)?checked.filter(entry=>entry!==id):[...checked,id];
    setChecked(next);
    try { if (storageKey) localStorage.setItem(storageKey,JSON.stringify(next)); } catch {}
  }
  const itemLabel=(id:string,text:string)=>storageKey?<label className="inline-flex min-h-8 items-start gap-2"><input className="mt-0.5 size-6 shrink-0" type="checkbox" checked={checked.includes(id)} onChange={()=>toggle(id)}/><span className="min-w-0">{text}</span></label>:text;
  return <div className="space-y-5 leading-relaxed [overflow-wrap:anywhere]">
    {(category||difficulty) && <p className="text-madevi-muted">{[category&&tutorialCategories[category as keyof typeof tutorialCategories],difficulty&&difficulties[difficulty],`${value.steps.reduce((sum,step)=>sum+(step.minutes??0),0)} menit`].filter(Boolean).join(" · ")}</p>}
    <section><h2>Gejala</h2><p className="whitespace-pre-wrap">{value.symptoms}</p></section>
    <section><h2>Alat</h2><ul className="space-y-2">{value.tools.map(item=><li key={item.id}>{itemLabel(item.id,item.text)}</li>)}</ul></section>
    <section><h2>Langkah rinci</h2>
    {value.safety?.stopWhen&&<p className="rounded-lg bg-madevi-soft p-3 whitespace-pre-wrap"><strong>Berhenti jika</strong> {value.safety.stopWhen}</p>}
    <ol className="list-decimal space-y-3 pl-5">{value.steps.map(item=><li key={item.id}>
      {item.warning&&<p className="my-1 rounded-lg bg-madevi-soft p-2"><strong>Peringatan K3.</strong> {item.warning}</p>}
      {itemLabel(item.id,item.text)}{item.minutes&&<span className="ml-2 text-sm text-madevi-muted">{item.minutes} menit</span>}
    </li>)}</ol></section>
    <section><h2>Solusi</h2><p className="whitespace-pre-wrap">{value.solutions}</p></section>
    <section><h2>Verifikasi</h2><p className="whitespace-pre-wrap">{value.verification}</p></section>
  </div>;
}
