import "server-only";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { pool } from "./db";
import {
  servicePilot, type serviceBrief, type ServiceChange, type ServiceEvent,
  type ServiceFileKind, type ServiceOrder, type ServiceOrderDetail,
} from "./services-policy";

type Actor = { id: string; admin: boolean };
type FileChange = { action: "submit_draft" | "deliver"; expectedVersion: number; data: Buffer };
type OrderChange = ServiceChange | FileChange;
const fields = `o.id, o.brief, o.status, o.version, o.quote_scope AS "quoteScope",
  o.quote_amount AS "quoteAmount", o.quote_accepted AS "quoteAccepted", o.draft_approved AS "draftApproved",
  o.access_revoked AS "accessRevoked", o.delivery_expires_at AS "deliveryExpiresAt", o.created_at AS "createdAt"`;

export class ServiceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const missing = () => new ServiceError(404, "Pesanan tidak ditemukan.");
const conflict = () => new ServiceError(409, "Data pesanan berubah atau tindakan belum tersedia. Muat ulang pesanan.");

async function transaction<T>(run: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function audit(client: PoolClient, actor: Actor, action: string, id: string) {
  await client.query("INSERT INTO madevi_audit(actor_id,action,target_id) VALUES($1,$2,$3)", [actor.id, `services.${action}`, id]);
}

async function event(client: PoolClient, id: string, version: number, action: ServiceEvent["action"], status: ServiceOrder["status"], note: string | null = null, amount: number | null = null) {
  await client.query(
    "INSERT INTO madevi_service_order_events(order_id,version,action,status,note,amount) VALUES($1,$2,$3,$4,$5,$6)",
    [id, version, action, status, note, amount],
  );
}

export async function listServiceOrders(actor: Actor, page: number) {
  const { rows } = await pool.query<Pick<ServiceOrder, "id" | "status" | "createdAt" | "customer">>(
    `SELECT o.id,o.status,o.created_at AS "createdAt",CASE WHEN $2 THEN u.username END AS customer
     FROM madevi_service_orders o JOIN "user" u ON u.id=o.customer_id
     WHERE o.customer_id=$1 OR $2 ORDER BY o.created_at DESC,o.id LIMIT 21 OFFSET $3`,
    [actor.id, actor.admin, (page - 1) * 20],
  );
  return { items: rows.slice(0, 20), hasNext: rows.length > 20 };
}

export async function readServiceOrder(actor: Actor, id: string) {
  const { rows: [order] } = await pool.query<ServiceOrderDetail>(
    `SELECT ${fields},CASE WHEN $3 THEN u.username END AS customer,
       coalesce((SELECT json_agg(history ORDER BY history.version DESC) FROM (
         SELECT version,action,status,note,amount,created_at AS "createdAt"
         FROM madevi_service_order_events WHERE order_id=o.id ORDER BY version DESC LIMIT 50
       ) history),'[]') AS events
     FROM madevi_service_orders o JOIN "user" u ON u.id=o.customer_id
     WHERE o.id=$1 AND (o.customer_id=$2 OR $3)`,
    [id, actor.id, actor.admin],
  );
  if (!order) throw missing();
  return order;
}

export function createServiceOrder(actor: Actor, input: z.infer<typeof serviceBrief>) {
  if (actor.admin) throw new ServiceError(403, "Gunakan akun pemesan untuk mengirim brief.");
  return transaction(async client => {
    // Serialize the quota and retries for the same customer.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`service-order:${actor.id}`]);
    const { rows: [existing] } = await client.query("SELECT customer_id,brief FROM madevi_service_orders WHERE id=$1", [input.id]);
    if (existing) {
      if (existing.customer_id !== actor.id || existing.brief !== input.brief) throw conflict();
      return { id: input.id, created: false };
    }
    const { rows: [usage] } = await client.query(
      "SELECT count(*)::int AS total FROM madevi_service_orders WHERE customer_id=$1 AND created_at>now()-interval '24 hours'",
      [actor.id],
    );
    if (usage.total >= 3) throw new ServiceError(429, "Batas tiga pesanan dalam 24 jam tercapai.");
    const inserted = await client.query("INSERT INTO madevi_service_orders(id,customer_id,brief) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [input.id, actor.id, input.brief]);
    if (!inserted.rowCount) throw conflict();
    await event(client, input.id, 1, "create", "received");
    await audit(client, actor, "create", input.id);
    return { id: input.id, created: true };
  });
}

export function changeServiceOrder(actor: Actor, id: string, change: OrderChange) {
  const customerAction = change.action === "accept_quote" || change.action === "approve_draft" || change.action === "request_changes";
  if (actor.admin === customerAction) throw new ServiceError(403, "Tindakan tidak tersedia untuk peran ini.");
  return transaction(async client => {
    const { rows: [order] } = await client.query<ServiceOrder>(
      `SELECT ${fields} FROM madevi_service_orders o WHERE o.id=$1 AND (o.customer_id=$2 OR $3) FOR UPDATE`,
      [id, actor.id, actor.admin],
    );
    if (!order) throw missing();
    if (order.version !== change.expectedVersion || order.accessRevoked) throw conflict();
    const version = order.version + 1;
    let note: string | null = null;
    let amount: number | null = null;
    switch (change.action) {
      case "analyze":
        if (order.status !== "received") throw conflict();
        order.status = "analysis";
        break;
      case "quote":
        if (order.status !== "analysis" || order.quoteAccepted) throw conflict();
        order.quoteScope = note = change.scope;
        order.quoteAmount = amount = change.amount;
        break;
      case "accept_quote":
        if (order.status !== "analysis" || order.quoteAmount === null || order.quoteAccepted) throw conflict();
        order.quoteAccepted = true;
        break;
      case "start":
        if (order.status !== "analysis" || !order.quoteAccepted) throw conflict();
        order.status = "drafting";
        break;
      case "submit_draft":
        if (order.status !== "drafting") throw conflict();
        order.status = "client_review";
        break;
      case "request_changes":
        if (order.status !== "client_review" || order.draftApproved) throw conflict();
        order.status = "drafting";
        note = change.note;
        await client.query("DELETE FROM madevi_service_order_files WHERE order_id=$1 AND kind='draft'", [id]);
        break;
      case "approve_draft":
        if (order.status !== "client_review" || order.draftApproved) throw conflict();
        order.draftApproved = true;
        break;
      case "deliver":
        if (order.status !== "client_review" || !order.draftApproved) throw conflict();
        order.status = "delivered";
        break;
      case "revoke":
        if (order.status !== "client_review" && order.status !== "delivered") throw conflict();
        order.accessRevoked = true;
        note = change.note;
        break;
    }
    if ("data" in change) {
      await client.query("INSERT INTO madevi_service_order_files(order_id,kind,data) VALUES($1,$2,$3)",
        [id, change.action === "deliver" ? "delivery" : "draft", change.data]);
    }
    await client.query(
      `UPDATE madevi_service_orders SET status=$2,version=$3,quote_scope=$4,quote_amount=$5,
       quote_accepted=$6,draft_approved=$7,access_revoked=$8,
       delivery_expires_at=CASE WHEN $9 THEN now()+make_interval(days=>$10::int) ELSE delivery_expires_at END WHERE id=$1`,
      [id, order.status, version, order.quoteScope, order.quoteAmount, order.quoteAccepted,
        order.draftApproved, order.accessRevoked, change.action === "deliver", servicePilot.downloadDays],
    );
    await event(client, id, version, change.action, order.status, note, amount);
    await audit(client, actor, change.action, id);
    return { id, status: order.status, version };
  });
}

export function readServiceFile(actor: Actor, id: string, kind: ServiceFileKind, version: number) {
  return transaction(async client => {
    // Check access, version, type and expiry in the same read and serialize with revocation.
    const { rows: [file] } = await client.query<{ data: Buffer }>(
      `SELECT f.data FROM madevi_service_orders o JOIN madevi_service_order_files f ON f.order_id=o.id
       WHERE o.id=$1 AND (o.customer_id=$2 OR $3) AND f.kind=$4 AND o.version=$5 AND NOT o.access_revoked
       AND CASE WHEN f.kind='draft' THEN o.status='client_review'
         ELSE o.status='delivered' AND o.delivery_expires_at>clock_timestamp() END FOR SHARE OF o`,
      [id, actor.id, actor.admin, kind, version],
    );
    if (!file) throw new ServiceError(404, "Berkas pesanan tidak tersedia.");
    await audit(client, actor, `file.${kind}`, id);
    return file.data;
  });
}
