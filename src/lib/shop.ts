import { z } from "zod";

export const shopProductType = "shop_product";
export const shopCategories = {
  "produk-edukasi": "Produk Edukasi",
  "peralatan-belajar": "Peralatan Belajar",
} as const;

export const shopAvailability = {
  unknown: "Ketersediaan belum dikonfirmasi",
  available: "Tersedia saat diperiksa",
  unavailable: "Stok habis saat diperiksa",
} as const;

const affiliateLink = z.string().max(2048).regex(/^https:\/\/[^\s\\]+$/i)
  .pipe(z.url({ protocol: /^https$/, hostname: z.regexes.domain, normalize: true }).refine(value => {
    try {
      const url = new URL(value);
      return !url.username && !url.password && !url.port;
    } catch {
      return false;
    }
  }));

export const shopProductBody = z.object({
  format: z.literal("shop.v1"),
  description: z.string().trim().max(4000),
  merchant: z.string().trim().max(100),
  link: z.string().trim().pipe(z.union([z.literal(""), affiliateLink])),
  linkState: z.enum(["active", "unavailable"]),
  imageAlt: z.string().trim().max(240),
  imageCredit: z.string().trim().max(300),
  imagePermitted: z.boolean(),
  checkedOn: z.union([z.literal(""), z.iso.date()]),
  priceIdr: z.number().int().positive().max(1_000_000_000).nullable(),
  availability: z.enum(["unknown", "available", "unavailable"]),
}).strict();
export type ShopProduct = z.infer<typeof shopProductBody>;
export const emptyShopProduct: ShopProduct = {
  format: "shop.v1", description: "", merchant: "", link: "", linkState: "active",
  imageAlt: "", imageCredit: "", imagePermitted: false, checkedOn: "", priceIdr: null, availability: "unknown",
};

const dateInJakarta = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
});
export const shopPriceDays = 7;

export function isShopCategory(value: string): value is keyof typeof shopCategories {
  return Object.hasOwn(shopCategories, value);
}

export function shopPublicationIssue(product: ShopProduct, category?: string, imageIds?: string[], now = new Date()) {
  if (!category || !isShopCategory(category)) return "Pilih kategori produk.";
  if (!product.description || !product.merchant || !product.link) return "Lengkapi deskripsi, toko mitra, dan tautan afiliasi HTTPS.";
  if (imageIds?.length !== 1 || !product.imageAlt || !product.imageCredit || !product.imagePermitted) {
    return "Pasang satu foto produk, isi teks alternatif dan sumbernya, lalu konfirmasi izin penggunaan.";
  }
  if (!product.checkedOn || product.checkedOn > dateInJakarta.format(now)) return "Isi tanggal pemeriksaan produk yang sudah berlalu atau hari ini.";
}

export function currentShopPrice(product: ShopProduct, now = new Date()) {
  if (product.priceIdr === null || !product.checkedOn) return null;
  const age = (Date.parse(dateInJakarta.format(now)) - Date.parse(product.checkedOn)) / 86_400_000;
  return age >= 0 && age < shopPriceDays ? product.priceIdr : null;
}
