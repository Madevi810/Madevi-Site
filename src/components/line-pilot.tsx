"use client";

import { useEffect,useState } from "react";
import { authClient } from "@/lib/auth-client";
import type { LineAction,LineOverview,LineProfile } from "@/lib/line-policy";
import { fieldLabel,inputControl,primaryButton,textAreaControl,textButton } from "./styles";

async function lineRequest(path:string,init?:RequestInit) {
  const response=await fetch(`/api/line${path}`,init);
  const data=await response.json();
  if(!response.ok)throw Error(data.error?.message||"Line sementara tidak tersedia.");
  return data;
}

export function LinePilot() {
  const {data:session,isPending}=authClient.useSession();
  if(isPending)return <p role="status">Memeriksa akses Line…</p>;
  if(!session?.user.id)return <p>Madevi Line masih tertutup.</p>;
  return <LineAccess key={session.user.id}/>;
}

function LineAccess() {
  const [overview,setOverview]=useState<LineOverview|null>(null);
  const [problem,setProblem]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    lineRequest("",{signal:controller.signal}).then(data=>{
      if(!controller.signal.aborted)setOverview(data);
    }).catch(error=>{
      if(!controller.signal.aborted)setProblem(error.message);
    });
    return ()=>controller.abort();
  },[]);
  if(problem)return <p role="status">{problem}</p>;
  if(!overview)return <p role="status">Memuat Line…</p>;
  return <LineDashboard initial={overview}/>;
}

function LineDashboard({initial}:{initial:LineOverview}) {
  const [overview,setOverview]=useState(initial);
  const [profile,setProfile]=useState<LineProfile>(initial.profile);
  const [handle,setHandle]=useState("");
  const [found,setFound]=useState<Pick<LineOverview["profile"],"handle"|"name"|"bio">|null>(null);
  const [reportTarget,setReportTarget]=useState("");
  const [reason,setReason]=useState("");
  const [reportAttempt,setReportAttempt]=useState<{handle:string;message:string;requestId:string}|null>(null);
  const [message,setMessage]=useState("");
  const [pending,setPending]=useState(false);

  async function run(action:()=>Promise<void>) {
    setPending(true);setMessage("");
    try {await action();}
    catch(error){setMessage((error as Error).message);}
    finally{setPending(false);}
  }
  async function change(method:"PATCH"|"POST",data:LineProfile|LineAction,message:string) {
    await run(async()=>{
      await lineRequest("",{method,headers:{"content-type":"application/json"},body:JSON.stringify(data)});
      setFound(null);
      if(method==="POST"&&"action" in data&&data.action==="report") {
        setReportTarget("");setReason("");setReportAttempt(null);
      }
      setOverview(await lineRequest(""));
      setMessage(message);
    });
  }
  function button(action:"request"|"accept"|"remove"|"block"|"unblock",target:string,label:string) {
    return <button type="button" className={textButton} disabled={pending} onClick={()=>{
      if(action==="block"&&!window.confirm(`Blokir @${target}? Permintaan atau pertemanan akan dihapus.`))return;
      void change("POST",{action,handle:target},"Perubahan tersimpan.");
    }}>{label}</button>;
  }
  function reportButton(target:string) {
    return <button type="button" className={textButton} disabled={pending} onClick={()=>{setReportTarget(target);setReason("");}}>Laporkan @{target}</button>;
  }
  return <div className="max-w-2xl space-y-5 py-4 [overflow-wrap:anywhere]" lang="id">
    <p>Uji tertutup · gunakan data sintetis.</p>
    {message&&<p role="status">{message}</p>}
    <section className="space-y-3"><h2 className="font-semibold">Profil saya @{overview.profile.handle}</h2>
      <form className="space-y-3" onSubmit={event=>{
        event.preventDefault();
        const {name,bio,visibility}=profile;
        void change("PATCH",{name,bio,visibility},"Profil tersimpan.");
      }}>
        <label className={fieldLabel}>Nama tampilan<input className={inputControl} value={profile.name} maxLength={80} required onChange={event=>setProfile({...profile,name:event.target.value})}/></label>
        <label className={fieldLabel}>Bio<textarea className={textAreaControl} value={profile.bio} maxLength={500} onChange={event=>setProfile({...profile,bio:event.target.value})}/></label>
        <label className={fieldLabel}>Visibilitas<select className={inputControl} value={profile.visibility} onChange={event=>setProfile({...profile,visibility:event.target.value as LineProfile["visibility"]})}>
          <option value="private">Hanya saya</option><option value="friends">Teman</option><option value="pilot">Anggota uji</option>
        </select></label>
        <button className={primaryButton} disabled={pending}>Simpan profil</button>
      </form>
    </section>
    <section className="space-y-3"><h2 className="font-semibold">Cari profil Line</h2>
      <form className="space-y-3" onSubmit={event=>{
        event.preventDefault();setFound(null);
        void run(async()=>setFound(await lineRequest(`?handle=${encodeURIComponent(handle)}`)));
      }}>
        <label className={fieldLabel}>Nama pengguna Line<input className={inputControl} value={handle} maxLength={30} required onChange={event=>setHandle(event.target.value)}/></label>
        <button className={primaryButton} disabled={pending}>Cari nama pengguna</button>
      </form>
      {found&&<div className="rounded-lg bg-madevi-soft p-3"><h3>{found.name} @{found.handle}</h3><p className="whitespace-pre-wrap">{found.bio}</p>
        {found.handle!==overview.profile.handle&&<>
          {!overview.connections.some(item=>item.handle===found.handle)&&button("request",found.handle,`Ajukan pertemanan ke @${found.handle}`)}
          {button("block",found.handle,`Blokir @${found.handle}`)}{reportButton(found.handle)}
        </>}
      </div>}
    </section>
    <section><h2 className="font-semibold">Pertemanan dan permintaan</h2>
      {overview.connections.length===0?<p>Belum ada hubungan.</p>:<ul className="space-y-2">{overview.connections.map(({handle,state})=><li key={handle}>
        @{handle} · {state==="friend"?"Teman":state==="incoming"?"Permintaan masuk":"Permintaan dikirim"}
        {state==="incoming"&&button("accept",handle,`Terima permintaan @${handle}`)}
        {button("remove",handle,state==="friend"?`Cabut pertemanan @${handle}`:`Hapus permintaan @${handle}`)}
        {button("block",handle,`Blokir @${handle}`)}{reportButton(handle)}
      </li>)}</ul>}
    </section>
    <section><h2 className="font-semibold">Blokir saya</h2>
      {overview.blocked.length===0?<p>Belum ada blokir.</p>:<ul>{overview.blocked.map(handle=><li key={handle}>
        @{handle} {button("unblock",handle,`Buka blokir @${handle}`)}{reportButton(handle)}
      </li>)}</ul>}
    </section>
    {reportTarget&&<form className="space-y-3 rounded-lg border border-madevi-line p-3" onSubmit={event=>{
      event.preventDefault();
      const message=reason.trim();
      const attempt=reportAttempt?.handle===reportTarget&&reportAttempt.message===message
        ? reportAttempt : {handle:reportTarget,message,requestId:crypto.randomUUID()};
      setReportAttempt(attempt);
      void change("POST",{action:"report",...attempt},"Laporan dikirim ke pemilik.");
    }}>
      <h2 className="font-semibold">Laporkan @{reportTarget}</h2>
      <label className={fieldLabel}>Alasan laporan<textarea className={textAreaControl} value={reason} minLength={10} maxLength={1000} required onChange={event=>setReason(event.target.value)}/></label>
      <button className={primaryButton} disabled={pending}>Kirim laporan Line</button>
      <button type="button" className={textButton} onClick={()=>setReportTarget("")}>Batal</button>
    </form>}
  </div>;
}
