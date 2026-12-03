import { ArrowUpRight } from "lucide-react";
import { currentShopPrice, shopAvailability, type ShopProduct } from "@/lib/shop";
import { primaryButton } from "./styles";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const localDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });

export function ShopImage({ imageId, alt, className }: { imageId: string; alt: string; className: string }) {
  return <img src={`/api/media/${imageId}`} alt={alt} loading="lazy" className={className}/>;
}

export function ShopProductFacts({ product }: { product: ShopProduct }) {
  const price = currentShopPrice(product);
  return <div className="space-y-1">
    {product.merchant && <p className="m-0 font-semibold">{product.merchant}</p>}
    <p className="m-0">{price === null ? "Cek harga terbaru di toko mitra." : `Harga indikatif ${rupiah.format(price)}`}</p>
    <p className="m-0 text-sm text-madevi-muted">{shopAvailability[product.availability]}</p>
    {product.checkedOn && <p className="m-0 text-sm text-madevi-muted">Diperiksa <time dateTime={product.checkedOn}>{localDate.format(new Date(product.checkedOn))}</time></p>}
  </div>;
}

export function ShopProductDetails({ product, imageId, category, preview = false }: {
  product: ShopProduct; imageId?: string; category?: string; preview?: boolean;
}) {
  return <div lang="id" className="my-6 grid max-w-5xl gap-6 [overflow-wrap:anywhere] md:grid-cols-2">
    {imageId && <figure className="m-0 self-start overflow-hidden rounded-2xl border border-madevi-line bg-madevi-surface">
      <ShopImage imageId={imageId} alt={product.imageAlt} className="aspect-square w-full object-contain"/>
      {product.imageCredit && <figcaption className="border-t border-madevi-line px-4 py-3 text-sm text-madevi-muted">{product.imageCredit}</figcaption>}
    </figure>}
    <section className="self-start space-y-5 rounded-2xl border border-madevi-line bg-madevi-surface p-5 sm:p-7">
      {category && <p className="m-0 text-sm text-madevi-muted">{category}</p>}
      <ShopProductFacts product={product}/>
      <p className="whitespace-pre-wrap leading-relaxed">{product.description}</p>
      <div className="space-y-3 border-t border-madevi-line pt-4">
        <p className="text-sm text-madevi-muted">Madevi dapat menerima komisi dari pembelian melalui tautan afiliasi.</p>
        {product.linkState==="unavailable" ? <p>Tautan toko sementara tidak tersedia.</p> :
          product.link && !preview && <a className={`${primaryButton} min-h-11 text-center`} href={product.link} rel="sponsored noopener noreferrer">
            Lihat di {product.merchant}<ArrowUpRight size={17} aria-hidden="true"/>
          </a>}
        {preview && product.link && <p className="text-sm">Tujuan toko {product.link}</p>}
      </div>
    </section>
  </div>;
}
