import sharp from "sharp";
import { z } from "zod";
import { apiRoute } from "@/lib/api-response";
import { failure, readLimitedBody } from "@/lib/api";
import { libraryMaxFile } from "@/lib/library-file";
import { withUploadCapacity } from "@/lib/upload-capacity";
import { changeServiceOrder, readServiceFile } from "@/lib/services";
import { serviceActor, serviceCache, serviceFailure } from "@/lib/services-access";
import { fileKindSchema, serviceVersion } from "@/lib/services-policy";

type Context = { params: Promise<{ id: string; kind: string }> };
const filePath = z.object({ id: z.uuid(), kind: fileKindSchema });
const revisionText = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(serviceVersion);

async function handleGET(request: Request, { params }: Context) {
  const actor = await serviceActor(request);
  if (actor instanceof Response) return actor;
  const path = filePath.safeParse(await params);
  const version = revisionText.safeParse(new URL(request.url).searchParams.get("version"));
  if (!path.success || !version.success) return failure("Berkas pesanan tidak tersedia.", 404);
  try {
    const data = await readServiceFile(actor, path.data.id, path.data.kind, version.data);
    return new Response(new Uint8Array(data), { headers: {
      ...serviceCache,
      "Content-Type": "image/webp",
      "Content-Disposition": path.data.kind === "draft" ? "inline" : 'attachment; filename="identitas-visual.webp"',
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    } });
  } catch (error) { return serviceFailure(error); }
}

async function handlePOST(request: Request, { params }: Context) {
  const actor = await serviceActor(request);
  if (actor instanceof Response) return actor;
  if (!actor.admin) return failure("Unggahan hanya tersedia bagi pemilik.", 403);
  const path = filePath.safeParse(await params);
  if (!path.success) return failure("Berkas pesanan tidak tersedia.", 404);
  return withUploadCapacity(async () => {
    let data: Buffer;
    let version: number;
    try {
      const bytes = await readLimitedBody(request, libraryMaxFile + 20_000);
      const form = await new Response(new Uint8Array(bytes).buffer, { headers: {
        "Content-Type": request.headers.get("content-type") ?? "",
      } }).formData();
      version = revisionText.parse(form.get("expectedVersion"));
      const file = form.get("file");
      if (!(file instanceof File) || !file.size || file.size > libraryMaxFile) throw Error();
      const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000 });
      const metadata = await source.metadata();
      if (!["jpeg", "png", "webp"].includes(metadata.format ?? "") || (metadata.pages ?? 1) !== 1) throw Error();
      data = await source.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
      if (data.length > libraryMaxFile) throw Error();
    } catch {
      return failure("Gunakan JPEG, PNG, atau WebP statis hingga 2 MB dan versi pesanan yang valid.", 400);
    }
    try {
      const change = { action: path.data.kind === "draft" ? "submit_draft" as const : "deliver" as const, expectedVersion: version, data };
      return Response.json(await changeServiceOrder(actor, path.data.id, change), { headers: serviceCache });
    } catch (error) { return serviceFailure(error); }
  });
}

export const GET = apiRoute("/api/services/orders/[id]/files/[kind]", "GET", handleGET);
export const POST = apiRoute("/api/services/orders/[id]/files/[kind]", "POST", handlePOST);
