import { z } from "zod";
import { apiRoute } from "@/lib/api-response";
import { bodyJson, failure } from "@/lib/api";
import { readServiceOrder, changeServiceOrder } from "@/lib/services";
import { serviceActor, serviceCache, serviceFailure } from "@/lib/services-access";
import { serviceChange } from "@/lib/services-policy";

type Context = { params: Promise<{ id: string }> };

async function handleGET(request: Request, { params }: Context) {
  const actor = await serviceActor(request);
  if (actor instanceof Response) return actor;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return failure("Pesanan tidak ditemukan.", 404);
  try {
    return Response.json(await readServiceOrder(actor, id.data), { headers: serviceCache });
  } catch (error) { return serviceFailure(error); }
}

async function handlePATCH(request: Request, { params }: Context) {
  const actor = await serviceActor(request);
  if (actor instanceof Response) return actor;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return failure("Pesanan tidak ditemukan.", 404);
  const input = serviceChange.safeParse(await bodyJson(request).catch(() => null));
  if (!input.success) return failure("Periksa tindakan dan versi pesanan.", 400);
  try {
    return Response.json(await changeServiceOrder(actor, id.data, input.data), { headers: serviceCache });
  } catch (error) { return serviceFailure(error); }
}

export const GET = apiRoute("/api/services/orders/[id]", "GET", handleGET);
export const PATCH = apiRoute("/api/services/orders/[id]", "PATCH", handlePATCH);
