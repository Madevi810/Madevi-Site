import { createHmac } from "node:crypto";
import { APIError } from "better-auth/api";
import { pool } from "./db.ts";

export const totpVerificationPath = "/two-factor/verify-totp";
export const totpPeriodSeconds = 30;

export async function consumeVerifiedTotp(userId: string, code: unknown, secret: string) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
    throw APIError.from("UNAUTHORIZED", {code:"INVALID_CODE", message:"Kode autentikator tidak valid."});
  }
  const proof = createHmac("sha256", secret)
    .update(JSON.stringify(["madevi:totp", userId, code]))
    .digest();
  // Better Auth accepts the previous, current and next step. Cover their full validity.
  const validitySeconds = 3 * totpPeriodSeconds;
  const result = await pool.query(`WITH factor AS (
    SELECT id FROM "twoFactor" WHERE "userId"=$1
  ), expired AS (
    DELETE FROM madevi_totp_consumptions AS consumed USING factor
    WHERE consumed.factor_id=factor.id AND consumed.proof<>$2
      AND consumed.expires_at<=statement_timestamp()
  )
  INSERT INTO madevi_totp_consumptions(factor_id,proof,expires_at)
    SELECT id,$2,statement_timestamp()+make_interval(secs=>$3) FROM factor
  ON CONFLICT (factor_id,proof) DO UPDATE SET expires_at=EXCLUDED.expires_at
    WHERE madevi_totp_consumptions.expires_at<=statement_timestamp()
  RETURNING factor_id`, [userId,proof,validitySeconds]);
  if (result.rowCount !== 1) {
    throw APIError.from("UNAUTHORIZED", {code:"INVALID_CODE", message:"Gunakan kode autentikator baru."});
  }
}
