import "server-only";
import { currentAccount } from "./access";
import { failure, sameOrigin } from "./api";
import { ServiceError } from "./services";
import { servicesPilotEnabled } from "./services-policy";

export const serviceCache = { "Cache-Control": "private, no-store" };

export async function serviceActor(request: Request) {
  if (!servicesPilotEnabled()) return failure("Pemesanan Madevi Services masih tertutup.", 404);
  if (request.method !== "GET" && !sameOrigin(request)) return failure("Permintaan tidak diizinkan.", 403);
  const account = await currentAccount();
  if (!account) return failure("Masuk untuk mengakses pesanan.", 401);
  return { id: account.row.id, admin: account.row.madeviRole === "admin" };
}

export function serviceFailure(error: unknown) {
  if (error instanceof ServiceError) return failure(error.message, error.status, error.status === 429 ? 86400 : undefined);
  throw error;
}
