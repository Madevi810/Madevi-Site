import { z } from "zod";
import { apiRoute } from "@/lib/api-response";
import { bodyJson, failure } from "@/lib/api";
import { createServiceOrder, listServiceOrders } from "@/lib/services";
import { serviceActor, serviceCache, serviceFailure } from "@/lib/services-access";
import { serviceBrief } from "@/lib/services-policy";

async function handleGET(request: Request) {
  const actor = await serviceActor(request);
  if (actor instanceof Response) return actor;
  const page = z.coerce.number().int().min(1).max(500).safeParse(new URL(request.url).searchParams.get("page") ?? "1");
  if (!page.success) return failure("Nomor halaman tidak valid.", 400);
  return Response.json(await listServiceOrders(actor, page.data), { headers: serviceCache });
}

async function handlePOST(request: Request) {
  const actor = await serviceActor(request);
  if (actor instanceof Response) return actor;
  const input = serviceBrief.safeParse(await bodyJson(request).catch(() => null));
  if (!input.success) return failure("Periksa brief dan ID pesanan.", 400);
  try {
    const result = await createServiceOrder(actor, input.data);
    return Response.json({ id: result.id }, { status: result.created ? 201 : 200, headers: serviceCache });
  } catch (error) { return serviceFailure(error); }
}

export const GET = apiRoute("/api/services/orders", "GET", handleGET);
export const POST = apiRoute("/api/services/orders", "POST", handlePOST);
