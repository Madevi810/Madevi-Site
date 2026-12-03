"use client";

import { useState } from "react";
import { lengthConverter as converter } from "@/lib/unit-converter";
import { inputControl } from "./styles";

export function UnitConverter() {
  const [value,setValue]=useState<string>(converter.example.value);
  const [from,setFrom]=useState<string>(converter.example.from);
  const [to,setTo]=useState<string>(converter.example.to);
  const input=converter.input.safeParse({value,from,to});
  const result=input.success?converter.calculate(input.data):null;
  const options=Object.entries(converter.units).map(([id,unit])=><option key={id} value={id}>{unit.label} ({id})</option>);
  return <section lang="id" className="max-w-2xl space-y-4 py-4">
    <p>Masukkan panjang tanpa pemisah ribuan. Gunakan koma atau titik untuk desimal.</p>
    <form className="grid gap-3 sm:grid-cols-3" onSubmit={event=>event.preventDefault()}>
      <label>Panjang<input className={`${inputControl} w-full`} value={value} inputMode="decimal" maxLength={25}
        aria-describedby="conversion-feedback" onChange={event=>setValue(event.target.value)} /></label>
      <label>Dari satuan<select className={`${inputControl} w-full`} value={from} onChange={event=>setFrom(event.target.value)}>{options}</select></label>
      <label>Ke satuan<select className={`${inputControl} w-full`} value={to} onChange={event=>setTo(event.target.value)}>{options}</select></label>
    </form>
    <div id="conversion-feedback" role="status" className="rounded-xl bg-madevi-surface p-4">
      {result ? <><p className="text-xl font-semibold break-all">Hasil {result.value.replace(".",",")} {to}</p>
        <p>{result.rounded ? "Hasil dibulatkan." : "Hasil tepat."}</p></> : <p>{input.error?.issues[0]?.message}</p>}
    </div>
    <h2 className="font-semibold">Rumus dan presisi</h2>
    <p>Hasil = panjang × mikrometer per satuan asal ÷ mikrometer per satuan tujuan.</p>
    {input.success&&<p>Faktor {input.data.from} = {converter.units[input.data.from].micrometers.toString()} µm. Faktor {input.data.to} = {converter.units[input.data.to].micrometers.toString()} µm.</p>}
    <p>Maksimal {converter.precision} digit desimal. Pada digit terakhir, nilai tepat di tengah dibulatkan ke atas.</p>
    <a className="underline" rel="noreferrer" href="https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors">Rujukan faktor konversi NIST</a>
  </section>;
}
