import { z } from "zod";
import { shopAvailability, shopCategories, type ShopProduct } from "@/lib/shop";
import { ShopImage } from "./shop-product";
import { fieldLabel, inputControl, textAreaControl } from "./styles";

export function ShopProductEditor({ product, onChange, category, onCategory, mediaId, onMediaId, onPhoto, pending }: {
  product: ShopProduct;
  onChange: (product: ShopProduct) => void;
  category: string;
  onCategory: (category: string) => void;
  mediaId: string;
  onMediaId: (id: string) => void;
  onPhoto: (file: File | null) => void;
  pending: boolean;
}) {
  const set = <K extends keyof ShopProduct,>(key: K, value: ShopProduct[K]) => onChange({ ...product, [key]:value });
  return <fieldset className="min-w-0 space-y-3" disabled={pending}>
    <legend className="font-semibold">Informasi produk</legend>
    <div className={fieldLabel}><label htmlFor="shop-product-category">Kategori</label>
      <select id="shop-product-category" className={inputControl} value={category} onChange={event=>onCategory(event.target.value)}>
        <option value="">Pilih kategori</option>
        {Object.entries(shopCategories).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    <label className={fieldLabel}>Deskripsi produk
      <textarea className={textAreaControl} rows={5} maxLength={4000} value={product.description} onChange={event=>set("description",event.target.value)}/>
    </label>
    <label className={fieldLabel}>Toko mitra
      <input className={inputControl} maxLength={100} value={product.merchant} onChange={event=>set("merchant",event.target.value)}/>
    </label>
    <label className={fieldLabel}>Tautan afiliasi HTTPS
      <input className={inputControl} type="url" spellCheck={false} maxLength={2048} value={product.link} onChange={event=>set("link",event.target.value)}/>
    </label>
    <div className={fieldLabel}><label htmlFor="shop-link-state">Status tautan</label>
      <select id="shop-link-state" className={inputControl} value={product.linkState} onChange={event=>set("linkState",event.target.value as ShopProduct["linkState"])}>
        <option value="active">Aktif</option>
        <option value="unavailable">Sementara tidak tersedia</option>
      </select>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className={fieldLabel}>Harga indikatif (rupiah, opsional)
        <input className={inputControl} type="number" min={1} max={1_000_000_000} step={1} value={product.priceIdr??""}
          onChange={event=>set("priceIdr",event.target.value ? event.target.valueAsNumber : null)}/>
      </label>
      <label className={fieldLabel}>Tanggal pemeriksaan
        <input className={inputControl} type="date" value={product.checkedOn} onChange={event=>set("checkedOn",event.target.value)}/>
      </label>
      <div className={fieldLabel}><label htmlFor="shop-availability">Ketersediaan</label>
        <select id="shop-availability" className={inputControl} value={product.availability} onChange={event=>set("availability",event.target.value as ShopProduct["availability"])}>
          {Object.entries(shopAvailability).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
      </div>
    </div>
    <fieldset className="min-w-0 space-y-3 rounded-lg border border-madevi-line p-3">
      <legend className="font-semibold">Foto dan sumber</legend>
      {z.uuid().safeParse(mediaId.trim()).success && <ShopImage imageId={mediaId.trim()} alt={product.imageAlt||"Foto produk saat ini"}
        className="h-24 w-32 rounded-lg border border-madevi-line bg-madevi-soft object-contain"/>}
      <label className={fieldLabel}>Unggah foto produk
        <input className="w-full" type="file" name="shop-image" accept="image/jpeg,image/png,image/webp"
          aria-describedby="shop-image-help" onChange={event=>{
            onPhoto(event.target.files?.[0]??null);set("imagePermitted",false);
          }}/>
      </label>
      <p id="shop-image-help" className="text-sm text-madevi-muted">JPEG, PNG, atau WebP hingga 2 MB. Foto baru diunggah saat draf disimpan.</p>
      <label className={fieldLabel}>ID foto dari pustaka (opsional)
        <input className={inputControl} spellCheck={false} value={mediaId} maxLength={36} onChange={event=>{
          onMediaId(event.target.value);set("imagePermitted",false);
        }}/>
      </label>
      <label className={fieldLabel}>Teks alternatif foto
        <input className={inputControl} value={product.imageAlt} maxLength={240} onChange={event=>set("imageAlt",event.target.value)}/>
      </label>
      <label className={fieldLabel}>Sumber dan atribusi foto
        <input className={inputControl} value={product.imageCredit} maxLength={300} onChange={event=>set("imageCredit",event.target.value)}/>
      </label>
      <label className="flex items-start gap-2">
        <input className="size-6 shrink-0" type="checkbox" checked={product.imagePermitted} onChange={event=>set("imagePermitted",event.target.checked)}/>
        Foto dan deskripsi buatan Madevi atau sudah memiliki izin publikasi.
      </label>
    </fieldset>
  </fieldset>;
}
