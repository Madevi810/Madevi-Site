import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { queryInput } from "@/lib/api";
import { listShopCatalog } from "@/lib/content";
import { isShopCategory, shopCategories, shopProductBody, shopProductType } from "@/lib/shop";
import { ShopImage, ShopProductFacts } from "./shop-product";
import { inputControl, primaryButton } from "./styles";

const path = "/ruang/shop";

export async function ShopCatalog({ params }: { params: Record<string, unknown> }) {
  const q = typeof params.q==="string" ? params.q.trim().slice(0, 100) : "";
  const category = typeof params.category==="string" && isShopCategory(params.category) ? params.category : "";
  const page = typeof params.page==="string" && /^\d{1,4}$/.test(params.page) ? Math.min(1000, Math.max(1, Number(params.page))) : 1;
  const data = await listShopCatalog(queryInput.parse({ space:"shop", q, category:category||undefined, page, limit:18 })).catch(()=>null);
  const filtered = Boolean(q || category);
  const href = (number:number) => `${path}?${new URLSearchParams({ q, category, page:String(number) })}`;

  return <section lang="id" aria-label="Katalog Madevi Shop" className="max-w-6xl py-3">
    <p className="mb-6 max-w-prose text-base leading-relaxed text-madevi-muted">Temukan produk edukasi dan peralatan belajar dari toko mitra.</p>
    {!data ? <p role="alert">Katalog sementara tidak dapat dimuat.</p> :
      data.total===0 && !filtered && page===1 ?
        <div className="rounded-2xl border border-madevi-line bg-madevi-surface px-6 py-10 sm:px-9">
          <span className="grid size-12 place-items-center rounded-xl bg-madevi-soft text-madevi-accent"><ShoppingBag size={23} aria-hidden="true"/></span>
          <h2 className="mb-2 mt-5 text-xl font-semibold">Katalog belum tersedia</h2>
          <p className="m-0 text-madevi-muted">Produk akan tampil di sini setelah dipublikasikan.</p>
        </div> : <>
        <form action={path} className="mb-6 flex flex-wrap items-end gap-4 rounded-2xl border border-madevi-line bg-madevi-surface p-4">
          <label className="grid w-full gap-2 sm:w-auto sm:flex-1">Cari produk
            <input className={inputControl} name="q" type="search" maxLength={100} defaultValue={q}/>
          </label>
          <div className="grid w-full gap-2 sm:w-54"><label htmlFor="shop-category-filter">Kategori</label>
            <select id="shop-category-filter" className={inputControl} name="category" defaultValue={category}>
              <option value="">Semua kategori</option>
              {Object.entries(shopCategories).map(([id,label])=><option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <button className={primaryButton}>Terapkan filter</button>
        </form>
        {data.items.length ? <ul className="grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map(item=>{
            const link = `/baca/shop/${item.slug}`;
            if (item.type!==shopProductType) return <li key={item.id} className="rounded-xl border border-madevi-line bg-madevi-surface p-4">
              <h2 className="m-0 text-base font-semibold"><Link className="underline" href={link}>{item.title}</Link></h2>
              {item.metadata.description && <p>{item.metadata.description}</p>}
            </li>;
            const product = shopProductBody.safeParse(item.body);
            if (!product.success) return null;
            const categoryId = item.metadata.category;
            return <li key={item.id} className="min-w-0 overflow-hidden rounded-2xl border border-madevi-line bg-madevi-surface [overflow-wrap:anywhere]">
              {item.imageId && <figure className="m-0 bg-madevi-soft">
                <ShopImage imageId={item.imageId} alt={product.data.imageAlt} className="aspect-[4/3] w-full object-contain"/>
                <figcaption className="px-4 py-2 text-xs text-madevi-muted">{product.data.imageCredit}</figcaption>
              </figure>}
              <div className="space-y-3 p-4">
                {categoryId && isShopCategory(categoryId) && <p className="m-0 text-sm text-madevi-muted">{shopCategories[categoryId]}</p>}
                <h2 className="m-0 text-lg font-semibold"><Link className="inline-flex min-h-8 items-center underline underline-offset-4" href={link}>{item.title}</Link></h2>
                <ShopProductFacts product={product.data}/>
                <p className="line-clamp-2 leading-relaxed">{product.data.description}</p>
                {product.data.linkState==="unavailable" && <p className="text-sm text-madevi-muted">Tautan toko sementara tidak tersedia.</p>}
              </div>
            </li>;
          })}
        </ul> : <div className="rounded-xl border border-madevi-line bg-madevi-surface p-5">
          <p>Tidak ada produk yang cocok.</p>
          <Link className="inline-flex min-h-8 items-center underline" href={path}>Lihat semua produk</Link>
        </div>}
        {(page>1 || page*data.limit<data.total) && <nav aria-label="Halaman katalog" className="my-4 flex flex-wrap items-center gap-4">
          {page>1 && <Link className="inline-flex min-h-8 items-center underline" href={href(page-1)}>Sebelumnya</Link>}
          <span>Halaman {page}</span>
          {page<1000 && page*data.limit<data.total && <Link className="inline-flex min-h-8 items-center underline" href={href(page+1)}>Berikutnya</Link>}
        </nav>}
      </>}
  </section>;
}
