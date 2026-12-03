"use client";

import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import {
  servicePilot, serviceStatuses, type ServiceChange, type ServiceEvent, type ServiceFileKind,
  type ServiceOrder, type ServiceOrderDetail,
} from "@/lib/services-policy";
import { adminJson, adminRequest, AdminPageNav, localDate, useAdminData } from "./admin-data";
import { fieldLabel, inputControl, primaryButton, textAreaControl, textButton } from "./styles";

const endpoint = "/api/services/orders";
const surface = "space-y-4 rounded-xl border border-madevi-line bg-madevi-surface p-4 sm:p-6";
const currency = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const eventLabel: Record<ServiceEvent["action"], string> = {
  create: "Brief diterima", analyze: "Analisis dimulai", quote: "Penawaran dibuat",
  accept_quote: "Lingkup dan harga disetujui", start: "Pengerjaan dimulai", submit_draft: "Draf dikirim",
  request_changes: "Revisi diminta", approve_draft: "Draf disetujui", deliver: "Hasil diserahkan", revoke: "Akses berkas dicabut",
};

export function ServicesPilot() {
  const { data: session, isPending } = authClient.useSession();
  return <section lang="id" className="max-w-4xl space-y-5 py-4">
    <div className={surface}>
      <h2 className="text-xl font-semibold">{servicePilot.name}</h2>
      <p>Kirim tujuan desain dan target audiens. Pemilik menyiapkan penawaran, draf untuk ditinjau, dan hasil akhir visual.</p>
      <p>Uji lokal dengan data sintetis. Harga ditetapkan dalam penawaran per pesanan.</p>
    </div>
    {isPending ? <p role="status">Memeriksa sesi…</p> : session?.user.id ?
      <ServicesOrders key={session.user.id} /> : <p>Masuk melalui tab Profil di menu untuk membuka pesanan uji.</p>}
  </section>;
}

export function ServicesOrders({ admin = false }: { admin?: boolean }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState("");
  const [brief, setBrief] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const attempt = useRef<{ id: string; brief: string } | null>(null);
  const list = useAdminData<{ items: Pick<ServiceOrder, "id" | "status" | "createdAt" | "customer">[]; hasNext: boolean }>(`${endpoint}?page=${page}`);
  const detail = useAdminData<ServiceOrderDetail>(selected ? `${endpoint}/${selected}` : "");

  async function submitBrief(event: React.FormEvent) {
    event.preventDefault();
    const body = attempt.current?.brief === brief.trim() ? attempt.current : { id: crypto.randomUUID(), brief: brief.trim() };
    attempt.current = body;
    setPending(true);
    setMessage("");
    try {
      const result = await adminRequest<{ id: string }>(endpoint, adminJson("POST", body));
      attempt.current = null;
      setBrief("");
      setPage(1);
      setSelected(result.id);
      list.reload();
      setMessage("Brief tersimpan.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  return <div className="max-w-4xl space-y-5 [overflow-wrap:anywhere]" lang="id">
    {!admin && <form className={surface} onSubmit={submitBrief}>
      <h2 className="text-lg font-semibold">Kirim brief</h2>
      <label className={fieldLabel}>Brief desain
        <textarea className={textAreaControl} value={brief} onChange={event=>setBrief(event.target.value)} minLength={20} maxLength={4000} rows={4} required />
      </label>
      <button className={primaryButton} disabled={pending}>Kirim brief</button>
      {message && <p role="status">{message}</p>}
    </form>}
    <section className={surface}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{admin ? "Antrean pesanan" : "Pesanan saya"}</h2>
        <button type="button" className={textButton} onClick={()=>{list.reload();detail.reload();}}>Muat ulang pesanan</button>
      </div>
      {list.error ? <p role="alert">{list.error}</p> : list.data ? list.data.items.length ?
        <ul className="space-y-2 pl-0">
          {list.data.items.map(item=><li key={item.id} className="list-none">
            <button type="button" className={`${textButton} min-h-8 text-left`} aria-pressed={selected===item.id} onClick={()=>setSelected(item.id)}>
              Pesanan {item.id.slice(0, 8)} · {serviceStatuses[item.status]}{item.customer ? ` · @${item.customer}` : ""}
              <span className="block text-sm">{localDate(item.createdAt)}</span>
            </button>
          </li>)}
        </ul> : <p>Belum ada pesanan.</p> : <p role="status">Memuat pesanan…</p>}
      {(page>1||list.data?.hasNext) && <AdminPageNav page={page} next={list.data?.hasNext} move={setPage}/>}
    </section>
    {selected && (detail.error ? <p role="alert">{detail.error}</p> : detail.data ?
      <OrderDetail key={detail.data.id} order={detail.data} admin={admin} refresh={()=>{detail.reload();list.reload();}}/> :
      <p role="status">Memuat rincian…</p>)}
  </div>;
}

type Change = ServiceChange extends infer T ? T extends ServiceChange ? Omit<T, "expectedVersion"> : never : never;

function OrderDetail({ order, admin, refresh }: { order: ServiceOrderDetail; admin: boolean; refresh: () => void }) {
  const url = `${endpoint}/${order.id}`;
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const fileUrl = (kind: ServiceFileKind) => `${url}/files/${kind}?version=${order.version}`;
  const expired = order.deliveryExpiresAt !== null && new Date(order.deliveryExpiresAt).getTime() <= Date.now();
  async function perform(path: string, options: RequestInit) {
    setPending(true);
    setMessage("");
    try {
      await adminRequest(path, options);
      setMessage("Pesanan diperbarui.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      refresh();
      setPending(false);
    }
  }
  function change(action: Change) {
    return perform(url, adminJson("PATCH", { ...action, expectedVersion: order.version }));
  }
  function action(label: string, input: Change, confirmation?: string) {
    return <button type="button" className={primaryButton} disabled={pending} onClick={()=>{
      if (!confirmation || window.confirm(confirmation)) void change(input);
    }}>{label}</button>;
  }
  function upload(kind: ServiceFileKind, label: string) {
    return <form className="space-y-3" onSubmit={event=>{
      event.preventDefault();
      const body = new FormData(event.currentTarget);
      body.set("expectedVersion", String(order.version));
      void perform(`${url}/files/${kind}`, { method: "POST", body });
    }}>
      <label className={fieldLabel}>{label}
        <input className="block w-full" type="file" name="file" accept="image/png,image/jpeg,image/webp" required/>
      </label>
      <button className={primaryButton} disabled={pending}>{kind==="draft" ? "Kirim draf" : "Serahkan hasil"}</button>
    </form>;
  }
  return <article className={surface} aria-labelledby="service-order-heading">
    <div>
      <h2 id="service-order-heading" className="text-xl font-semibold">Pesanan {order.id.slice(0, 8)}</h2>
      <p>{serviceStatuses[order.status]} · Versi {order.version}</p>
    </div>
    <section><h3 className="font-semibold">Brief desain</h3><p className="whitespace-pre-wrap">{order.brief}</p></section>
    {order.quoteScope && order.quoteAmount !== null && <section className="rounded-lg bg-madevi-soft p-4">
      <h3 className="font-semibold">Penawaran</h3>
      <p className="whitespace-pre-wrap">{order.quoteScope}</p>
      <p>{currency.format(order.quoteAmount)} · {order.quoteAccepted ? "Disetujui pemesan" : "Menunggu persetujuan"}</p>
    </section>}
    {!order.accessRevoked && order.status==="client_review" && <section>
      <h3 className="font-semibold">Draf untuk ditinjau</h3>
      <img src={fileUrl("draft")} alt="Draf visual yang dikirim pemilik" className="max-h-96 max-w-full rounded-lg object-contain"/>
      {order.draftApproved && <p>Draf sudah disetujui.</p>}
    </section>}
    {order.status==="delivered" && !order.accessRevoked && <section>
      <h3 className="font-semibold">Hasil akhir</h3>
      {expired ? <p>Akses unduhan sudah berakhir.</p> : <>
        <p>Akses unduhan sampai {localDate(order.deliveryExpiresAt)}.</p>
        <a className="inline-flex min-h-8 items-center underline" href={fileUrl("delivery")}>Unduh hasil WebP</a>
      </>}
    </section>}
    {order.accessRevoked && <p>Akses berkas sudah dicabut.</p>}
    {message && <p role="status">{message}</p>}
    {!order.accessRevoked && <div className="space-y-4" key={order.version}>
      {admin && order.status==="received" && action("Mulai analisis", {action:"analyze"})}
      {admin && order.status==="analysis" && !order.quoteAccepted && <form className="space-y-3" onSubmit={event=>{
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void change({action:"quote",scope:String(form.get("scope")),amount:Number(form.get("amount"))});
      }}>
        <label className={fieldLabel}>Lingkup pekerjaan
          <textarea className={textAreaControl} name="scope" defaultValue={order.quoteScope??""} rows={3} minLength={20} maxLength={2000} required/>
        </label>
        <label className={fieldLabel}>Harga penawaran (rupiah)
          <input className={inputControl} name="amount" type="number" defaultValue={order.quoteAmount??""} min={1000} max={1_000_000_000} step={1} required/>
        </label>
        <button className={primaryButton} disabled={pending}>Simpan penawaran</button>
      </form>}
      {admin && order.status==="analysis" && order.quoteAccepted && action("Mulai pengerjaan", {action:"start"})}
      {!admin && order.status==="analysis" && !order.quoteAccepted && order.quoteAmount!==null &&
        action("Setujui lingkup dan harga", {action:"accept_quote"}, `Setujui lingkup penawaran sebesar ${currency.format(order.quoteAmount)}?`)}
      {admin && order.status==="drafting" && upload("draft", "Berkas draf visual")}
      {admin && order.status==="client_review" && order.draftApproved && upload("delivery", "Berkas hasil akhir")}
      {!admin && order.status==="client_review" && !order.draftApproved && <>
        {action("Setujui draf", {action:"approve_draft"}, "Setujui draf yang sedang ditampilkan?")}
        <form className="space-y-3" onSubmit={event=>{
          event.preventDefault();
          void change({action:"request_changes",note:String(new FormData(event.currentTarget).get("note"))});
        }}>
          <label className={fieldLabel}>Catatan revisi<textarea className={textAreaControl} name="note" minLength={10} maxLength={1000} required/></label>
          <button className={primaryButton} disabled={pending}>Minta revisi</button>
        </form>
      </>}
      {admin && (order.status==="client_review" || order.status==="delivered") && <form className="space-y-3" onSubmit={event=>{
        event.preventDefault();
        if (window.confirm("Cabut akses berkas untuk pesanan ini?")) void change({action:"revoke",note:String(new FormData(event.currentTarget).get("reason"))});
      }}>
        <label className={fieldLabel}>Alasan pencabutan akses<textarea className={textAreaControl} name="reason" minLength={10} maxLength={1000} required/></label>
        <button className={primaryButton} disabled={pending}>Cabut akses berkas</button>
      </form>}
    </div>}
    <section>
      <h3 className="font-semibold">Riwayat pesanan</h3>
      <ol className="space-y-2 pl-5">{order.events.map(event=><li key={event.version}>
        {eventLabel[event.action]} · {localDate(event.createdAt)}
        {event.amount!==null && <p>{currency.format(event.amount)}</p>}
        {event.note && <p className="whitespace-pre-wrap">{event.note}</p>}
      </li>)}</ol>
    </section>
  </article>;
}
