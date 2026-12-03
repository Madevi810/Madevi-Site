import { z } from "zod";
import { isLocalDevelopment } from "./config.ts";

export const servicePilot = {
  name: "Identitas Visual dan Logo",
  format: "visual_identity.v1",
  downloadDays: 30,
} as const;

export function servicesPilotEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.MADEVI_SERVICES_PILOT === "true" && isLocalDevelopment(env) &&
    /^\/madevi_ci_[a-z0-9_]+$/.test(new URL(env.DATABASE_URL!).pathname);
}

export const serviceStatuses = {
  received: "Pesanan diterima",
  analysis: "Analisis brief",
  drafting: "Pengerjaan draf",
  client_review: "Peninjauan klien",
  delivered: "Serah terima",
} as const;
export type ServiceStatus = keyof typeof serviceStatuses;
export const fileKindSchema = z.enum(["draft", "delivery"]);
export type ServiceFileKind = z.infer<typeof fileKindSchema>;
export const serviceVersion = z.number().int().min(1).max(2_147_483_647);
const expectedVersion = z.object({ expectedVersion: serviceVersion });
export const serviceBrief = z.object({ id: z.uuid(), brief: z.string().trim().min(20).max(4000) }).strict();
export const quoteFields = z.object({
  scope: z.string().trim().min(20).max(2000),
  amount: z.number().int().min(1000).max(1_000_000_000),
}).strict();
export const serviceChange = z.discriminatedUnion("action", [
  expectedVersion.extend({ action: z.enum(["analyze", "start", "accept_quote", "approve_draft"]) }).strict(),
  expectedVersion.extend({ action: z.literal("quote"), ...quoteFields.shape }).strict(),
  expectedVersion.extend({ action: z.enum(["request_changes", "revoke"]), note: z.string().trim().min(10).max(1000) }).strict(),
]);
export type ServiceChange = z.infer<typeof serviceChange>;
export type ServiceOrder = {
  id: string; brief: string; status: ServiceStatus; version: number;
  quoteScope: string | null; quoteAmount: number | null; quoteAccepted: boolean;
  draftApproved: boolean; accessRevoked: boolean; deliveryExpiresAt: string | null;
  createdAt: string; customer?: string;
};
export type ServiceEvent = {
  version: number; action: ServiceChange["action"] | "create" | "submit_draft" | "deliver";
  status: ServiceStatus; note: string | null; amount: number | null; createdAt: string;
};
export type ServiceOrderDetail = ServiceOrder & { events: ServiceEvent[] };
