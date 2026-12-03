import { z } from "zod";
import { isLocalDevelopment } from "./config.ts";

export function linePilotEnabled(env:NodeJS.ProcessEnv=process.env) {
  if(env.MADEVI_LINE_PILOT!=="true"||!isLocalDevelopment(env))return false;
  return /^\/madevi_ci_[a-z0-9_]+$/.test(new URL(env.DATABASE_URL!).pathname);
}
export const lineHandle=z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{2,29}$/);
export const lineProfile=z.object({
  name:z.string().trim().min(1).max(80),
  bio:z.string().trim().max(500),
  visibility:z.enum(["private","friends","pilot"]),
}).strict();
const target=z.object({handle:lineHandle});
export const lineAction=z.discriminatedUnion("action",[
  target.extend({action:z.enum(["request","accept","remove","block","unblock"])}).strict(),
  target.extend({action:z.literal("report"),message:z.string().trim().min(10).max(1000),requestId:z.uuid()}).strict(),
]);
export type LineProfile=z.infer<typeof lineProfile>;
export type LineAction=z.infer<typeof lineAction>;
export type LineConnection={handle:string;state:"friend"|"outgoing"|"incoming"};
export type LineOverview={profile:LineProfile&{handle:string};connections:LineConnection[];blocked:string[]};
