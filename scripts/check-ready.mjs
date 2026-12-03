import { writeSync } from "node:fs";
import { authOrigin, backupSettings, configurationIssues, databaseUrl, googleSettings, smtpSettings } from "../src/lib/env.ts";
import { createSmtpTransport } from "../src/lib/mail.ts";
import { createDatabasePool } from "../src/lib/postgres.ts";
import { checkDatabaseReadiness } from "../src/lib/readiness.ts";

const issues = configurationIssues();
if (issues.length) {
  writeSync(2, ["Konfigurasi belum siap:", ...issues.map(issue => `- ${issue}`), ""].join("\n"));
  process.exitCode = 1;
} else {
  const uri = new URL(databaseUrl());
  console.log("Target PostgreSQL:", JSON.stringify({ host: uri.hostname, port: uri.port, database: uri.pathname.slice(1) }));
  console.log("Origin:", authOrigin());
  const pool = createDatabasePool(uri.href, 1);
  try {
    const readiness = await checkDatabaseReadiness(pool);
    if (readiness !== "ready") {
      process.exitCode = 1;
      console.error(readiness === "schema_pending"
        ? "Skema belum siap. Jalankan npm run db:migrate dengan role migrasi."
        : "Database belum siap. Periksa koneksi, TLS dan izin role runtime.");
    } else {
      console.log("Database: dapat diakses dan skema Madevi tersedia.");
      if(["production","staging"].includes(process.env.MADEVI_ENV)) {
        const {rows}=await pool.query(`SELECT
          NOT has_schema_privilege(current_user,'public','CREATE')
          AND has_table_privilege(current_user,'public.madevi_audit','INSERT')
          AND NOT has_table_privilege(current_user,'public.madevi_audit','UPDATE')
          AND NOT has_table_privilege(current_user,'public.madevi_audit','DELETE')
          AND NOT has_table_privilege(current_user,'public.madevi_audit','TRUNCATE')
          AND NOT has_column_privilege(current_user,'public."user"','madeviRole','UPDATE')
          AND NOT has_column_privilege(current_user,'public.madevi_operations','status','UPDATE')
          AND has_table_privilege(current_user,'public.madevi_totp_consumptions','INSERT')
          AND has_table_privilege(current_user,'public.madevi_totp_consumptions','DELETE')
          AND has_column_privilege(current_user,'public.madevi_totp_consumptions','expires_at','UPDATE')
          AND has_table_privilege(current_user,'public.madevi_school_progress','INSERT')
          AND has_column_privilege(current_user,'public.madevi_school_progress','best_score','UPDATE')
          AND has_column_privilege(current_user,'public.madevi_school_progress','attempts','UPDATE')
          AND NOT has_table_privilege(current_user,'public.madevi_line_members','INSERT')
          AND has_column_privilege(current_user,'public.madevi_service_orders','version','UPDATE')
          AND has_table_privilege(current_user,'public.madevi_service_order_events','INSERT')
          AND NOT has_table_privilege(current_user,'public.madevi_service_order_events','UPDATE')
          AS restricted`);
        if(!rows[0]?.restricted) {
          process.exitCode=1;
          console.error("Hak role web untuk skema, audit, operasi, MFA atau ruang tidak sesuai. Terapkan contoh role setelah migrasi.");
        } else console.log("Role web: hak skema, audit, operasi, MFA dan ruang terverifikasi.");
      }
    }
  } catch {
    process.exitCode=1;
    console.error("Pemeriksaan role database belum dapat diselesaikan.");
  } finally {
    await pool.end();
  }

  const smtp = smtpSettings();
  if (!smtp) console.log("SMTP: belum diisi. Pendaftaran email dan operasi OTP email belum aktif.");
  else {
    const transport = createSmtpTransport(smtp);
    try {
      await transport.verify();
      console.log("SMTP: koneksi dan autentikasi berhasil. Uji pengiriman masih diperlukan.");
    } catch {
      process.exitCode = 1;
      console.error("SMTP: koneksi atau autentikasi belum berhasil. Periksa host, port, TLS dan akses pengirim.");
    } finally {
      transport.close();
    }
  }

  console.log(backupSettings()
    ? "Backup: konfigurasi dasar tersedia. Verifikasi izin host dan restore sebelum mengandalkannya."
    : "Backup: konfigurasi belum diisi pada proses ini; periksa host operasi.");
  console.log(googleSettings()
    ? "Google: konfigurasi tersedia. Uji callback dan login pengguna diperlukan."
    : "Google: belum diisi (opsional).");
  console.log(process.env.TRUST_PROXY_HEADERS === "true"
    ? "Proxy: konfigurasi tersedia. Verifikasi origin tertutup dan header ditimpa pada host."
    : "Proxy: header IP klien tidak dipercaya.");
}
