import { z } from "zod";

const units = {
  mm: {label:"Milimeter",micrometers:1000n},
  cm: {label:"Sentimeter",micrometers:10000n},
  m: {label:"Meter",micrometers:1000000n},
  km: {label:"Kilometer",micrometers:1000000000n},
  in: {label:"Inci",micrometers:25400n},
  ft: {label:"Kaki",micrometers:304800n},
} as const;
const unit = z.enum(["mm","cm","m","km","in","ft"]);
const input = z.object({
  value:z.string().trim().regex(/^\d{1,12}(?:[.,]\d{1,6})?$/, "Masukkan 1–12 digit sebelum koma dan maksimal 6 digit desimal."),
  from:unit,
  to:unit,
});
const scale=1_000_000n;

export const lengthConverter = {
  id:"konverter-panjang",
  version:"1",
  category:"kalkulator-konverter",
  title:"Konverter satuan panjang",
  precision:6,
  units,
  input,
  example:{value:"1",from:"in",to:"cm",result:"2.54"},
  calculate({value,from,to}:z.infer<typeof input>) {
    const [whole,fraction=""]=value.replace(",",".").split(".");
    const scaledInput=BigInt(whole)*scale+BigInt(fraction.padEnd(6,"0"));
    const numerator=scaledInput*units[from].micrometers;
    const denominator=units[to].micrometers;
    const result=(numerator+denominator/2n)/denominator;
    const decimals=(result%scale).toString().padStart(6,"0").replace(/0+$/,"");
    return {value:`${result/scale}${decimals?'.'+decimals:''}`,rounded:numerator%denominator!==0n};
  },
} as const;

export const toolRegistry = [lengthConverter] as const;
