// Local-only integration test. PGlite is an optional test dependency, not the production database.
import { PGlite } from "@electric-sql/pglite";
import { createServer } from "pglite-server";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import sharp from "sharp";
import net from "node:net";
import pg from "pg";
import { setTimeout as delay } from "node:timers/promises";
import { alertSettings } from "./alarm-settings.mjs";
import { maintain } from "./maintenance.mjs";
import { smtpAlarm } from "./operational-alarm.mjs";
import { databaseUrl } from "../src/lib/env.ts";
import { operationsFixture, verifyOperations } from "./qa-operations.mjs";
import { verifyAdminFoundation } from "./qa-admin-foundation.mjs";
import { smokeBuiltApplication, verifyRateIsolation, verifySessionAndProviderPolicy, verifyUnavailableDatabase } from "./qa-activation.mjs";
import { verifyEditorialPilots,verifyEditorialDrafts,verifyLinePilot,verifyRoomPilotPages } from "./qa-room-pilots.mjs";
import { verifyServices,verifyServicesUI } from "./qa-services.mjs";
import { verifyShopUI } from "./qa-shop.mjs";
import { verifyEditorialAudit, verifyEditorialLimitsUI } from "./qa-editorial-audit.mjs";
import { sessionCookies } from "./qa-browser.mjs";
const external = process.env.MADEVI_TEST_DATABASE_URL && databaseUrl({DATABASE_URL:process.env.MADEVI_TEST_DATABASE_URL, MADEVI_ENV:"dev"});
if(external){const u=new URL(external);if(!["127.0.0.1","localhost","::1"].includes(u.hostname)||!/^\/madevi_ci_[a-z0-9_]+$/.test(u.pathname))throw Error("Pengujian PostgreSQL hanya untuk database lokal terisolasi dengan nama madevi_ci_*");}
const instance=external?null:new PGlite();if(instance)await instance.waitReady;
const server=instance?createServer(instance):null;if(server)await new Promise(resolve=>server.listen(25433,"127.0.0.1",resolve));
const realPool=external?new pg.Pool({connectionString:external}):null;
const db={exec:async sql=>external?realPool.query(sql):instance.exec(sql),close:async()=>external?realPool.end():instance.close()};
const mail=[];
const smtp=net.createServer(socket=>{socket.write("220 localhost ESMTP\r\n");let buffer="",dataMode=false;socket.on("data",chunk=>{buffer+=chunk.toString();for(;;){if(dataMode){const end=buffer.indexOf("\r\n.\r\n");if(end<0)break;mail.push(buffer.slice(0,end));buffer=buffer.slice(end+5);dataMode=false;socket.write("250 queued\r\n");continue}const n=buffer.indexOf("\r\n");if(n<0)break;const line=buffer.slice(0,n);buffer=buffer.slice(n+2);if(/^EHLO|^HELO/i.test(line))socket.write("250-localhost\r\n250 AUTH PLAIN LOGIN\r\n");else if(/^AUTH/i.test(line))socket.write("235 authenticated\r\n");else if(/^DATA/i.test(line)){dataMode=true;socket.write("354 end with dot\r\n")}else if(/^QUIT/i.test(line)){socket.end("221 bye\r\n")}else socket.write("250 ok\r\n")}})});
await new Promise(resolve=>smtp.listen(25434,"127.0.0.1",resolve));
const env={...process.env,DATABASE_URL:external||"postgresql://postgres:postgres@127.0.0.1:25433/postgres",BETTER_AUTH_SECRET:"local-integration-test-secret-only-at-least-32",BETTER_AUTH_URL:"http://127.0.0.1:3000",MADEVI_ENV:"dev",MADEVI_DEMO_MODE:"true",DEMO_PASSWORD:"test-only-secret-123",NODE_ENV:"development",SMTP_HOST:"127.0.0.1",SMTP_PORT:"25434",SMTP_USER:"test",SMTP_PASS:"test",MAIL_FROM:"test@example.invalid",
  GOOGLE_CLIENT_ID:"", GOOGLE_CLIENT_SECRET:"", TRUST_PROXY_HEADERS:"false", MADEVI_PROXY_SECRET:"", MEDIA_BACKEND:"postgres",
  MADEVI_QA_HIDE_DEV_INDICATOR:"1",MADEVI_LINE_PILOT:external?"true":"false",MADEVI_SERVICES_PILOT:external?"true":"false"};
function run(args,variables=env){return new Promise((resolve,reject)=>{const p=spawn("node",args,{env:variables,stdio:"inherit"});p.on("close",c=>c===0?resolve():reject(new Error(`exit ${c}`)));p.on("error",reject);});}
let app,opsFixture;
try {
  if(external) {
    const config=alertSettings({...env,MADEVI_ALERT_TO:"ops@example.invalid",MADEVI_OPS_STATE_DIR:"/tmp"});
    await smtpAlarm(config,"readiness","opened");
    await smtpAlarm(config,"readiness","recovered");
    assert.match(mail.at(-2),/Gangguan/);
    assert.match(mail.at(-1),/Pemulihan/);
    mail.length=0;
    console.log("Lulus: alarm gangguan dan pulih terkirim ke SMTP sintetis loopback.");
  }
  if(external&&process.env.MADEVI_TEST_DOCKER_CONTAINER) {
    opsFixture=await operationsFixture(external,process.env.MADEVI_TEST_DOCKER_CONTAINER);
    env.MADEVI_BACKUP_DOWNLOAD_DIR=opsFixture.dir;
  } else env.MADEVI_BACKUP_DOWNLOAD_DIR="";

  await run(["scripts/migrate.mjs"]);await run(["scripts/migrate.mjs"]);
  await run(["scripts/migrate.mjs","--down"],{...env,ALLOW_SCHEMA_ROLLBACK:"true"});await run(["scripts/migrate.mjs"]);
  let webEnv=env;
  if(opsFixture) {
    await realPool.query("CREATE ROLE madevi_qa_app LOGIN NOSUPERUSER PASSWORD 'local-qa-web-only'");
    execFileSync("docker",["exec","-i",opsFixture.container,"psql","-X","-U","madevi_test","-d",opsFixture.source,
      "-v","migrator=madevi_test","-v","runtime=madevi_qa_app"],{
      input:await readFile(new URL("../database/roles.example.sql",import.meta.url)),
      stdio:["pipe","ignore","inherit"]
    });
    const webDb=new URL(env.DATABASE_URL);
    webDb.username="madevi_qa_app";webDb.password="local-qa-web-only";
    webEnv={...env,DATABASE_URL:webDb.href};
  }
  await run(["scripts/seed-demo.mjs","--user-only"]);
  await run(["scripts/create-owner.mjs"],{...env,OWNER_USERNAME:"Madevi-Admin",OWNER_EMAIL:"madevi-admin@example.invalid",OWNER_PASSWORD:env.DEMO_PASSWORD});
  if(external) {
    const client=await realPool.connect();
    try {
      const version="006_operational_reliability";
      const migration=direction=>readFile(new URL(`./migrations/${version}.${direction}.sql`,import.meta.url),"utf8");
      const thread=randomUUID();
      await client.query("BEGIN");
      const security=await readFile(new URL("./migrations/007_account_security.down.sql",import.meta.url),"utf8");
      await client.query(security);
      await client.query(await migration("down"));
      await client.query(`INSERT INTO madevi_support_threads(id,user_id,title)
        SELECT $1,id,'Percakapan sebelum migrasi' FROM "user" WHERE username='madevi-user'`,[thread]);
      await client.query(`INSERT INTO madevi_support_posts(id,thread_id,sender,body,created_at)
        VALUES ('00000000-0000-4000-8000-000000000001',$1,'auto','Balasan lama',now()),
          ('ffffffff-ffff-4fff-8fff-ffffffffffff',$1,'user','Pertanyaan lama',now())`,[thread]);
      await client.query(await migration("up"));
      await client.query("INSERT INTO madevi_support_posts(id,thread_id,sender,body) VALUES($1,$2,'admin','Balasan baru')",[randomUUID(),thread]);
      const history=await client.query("SELECT sender FROM madevi_support_posts WHERE thread_id=$1 ORDER BY event_order",[thread]);
      assert.deepEqual(history.rows,[{sender:"user"},{sender:"auto"},{sender:"admin"}]);
      console.log("Lulus: migrasi mengurutkan pertanyaan lama sebelum balasan otomatis bertimestamp sama dan melanjutkan urutan.");

      const safetyMigration=direction=>readFile(new URL(`./migrations/012_tutorial_safety_review.${direction}.sql`,import.meta.url),"utf8");
      const oldContent=randomUUID();
      await client.query(await safetyMigration("down"));
      await client.query(`INSERT INTO madevi_content(id,space,content_type,slug,workflow_status,author_id,latest_revision,published_revision)
        SELECT $1,'tutorial','article','uji-sebelum-k3','published',id,1,1 FROM "user" WHERE username='madevi-admin'`,[oldContent]);
      await client.query(`INSERT INTO madevi_content_revisions(content_id,revision,title,body,metadata,created_by)
        SELECT id,1,'Tutorial lama sintetis','{"blocks":["Kartu latihan."]}','{"category":"kesehatan-p3k"}',author_id
        FROM madevi_content WHERE id=$1`,[oldContent]);
      await client.query(`INSERT INTO madevi_moderation_events(content_id,actor_id,from_status,to_status)
        SELECT id,author_id,'in_review','approved' FROM madevi_content WHERE id=$1`,[oldContent]);
      await client.query(await safetyMigration("up"));
      const previous=await client.query(`SELECT c.published_revision,r.body,e.k3_approved_revision FROM madevi_content c
        JOIN madevi_content_revisions r ON r.content_id=c.id AND r.revision=c.published_revision
        JOIN madevi_moderation_events e ON e.content_id=c.id WHERE c.id=$1`,[oldContent]);
      assert.deepEqual(previous.rows,[{published_revision:1,body:{blocks:["Kartu latihan."]},k3_approved_revision:null}]);
      console.log("Lulus: migrasi K3 mempertahankan konten terbit lama dan riwayat tanpa memberi persetujuan baru.");
    } finally {await client.query("ROLLBACK").catch(()=>{});client.release();}
  }

  await run(["scripts/check-ready.mjs"]);
  const rollbackWithAccount=spawn("node",["scripts/migrate.mjs","--down"],{env:{...env,ALLOW_SCHEMA_ROLLBACK:"true"},stdio:"ignore"});assert.notEqual(await new Promise(resolve=>rollbackWithAccount.on("close",resolve)),0,"rollback with accounts and no content must fail");
  if(process.env.MADEVI_TEST_BUILD==="1"){
    await run(["node_modules/next/dist/bin/next","build"],{...env,NODE_ENV:"production",MADEVI_ENV:"staging",BETTER_AUTH_URL:"https://localhost",MADEVI_DEMO_MODE:"false",NEXT_TELEMETRY_DISABLED:"1"});
    await smokeBuiltApplication(webEnv, db, Boolean(external));
  }
  await verifyUnavailableDatabase(env);
  if(external) {
    // App is stopped at this point and its PostgreSQL endpoint is deliberately unreachable.
    const directory=await mkdtemp(join(tmpdir(),"madevi-alarm-fixture-"));
    try {
      const independent={...env,MADEVI_ALERT_TO:"ops@example.invalid",MADEVI_OPS_STATE_DIR:directory,MADEVI_ALERT_FAILURES:"2",
        DATABASE_URL:"postgresql://fixture:local-only@127.0.0.1:1/madevi_ci_unavailable"};
      await run(["scripts/operational-alarm.mjs"],independent);
      assert.equal(mail.length,0);
      await run(["scripts/operational-alarm.mjs"],independent);
      await run(["scripts/operational-alarm.mjs"],independent);
      assert.equal(mail.length,1);
      assert.match(mail[0],/Readiness aplikasi dari host/);
      const state=JSON.parse(await readFile(join(directory,"alarm-state.json"),"utf8"));
      assert.equal(state.readiness.notified,true);
      assert.equal(state.dispatch,undefined);
      console.log("Lulus: alarm host menyimpan status dan tidak mengulang saat PostgreSQL tidak dapat dihubungi.");
      mail.length=0;
    } finally {await rm(directory,{recursive:true,force:true});}
  }

  app=spawn("node",["node_modules/next/dist/bin/next","dev","--hostname","127.0.0.1","--port","3000"],{env:webEnv,stdio:["ignore","pipe","pipe"]});
  app.stdout.resume(); app.stderr.resume();
  let ready=false; for(let n=0;n<45;n++){try{const r=await fetch("http://127.0.0.1:3000/");if(r.ok){ready=true;break}}catch{}await new Promise(resolve=>setTimeout(resolve,1000))} if(!ready)throw new Error("Aplikasi uji gagal dimulai");
  assert.equal((await fetch("http://127.0.0.1:3000/api/admin/users")).status,403,"admin endpoint must reject unauthenticated users");
  const origin="http://127.0.0.1:3000";
  assert.equal((await fetch(`${origin}/api/health/live`)).status,200);assert.equal((await fetch(`${origin}/api/health/ready`)).status,200);
  const csp=await fetch(origin);assert.match(csp.headers.get("content-security-policy")||"",/nonce-/);assert.equal(csp.headers.get("strict-transport-security"),null);
  const room=await fetch(`${origin}/ruang/explore`); assert.equal(room.status,200);assert.match(await room.text(),/Belum ada konten terbit/);
  const adminPage=await fetch(`${origin}/admin`);assert.match(await adminPage.text(),/Masuk Admin/);
  async function login(username){const r=await fetch(`${origin}/api/auth/sign-in/username`,{method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify({username,password:env.DEMO_PASSWORD})});assert.equal(r.status,200,`login ${username}`);return r.headers.getSetCookie().map(x=>x.split(";")[0]).join("; ")}
  const passwordOnly=await login("Madevi-Admin"), userCookie=await login("Madevi-User");
  const callAuth=(path,data,cookie="")=>fetch(`${origin}/api/auth/${path}`,{method:"POST",
    headers:{origin,cookie,"content-type":"application/json"},body:JSON.stringify(data)});
  assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:passwordOnly}})).status,403,"admin without MFA denied");
  const enable=await callAuth("two-factor/enable",{password:env.DEMO_PASSWORD,method:"totp"},passwordOnly);
  assert.equal(enable.status,200,"enroll using password");
  const enrollment=await enable.json();
  const secret=new URL(enrollment.totpURI).searchParams.get("secret");
  assert.ok(secret&&enrollment.backupCodes.length);
  let lastTotpStep = -1;
  let lastTotpCode;
  async function nextTestTotp() {
    const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let bits="";
    for(const c of secret.replace(/=+$/,""))bits+=alphabet.indexOf(c).toString(2).padStart(5,"0");
    const key=Buffer.from((bits.match(/.{8}/g)||[]).map(x=>parseInt(x,2)));
    const period = 30_000;
    for (;;) {
      const now = Date.now();
      const step = Math.floor(now / period);
      const counter = Buffer.alloc(8);
      counter.writeBigUInt64BE(BigInt(step));
      const hash = createHmac("sha1",key).update(counter).digest();
      const offset = hash[hash.length-1]&15;
      const code = String((hash.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,"0");
      if (step > lastTotpStep && code !== lastTotpCode) {
        lastTotpStep = step;
        lastTotpCode = code;
        return code;
      }
      await delay(period - now % period + 100);
    }
  }
  const cookieParts=response=>response.headers.getSetCookie().filter(x=>!x.includes("Max-Age=0")).map(x=>x.split(";")[0]).join("; ");
  const proof=await callAuth("two-factor/verify-totp",{code:await nextTestTotp(),trustDevice:false},passwordOnly);
  assert.equal(proof.status,200,`verify enrollment: ${await proof.clone().text().then(text=>JSON.parse(text).code??"result")}`);
  const adminCookie=cookieParts(proof);
  assert.ok(adminCookie);
  assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:adminCookie}})).status,200,"MFA completed");
  assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:passwordOnly}})).status,403,"password-only session remains unauthorized");
  assert.equal((await callAuth("two-factor/get-totp-uri",{password:env.DEMO_PASSWORD},adminCookie)).status,403,"enrolled seed cannot be exported through a raw library endpoint");
  assert.equal((await callAuth("admin/recover-owner",{},userCookie)).status,403);
  const beforeOwnerReset=mail.length;
  assert.equal((await callAuth("email-otp/request-password-reset",{email:"madevi-admin@example.invalid"})).status,200);
  assert.equal(mail.length,beforeOwnerReset,"admin does not receive email-only reset codes");

  if(external) {
    const checkConsumption = `
      import assert from "node:assert/strict";
      import { pool } from "./src/lib/db.ts";
      import { consumeVerifiedTotp } from "./src/lib/totp-consumption.ts";
      try {
        const {rows:[owner]} = await pool.query(\`SELECT id FROM "user" WHERE username='madevi-admin'\`);
        const {rows:[before]} = await pool.query("SELECT count(*)::int AS count FROM madevi_totp_consumptions");
        assert.equal(before.count, 1, "enrollment consumes one proof");
        const consume = () => consumeVerifiedTotp(owner.id, "654321", "synthetic-guard-fixture");
        const simultaneous = await Promise.allSettled([consume(), consume()]);
        assert.equal(simultaneous.filter(result => result.status === "fulfilled").length, 1);
        const rejected = simultaneous.find(result => result.status === "rejected");
        assert.equal(rejected?.reason?.statusCode, 401);
        await assert.rejects(consume, error => error.statusCode === 401);
        await consumeVerifiedTotp(owner.id, "543210", "synthetic-guard-fixture");
        console.log("Lulus: hanya satu konsumsi TOTP bersamaan, duplikat ditolak, bukti baru diterima PostgreSQL.");
      } finally { await pool.end(); }
    `;
    await run(["--input-type=module","-e",checkConsumption],webEnv);
    const readSessions=cookie=>fetch(`${origin}/api/account/sessions`,{headers:{cookie}});
    const adminSession=(await (await readSessions(adminCookie)).json()).items.find(item=>item.current);
    assert.ok(adminSession?.id);
    assert.doesNotMatch(JSON.stringify(adminSession),/token|cookie|userAgent|ipAddress/i);
    const rawSession=await (await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:adminCookie}})).json();
    assert.doesNotMatch(JSON.stringify(rawSession),/"token":|ipAddress|userAgent/);
    const spare=await login("Madevi-User");
    const old=(await (await readSessions(spare)).json()).items.find(item=>item.current);
    const revoke=(cookie,id)=>fetch(`${origin}/api/account/sessions`,{method:"POST",headers:{cookie,origin,"content-type":"application/json"},body:JSON.stringify({id})});
    assert.equal((await revoke(userCookie,adminSession.id)).status,404);
    assert.equal((await revoke(userCookie,old.id)).status,200);
    assert.equal((await readSessions(spare)).status,401);
    const expired=await login("Madevi-User");
    const expiredId=(await (await readSessions(expired)).json()).items.find(item=>item.current).id;
    await realPool.query(`UPDATE "session" SET "createdAt"=now()-interval '8 days',"madeviActiveAt"=now() WHERE id=$1`,[expiredId]);
    assert.equal(await (await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:expired}})).json(),null);
    await realPool.query(`UPDATE "session" SET "createdAt"=now()-interval '9 hours',"madeviActiveAt"=now() WHERE id=$1`,[adminSession.id]);
    assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:adminCookie}})).status,403,"absolute admin expiry survives activity");
    await realPool.query(`UPDATE "session" SET "createdAt"=now()-interval '6 minutes',"madeviActiveAt"=now()-interval '20 minutes' WHERE id=$1`,[adminSession.id]);
    const passive=await (await readSessions(adminCookie)).json();
    const passiveTime=passive.items.find(item=>item.current).activeAt;
    await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:adminCookie}});
    const afterPolling=await (await readSessions(adminCookie)).json();
    assert.equal(afterPolling.items.find(item=>item.current).activeAt,passiveTime,"polling does not extend admin idle time");
    assert.equal((await callAuth("two-factor/generate-backup-codes",{password:env.DEMO_PASSWORD},adminCookie)).status,403,
      "older admin MFA cannot rotate recovery codes");
    await realPool.query(`UPDATE "session" SET "createdAt"=now(),"madeviActiveAt"=now()-interval '31 minutes' WHERE id=$1`,[adminSession.id]);
    try {
      assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:adminCookie}})).status,403,"idle admin denied");
      assert.equal((await fetch(`${origin}/api/account/activity`,{method:"POST",headers:{origin,cookie:adminCookie}})).status,401,"idle session cannot resume itself");
    } finally {await realPool.query(`UPDATE "session" SET "madeviActiveAt"=now() WHERE id=$1`,[adminSession.id]);}
    console.log("Lulus: MFA wajib, sesi dibatasi waktu dan pencabutan dibatasi pemilik sesi.");
  }
  assert.equal((await fetch(`${origin}/api/auth/update-user`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({name:"Tanpa Sesi"})})).status,401,"name changes require authentication");
  const profileBefore=await (await fetch(`${origin}/api/account/profile`,{headers:{cookie:userCookie}})).json();
  for(const bad of [{birthDate:"not-a-date"},{city:""},{phone:"x".repeat(31)},{image:"https://example.invalid/photo"},{name:" "},{name:"x".repeat(101)},{madeviRole:"admin"},{isDemo:false},{suspended:false}]){
    const result=await fetch(`${origin}/api/auth/update-user`,{method:"POST",headers:{origin,cookie:userCookie,"content-type":"application/json"},body:JSON.stringify(bad)});
    assert.equal(result.status,400,"generic auth endpoint must not bypass Madevi profile validation");
  }
  const profileAfter=await (await fetch(`${origin}/api/account/profile`,{headers:{cookie:userCookie}})).json();
  assert.deepEqual(profileAfter.profile,profileBefore.profile,"rejected auth updates preserve profile");
  const rename=await fetch(`${origin}/api/auth/update-user`,{method:"POST",headers:{origin,cookie:adminCookie,"content-type":"application/json"},body:JSON.stringify({name:"Admin Lokal Uji"})});assert.equal(rename.status,200,"valid admin name update remains supported");
  const nameAudit=await (external?realPool.query("SELECT count(*)::int AS n FROM madevi_audit WHERE action='account.name.update'"):instance.query("SELECT count(*)::int AS n FROM madevi_audit WHERE action='account.name.update'"));assert.equal(nameAudit.rows[0].n,1,"name update has audit trail");
  const absentProvider=await fetch(`${origin}/api/auth/sign-in/social`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({provider:"google",callbackURL:"/"})});assert.ok(absentProvider.status>=400&&absentProvider.status<500,"missing OAuth provider is rejected safely");
  const callback=await fetch(`${origin}/api/auth/callback/google`,{redirect:"manual"});assert.ok(callback.status>=300&&callback.status<500,"invalid OAuth callback is controlled");assert.ok(!callback.headers.getSetCookie().some(c=>c.includes("session_token=")),"invalid OAuth callback cannot establish session");
  const usersPage1=await (await fetch(`${origin}/api/admin/users?limit=1&page=1`,{headers:{cookie:adminCookie}})).json();
  const usersPage2=await (await fetch(`${origin}/api/admin/users?limit=1&page=2`,{headers:{cookie:adminCookie}})).json();
  assert.equal(usersPage1.users.length,1);assert.equal(usersPage1.pagination.hasNext,true);assert.equal(usersPage2.users.length,1);assert.notEqual(usersPage1.users[0].id,usersPage2.users[0].id,"user pagination must not repeat results");
  const userSearch=await (await fetch(`${origin}/api/admin/users?q=MaDeVi-UsEr`,{headers:{cookie:adminCookie}})).json();assert.equal(userSearch.users.length,1);assert.equal(userSearch.users[0].username,"madevi-user");
  const userLiteral=await (await fetch(`${origin}/api/admin/users?q=%25`,{headers:{cookie:adminCookie}})).json();assert.equal(userLiteral.users.length,0,"search percent must be treated literally");
  assert.equal((await fetch(`${origin}/api/admin/users?page=0`,{headers:{cookie:adminCookie}})).status,400);
  assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:userCookie}})).status,403);

  const unsafeUserChange=await fetch(`${origin}/api/admin/users`,{method:"POST",headers:{cookie:adminCookie,origin,"content-type":"application/json"},body:JSON.stringify({id:"x".repeat(33000),action:"block"})});assert.equal(unsafeUserChange.status,400,"oversized admin body must be rejected");
  const extraUserField=await fetch(`${origin}/api/admin/users`,{method:"POST",headers:{cookie:adminCookie,origin,"content-type":"application/json"},body:JSON.stringify({id:"test",action:"block",extra:true})});assert.equal(extraUserField.status,400,"unexpected admin body field must be rejected");
  const publicEmpty=await (await fetch(`${origin}/api/content`)).json();assert.equal(publicEmpty.total,0);
  const draft={space:"explore",type:"article",slug:"uji-sistem",title:"Contoh uji",body:{blocks:[]},metadata:{}};
  const write=(path,method,body,cookie=adminCookie)=>fetch(`${origin}${path}`,{method,headers:{cookie,origin,"content-type":"application/json"},body:JSON.stringify(body)});
  assert.equal((await write("/api/admin/content","POST",draft,userCookie)).status,403,"regular user cannot create content");
  const created=await write("/api/admin/content","POST",draft);assert.equal(created.status,201);const item=await created.json();
  const secondContent=await write("/api/admin/content","POST",{...draft,slug:"uji-paginasi",title:"Data sintetis kedua"});assert.equal(secondContent.status,201);
  const contentPage1=await (await fetch(`${origin}/api/admin/content?limit=1&page=1`,{headers:{cookie:adminCookie}})).json();
  const contentPage2=await (await fetch(`${origin}/api/admin/content?limit=1&page=2`,{headers:{cookie:adminCookie}})).json();
  assert.equal(contentPage1.items.length,1);assert.equal(contentPage2.items.length,1);assert.equal(contentPage1.total,2);assert.notEqual(contentPage1.items[0].id,contentPage2.items[0].id,"content pages must not repeat items");

  assert.equal((await write("/api/admin/content","POST",draft)).status,409,"duplicate slug");
  const parallelSlug={...draft,slug:"uji-konflik-bersamaan"};const conflicts=await Promise.all([write("/api/admin/content","POST",parallelSlug),write("/api/admin/content","POST",parallelSlug)]);assert.deepEqual(conflicts.map(r=>r.status).sort(),[201,409],"concurrent slug creation preserves one winner and reports conflict");

  assert.equal((await fetch(`${origin}/api/content/explore/uji-sistem`)).status,404,"draft hidden from public");
  assert.equal((await fetch(`${origin}/baca/explore/uji-sistem`)).status,404,"draft page hidden from public");const draftSearch=await (await fetch(`${origin}/cari?q=contoh`)).text();assert.doesNotMatch(draftSearch,/Contoh uji/,"draft omitted from search page");
  const itemPath=`/api/admin/content/${item.id}`;
  assert.equal((await write(itemPath,"POST",{action:"publish",expectedRevision:1})).status,403,"publish requires review");
  for(const action of ["submit","approve","publish"])assert.equal((await write(itemPath,"POST",{action,expectedRevision:1})).status,200,action);
  const history=await fetch(`${origin}${itemPath}?revision=1`,{headers:{cookie:adminCookie}});assert.equal(history.status,200,"admin revision history");
  const pub=await fetch(`${origin}/api/content/explore/uji-sistem`);assert.equal(pub.status,200);assert.equal((await pub.json()).title,"Contoh uji");
  const search=await (await fetch(`${origin}/api/content?q=contoh&sort=title&order=asc`)).json();assert.equal(search.total,1);
  const searchPage=await (await fetch(`${origin}/cari?q=contoh`)).text();assert.match(searchPage,/Contoh uji/);assert.match(searchPage,/\/baca\/explore\/uji-sistem/);const readPage=await fetch(`${origin}/baca/explore/uji-sistem`);assert.equal(readPage.status,200);assert.match(await readPage.text(),/Contoh uji/);
  assert.equal((await write(itemPath,"PATCH",{title:"Revisi uji",body:{blocks:[]},metadata:{},expectedRevision:1})).status,200);
  assert.equal((await write(itemPath,"PATCH",{title:"Konflik",body:{},metadata:{},expectedRevision:1})).status,409,"stale revision rejected");
  assert.equal((await (await fetch(`${origin}/api/content/explore/uji-sistem`)).json()).title,"Contoh uji","published revision remains stable");
  assert.equal((await write(itemPath,"DELETE",{expectedRevision:2})).status,200);assert.equal((await fetch(`${origin}/api/content/explore/uji-sistem`)).status,404,"archived content hidden");assert.equal((await fetch(`${origin}/baca/explore/uji-sistem`)).status,404,"archived page hidden");
  assert.equal((await write(`${itemPath}/trash`,"POST",{action:"trash",expectedRevision:2})).status,200,"archived item moved to trash");assert.equal((await fetch(`${origin}/api/content/explore/uji-sistem`)).status,404,"trashed content hidden");assert.equal((await write(`${itemPath}/trash`,"POST",{action:"restore",expectedRevision:2})).status,200,"item restored to archive");
  const readyForRollback=spawn("node",["scripts/migrate.mjs","--down"],{env:{...env,ALLOW_SCHEMA_ROLLBACK:"true"},stdio:"ignore"});assert.notEqual(await new Promise(resolve=>readyForRollback.on("close",resolve)),0,"rollback with data must fail");
  assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:userCookie}})).status,403,"user must not access admin data");
  assert.equal((await fetch(`${origin}/api/admin/reports`,{headers:{cookie:userCookie}})).status,403,"user must not access reports");
  assert.equal((await fetch(`${origin}/api/account/avatar`)).status,401,"private photo requires a session");
  const legacyAvatar = await sharp({create:{width:8,height:8,channels:3,background:"#00ff00"}}).webp().toBuffer();
  await db.exec(`INSERT INTO madevi_avatars(user_id,image)
    SELECT id, decode('${legacyAvatar.toString("hex")}','hex') FROM "user" WHERE username='madevi-user'`);
  const legacyResponse = await fetch(`${origin}/api/account/avatar`, {headers:{cookie:userCookie}});
  assert.equal(legacyResponse.status, 200);
  assert.deepEqual(Buffer.from(await legacyResponse.arrayBuffer()), legacyAvatar, "legacy avatar remains readable");
  const image=await sharp({create:{width:8,height:8,channels:3,background:"#ff0000"}}).png().toBuffer();const form=new FormData();form.append("avatar",new Blob([image],{type:"image/png"}),"test.png");
  assert.equal((await fetch(`${origin}/api/account/avatar`,{method:"POST",headers:{origin,cookie:userCookie},body:form})).status,200,"save profile photo");
  const avatar=await fetch(`${origin}/api/account/avatar`,{headers:{cookie:userCookie}});assert.equal(avatar.status,200);assert.equal(avatar.headers.get("content-type"),"image/webp");
  const storedAvatar=Buffer.from(await avatar.arrayBuffer());
  const mediaSql = "SELECT (SELECT count(*) FROM madevi_avatars)::int AS legacy, (SELECT count(*) FROM madevi_media_variants)::int AS variants";
  const mediaCounts = await (external ? realPool.query(mediaSql) : instance.query(mediaSql));
  assert.deepEqual(mediaCounts.rows[0], {legacy:0,variants:3}, "explicit replacement keeps only the active variants");
  const avatarAudit=await (external?realPool.query("SELECT count(*)::int AS n FROM madevi_audit WHERE action='account.avatar.update'"):instance.query("SELECT count(*)::int AS n FROM madevi_audit WHERE action='account.avatar.update'"));assert.equal(avatarAudit.rows[0].n,1,"avatar update is audited");
  const brokenImage=new FormData();brokenImage.set("avatar",new Blob(["not an image"],{type:"image/png"}),"broken.png");assert.equal((await fetch(`${origin}/api/account/avatar`,{method:"POST",headers:{origin,cookie:userCookie},body:brokenImage})).status,400,"invalid image rejected");
  // The PGlite wire adapter corrupts its protocol after parameterized SQL errors.
  // Run transaction fault injection on real isolated PostgreSQL instead.
  if(external){
  await db.exec('ALTER TABLE madevi_audit RENAME TO madevi_audit_qa_unavailable');
  try{const failingUpload=new FormData();failingUpload.set("avatar",new Blob([await sharp({create:{width:10,height:10,channels:3,background:"#00ff00"}}).png().toBuffer()],{type:"image/png"}),"valid.png");assert.equal((await fetch(`${origin}/api/account/avatar`,{method:"POST",headers:{origin,cookie:userCookie},body:failingUpload})).status,503,"storage failure is not reported as an invalid image");const failingProfile=await fetch(`${origin}/api/account/profile`,{method:"PATCH",headers:{origin,cookie:userCookie,"content-type":"application/json"},body:JSON.stringify({name:"Tidak boleh tersimpan",birthDate:"2000-01-01",city:"Kota Uji",phone:""})});assert.equal(failingProfile.status,503,"profile audit failure rolls back the update");}
  finally{await db.exec('ALTER TABLE madevi_audit_qa_unavailable RENAME TO madevi_audit');}
  assert.deepEqual(Buffer.from(await (await fetch(`${origin}/api/account/avatar`,{headers:{cookie:userCookie}})).arrayBuffer()),storedAvatar,"failed avatar transaction preserves stored image");
  assert.deepEqual((await (await fetch(`${origin}/api/account/profile`,{headers:{cookie:userCookie}})).json()).profile,profileBefore.profile,"failed profile transaction preserves original data");
  } else console.log("Tidak dijalankan di PGlite: fault injection transaksi; diuji pada PostgreSQL terisolasi.");
  const profileUpdate={name:"Pengguna Contoh",birthDate:"2000-01-01",city:"Kota Uji",phone:""};assert.equal((await fetch(`${origin}/api/account/profile`,{method:"PATCH",headers:{origin,cookie:userCookie,"content-type":"application/json"},body:JSON.stringify(profileUpdate)})).status,200,"profile fields updated");assert.equal((await fetch(`${origin}/api/account/profile`,{method:"PATCH",headers:{origin,cookie:userCookie,"content-type":"application/json"},body:JSON.stringify({...profileUpdate,username:"new-name"})})).status,400,"username cannot be changed through profile API");assert.equal((await fetch(`${origin}/api/account/avatar`,{method:"DELETE",headers:{origin,cookie:userCookie}})).status,200,"avatar removed");assert.equal((await fetch(`${origin}/api/account/avatar`,{headers:{cookie:userCookie}})).status,404,"removed avatar unavailable");
  assert.equal((await fetch(`${origin}/api/account/social-profile`)).status,401,"social settings require login");const socialDefault=await (await fetch(`${origin}/api/account/social-profile`,{headers:{cookie:userCookie}})).json();assert.equal(socialDefault.profile.city_visibility,"private");assert.equal(socialDefault.profile.age_visibility,"private");assert.equal((await fetch(`${origin}/api/account/social-profile`,{method:"PATCH",headers:{origin,cookie:userCookie,"content-type":"application/json"},body:JSON.stringify({bio:"Contoh profil",cityVisibility:"friends",ageVisibility:"private"})})).status,200,"social privacy settings saved");assert.equal((await fetch(`${origin}/api/account/social-profile`,{method:"PATCH",headers:{origin,cookie:userCookie,"content-type":"application/json"},body:JSON.stringify({bio:"",cityVisibility:"public",ageVisibility:"public"})})).status,400,"unsupported public visibility rejected");
  const missingCity=await fetch(`${origin}/api/register`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({username:"learner-test",name:"Pengguna Uji",birthDate:"2000-01-01",city:"",email:"learner@example.invalid",phone:"",password:env.DEMO_PASSWORD})});assert.equal(missingCity.status,400,"registration requires city");
  const signup=await fetch(`${origin}/api/register`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({username:"learner-test",name:"Pengguna Uji",birthDate:"2000-01-01",city:"Kota Uji",email:"learner@example.invalid",phone:"",password:env.DEMO_PASSWORD})});assert.equal(signup.status,200,"regular user signup");
  const beforeVerify=await fetch(`${origin}/api/auth/sign-in/username`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({username:"learner-test",password:env.DEMO_PASSWORD})});assert.notEqual(beforeVerify.status,200,"unverified user cannot sign in");
  assert.ok(mail.length,"verification message delivered to local SMTP");const text=mail[0].replace(/=\r\n/g,"").replace(/=3D/g,"=");const link=text.match(/http:\/\/127\.0\.0\.1:3000\/api\/auth\/verify-email[^\s]*/)?.[0];assert.ok(link,"verification link included");assert.ok((await fetch(link,{redirect:"manual"})).status<400,"email verification link");await login("learner-test");
  const emailCount=mail.length;const resetRequest=await fetch(`${origin}/api/auth/email-otp/request-password-reset`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({email:"learner@example.invalid"})});assert.equal(resetRequest.status,200,"OTP reset request");assert.ok(mail.length>emailCount,"OTP delivered to fake SMTP");const resetMessage=mail.at(-1).replace(/=\r\n/g,"").replace(/=3D/g,"=").replace(/=20/g," ");const otp=resetMessage.match(/Kode OTP:\s*(\d{6})/)?.[1];assert.ok(otp,"OTP included in email");const newPassword="new-integration-secret-123";const performReset=()=>fetch(`${origin}/api/auth/email-otp/reset-password`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({email:"learner@example.invalid",otp,password:newPassword})});assert.equal((await performReset()).status,200,"reset password by OTP");assert.notEqual((await performReset()).status,200,"OTP cannot be reused");assert.equal((await fetch(`${origin}/api/auth/reset-password`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({token:"invalid",newPassword})})).status,403,"legacy reset blocked");const oldPassword=await fetch(`${origin}/api/auth/sign-in/username`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({username:"learner-test",password:env.DEMO_PASSWORD})});assert.notEqual(oldPassword.status,200,"old password rejected");const newLogin=await fetch(`${origin}/api/auth/sign-in/username`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({username:"learner-test",password:newPassword})});assert.equal(newLogin.status,200,"new password accepted");
  let learnerCookie=cookieParts(newLogin);
  const changeCount=mail.length, to="new-learner@example.invalid";
  assert.equal((await callAuth("email-otp/request-email-change",{newEmail:to},learnerCookie)).status,400);
  assert.equal((await callAuth("email-otp/request-email-change",{newEmail:to,password:"incorrect"},learnerCookie)).status,403);
  assert.equal((await callAuth("email-otp/request-email-change",{newEmail:to,password:newPassword},learnerCookie)).status,200);
  assert.ok(mail.length>changeCount,"verification code delivered");
  const changeMsg=mail.at(-1).replace(/=\r\n/g,"").replace(/=20/g," ");
  const changeOtp=changeMsg.match(/Kode OTP:\s*(\d{6})/)?.[1];
  assert.ok(changeOtp);
  const another=await callAuth("sign-in/username",{username:"learner-test",password:newPassword});
  assert.equal(another.status,200);
  const anotherCookie=cookieParts(another);
  assert.equal((await callAuth("email-otp/change-email",{newEmail:to,otp:changeOtp},anotherCookie)).status,403,"proof is tied to its session");
  assert.equal((await callAuth("email-otp/change-email",{newEmail:to,otp:changeOtp},userCookie)).status,403,"proof is tied to its account");
  assert.equal((await callAuth("email-otp/change-email",{newEmail:"other@example.invalid",otp:changeOtp},learnerCookie)).status,403,"proof is tied to its target");
  assert.equal((await callAuth("change-password",{newPassword:"different-password-123",newEmail:to,otp:changeOtp},learnerCookie)).status,400,"email proof cannot change password");
  assert.equal((await callAuth("email-otp/change-email",{newEmail:to,otp:changeOtp},learnerCookie)).status,200,"new email confirmed");
  assert.equal(await (await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:learnerCookie}})).json(),null);
  assert.equal(await (await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:anotherCookie}})).json(),null);
  const loginAfterChange=await callAuth("sign-in/username",{username:"learner-test",password:newPassword});
  assert.equal(loginAfterChange.status,200);
  learnerCookie=cookieParts(loginAfterChange);
  assert.equal((await (await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:learnerCookie}})).json()).user.email,to);
  console.log("Lulus: perubahan email terikat akun, sesi, tindakan dan target; seluruh sesi lama dicabut.");

  assert.equal((await (await fetch(`${origin}/api/features`)).json()).google,false,"Google disabled without provider configuration");
  const testUser=await (await fetch(`${origin}/api/admin/users`,{headers:{cookie:adminCookie}})).json();const recipient=testUser.users.find(x=>x.username==="madevi-user");assert.ok(recipient);const notify=payload=>fetch(`${origin}/api/admin/notifications`,{method:"POST",headers:{cookie:adminCookie,origin,"content-type":"application/json"},body:JSON.stringify(payload)});assert.equal((await notify({audience:"general",title:"Pengumuman uji",body:"Info uji."})).status,201);assert.equal((await notify({audience:"system",recipientId:recipient.id,title:"Pesan pribadi uji",body:"Data sintetis."})).status,201);const anonymousNotices=await (await fetch(`${origin}/api/notifications`)).json();assert.ok(anonymousNotices.notifications.some(x=>x.title==="Pengumuman uji"));assert.ok(!anonymousNotices.notifications.some(x=>x.title==="Pesan pribadi uji"),"private notices hidden from anonymous visitors");const userNotices=await (await fetch(`${origin}/api/notifications`,{headers:{cookie:userCookie}})).json();assert.ok(userNotices.notifications.some(x=>x.title==="Pesan pribadi uji"));assert.equal((await fetch(`${origin}/api/admin/notifications`,{method:"POST",headers:{cookie:userCookie,origin,"content-type":"application/json"},body:JSON.stringify({audience:"general",title:"x",body:"x"})})).status,403,"normal user cannot send admin notices");
  const otherNotices=await (await fetch(`${origin}/api/notifications`,{headers:{cookie:learnerCookie}})).json();assert.ok(!otherNotices.notifications.some(x=>x.title==="Pesan pribadi uji"),"private notice hidden from other accounts");const privateNotice=userNotices.notifications.find(x=>x.title==="Pesan pribadi uji");assert.equal((await fetch(`${origin}/api/notifications`,{method:"POST",headers:{origin,cookie:userCookie,"content-type":"application/json"},body:JSON.stringify({id:privateNotice.id})})).status,200,"recipient marks notice read");const readNotices=await (await fetch(`${origin}/api/notifications`,{headers:{cookie:userCookie}})).json();assert.equal(readNotices.notifications.find(x=>x.id===privateNotice.id).is_read,true,"read status persisted");
  // Synthetic records verify that a busy general feed never hides private system notices.
  await db.exec(`INSERT INTO madevi_notifications(id,category,recipient_id,title,body,created_by,created_at)
    SELECT gen_random_uuid(),'general',NULL,'Synthetic general '||i,'test only',"user".id,now() FROM "user",generate_series(1,52) i WHERE username='madevi-admin'`);
  await db.exec(`INSERT INTO madevi_notifications(id,category,recipient_id,title,body,created_by,created_at)
    SELECT gen_random_uuid(),'system',u.id,'Synthetic private '||i,'test only',a.id,now() FROM "user" u,"user" a,generate_series(1,2) i WHERE u.username='madevi-user' AND a.username='madevi-admin'`);
  const personalAfterFlood=await (await fetch(`${origin}/api/notifications?category=system&limit=1`,{headers:{cookie:userCookie}})).json();
  assert.equal(personalAfterFlood.notifications.length,1);assert.ok(personalAfterFlood.nextCursor,"private feed should expose a continuation cursor");
  const personalPages=[];let personalCursor=null;do{const q=new URLSearchParams({category:"system",limit:"1"});if(personalCursor)q.set("cursor",personalCursor);const result=await (await fetch(`${origin}/api/notifications?${q}`,{headers:{cookie:userCookie}})).json();personalPages.push(...result.notifications);personalCursor=result.nextCursor;}while(personalCursor);
  assert.ok(personalPages.some(x=>x.title==="Pesan pribadi uji"),"system tab must not be hidden by general feed");assert.equal(personalPages.length,3);
  const borrowedCursor=await (await fetch(`${origin}/api/notifications?category=system&cursor=${encodeURIComponent(personalAfterFlood.nextCursor)}`,{headers:{cookie:learnerCookie}})).json();assert.equal(borrowedCursor.notifications.length,0,"another account cannot use a cursor to read private notices");
  const otherSystem=await (await fetch(`${origin}/api/notifications?category=system`,{headers:{cookie:learnerCookie}})).json();assert.equal(otherSystem.notifications.length,0,"system notices must remain private");
  const anonymousSystem=await (await fetch(`${origin}/api/notifications?category=system`)).json();assert.equal(anonymousSystem.signedIn,false);assert.equal(anonymousSystem.notifications.length,0);
  let next=null;const allGeneral=[];do{const query=new URLSearchParams({category:"general",limit:"10"});if(next)query.set("cursor",next);const response=await fetch(`${origin}/api/notifications?${query}`,{headers:{cookie:userCookie}});assert.equal(response.status,200);const result=await response.json();allGeneral.push(...result.notifications.map(x=>x.id));next=result.nextCursor;}while(next);
  assert.equal(allGeneral.length,53,"all general notices are accessible by page");assert.equal(new Set(allGeneral).size,53,"cursor paging must not repeat equal timestamp items");
  assert.equal((await fetch(`${origin}/api/notifications?category=unknown`)).status,400);assert.equal((await fetch(`${origin}/api/notifications?cursor=bogus`)).status,400);
  const report=await fetch(`${origin}/api/report`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({message:"Tampilan halaman uji bermasalah."})});assert.equal(report.status,200,"public report");
  const reportForm=new FormData();reportForm.set("message","Bukti laporan sintetis.");reportForm.set("url","https://example.invalid/halaman");reportForm.set("image",new Blob([image],{type:"image/png"}),"bukti.png");assert.equal((await fetch(`${origin}/api/report`,{method:"POST",headers:{origin,cookie:userCookie},body:reportForm})).status,200,"report with evidence");
  const reports=await (await fetch(`${origin}/api/admin/reports`,{headers:{cookie:adminCookie}})).json();assert.ok(reports.reports.some(x=>x.body==="Tampilan halaman uji bermasalah."),"admin can review reports");
  const reportsPage1=await (await fetch(`${origin}/api/admin/reports?limit=1&page=1`,{headers:{cookie:adminCookie}})).json();
  const reportsPage2=await (await fetch(`${origin}/api/admin/reports?limit=1&page=2`,{headers:{cookie:adminCookie}})).json();
  assert.equal(reportsPage1.reports.length,1);assert.equal(reportsPage1.pagination.hasNext,true);assert.equal(reportsPage2.reports.length,1);assert.notEqual(reportsPage1.reports[0].id,reportsPage2.reports[0].id,"report pagination must not repeat results");
  const resolvedReports=await (await fetch(`${origin}/api/admin/reports?status=resolved`,{headers:{cookie:adminCookie}})).json();assert.equal(resolvedReports.reports.length,0);
  assert.equal((await fetch(`${origin}/api/admin/reports?limit=101`,{headers:{cookie:adminCookie}})).status,400);
  assert.equal((await fetch(`${origin}/api/admin/reports`,{headers:{cookie:userCookie}})).status,403);

  const imageReport=reports.reports.find(x=>x.has_image);assert.ok(imageReport,"admin sees attached report");assert.equal((await fetch(`${origin}/api/admin/reports/${imageReport.id}/image`,{headers:{cookie:userCookie}})).status,403,"user cannot read report evidence");assert.equal((await fetch(`${origin}/api/admin/reports/${imageReport.id}/image`,{headers:{cookie:adminCookie}})).status,200,"admin can read report evidence");assert.equal((await fetch(`${origin}/api/admin/reports`,{method:"PATCH",headers:{origin,cookie:adminCookie,"content-type":"application/json"},body:JSON.stringify({id:Number(imageReport.id),status:"resolved"})})).status,200,"admin updates report status");
  const postUserReport=()=>fetch(`${origin}/api/report`,{method:"POST",headers:{origin,cookie:userCookie,"content-type":"application/json"},body:JSON.stringify({message:"Laporan akun sintetis untuk uji."})});assert.equal((await postUserReport()).status,200);assert.equal((await postUserReport()).status,200);assert.equal((await postUserReport()).status,429,"fourth account report rejected within 24 hours");
  if(external)await verifyAdminFoundation({origin,adminCookie,userCookie,otherCookie:learnerCookie,userId:recipient.id,image,db,
    dispatch:()=>run(["scripts/dispatch-messages.mjs"]),refreshUser:()=>login("Madevi-User")});
  let pilots;
  if(external) {
    const pilotUserCookie=await login("Madevi-User");
    await verifyEditorialAudit({origin,adminCookie,db});
    await verifyEditorialDrafts({origin,adminCookie});
    pilots=await verifyEditorialPilots({origin,adminCookie,learnerCookie,userCookie:pilotUserCookie});
    await verifyLinePilot({origin,adminCookie,learnerCookie,userCookie:pilotUserCookie,db,image});
    await verifyServices({origin,adminCookie,customerCookie:learnerCookie,otherCookie:pilotUserCookie,image,db});
  }
  const ar=await fetch(`${origin}/api/admin/users`,{headers:{cookie:adminCookie}});assert.equal(ar.status,200);const body=await ar.json();const user=body.users.find(x=>x.username==="madevi-user");assert.ok(user);
  if(process.env.MADEVI_VISUAL_CHECK==="1"){
    // Separate browser journeys from earlier synthetic authentication traffic.
    // The rate-limit assertions below still exercise the real limits.
    await db.exec("DELETE FROM madevi_rate_limits");
    const {chromium}=await import("playwright");
    const {default:AxeBuilder}=await import("@axe-core/playwright");
    const browser=await chromium.launch({headless:true,executablePath:process.env.MADEVI_CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]});
    try{const context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage();await page.goto(origin);await page.getByRole("button",{name:"Buka menu"}).click();await page.getByText("Ruang Madevi",{exact:true}).last().waitFor();const axeMobile=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();if(axeMobile.violations.length)console.error(JSON.stringify(axeMobile.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({html:n.html,summary:n.failureSummary}))})),null,2));assert.deepEqual(axeMobile.violations.map(v=>`${v.id}: ${v.nodes.length}`),[],"mobile sidebar accessibility");await page.screenshot({path:"/tmp/madevi-sidebar-check.png"});await page.getByRole("button",{name:"Profil",exact:true}).click();await page.locator('input[name="identity"]').fill("Madevi-User");await page.locator('input[name="password"]').fill(env.DEMO_PASSWORD);await page.getByRole("button",{name:"Masuk",exact:true}).last().click();await page.getByRole("button",{name:"Keluar",exact:true}).waitFor({timeout:15000});await page.screenshot({animations:"disabled",path:"/tmp/madevi-profile-status-390.png"});await page.getByRole("button",{name:"Pengaturan",exact:true}).last().click();await page.route("**/api/account/avatar",async route=>{if(route.request().method()==="POST")await route.abort();else await route.continue()});await page.getByRole("button",{name:"Opsi foto profil"}).click();const [failedChooser]=await Promise.all([page.waitForEvent("filechooser"),page.getByRole("button",{name:"Tambah foto"}).click()]);await failedChooser.setFiles({name:"failed.png",mimeType:"image/png",buffer:image});await page.getByText("Foto belum tersimpan.").waitFor();await page.unroute("**/api/account/avatar");await page.getByRole("button",{name:"Opsi foto profil"}).click();await page.getByRole("button",{name:"Tambah foto"}).waitFor();const [chooser]=await Promise.all([page.waitForEvent("filechooser"),page.getByRole("button",{name:"Tambah foto"}).click()]);await chooser.setFiles({name:"test.png",mimeType:"image/png",buffer:image});await page.getByText("Foto tersimpan.").waitFor();const firstAvatar=Buffer.from(await (await page.request.get(`${origin}/api/account/avatar`)).body());await page.getByRole("button",{name:"Opsi foto profil"}).click();const [replaceChooser]=await Promise.all([page.waitForEvent("filechooser"),page.getByRole("button",{name:"Ubah foto"}).click()]);const replacement=await sharp({create:{width:9,height:9,channels:3,background:"#0000ff"}}).png().toBuffer();const saved=page.waitForResponse(r=>r.url().includes("/api/account/avatar")&&r.request().method()==="POST");await replaceChooser.setFiles({name:"replacement.png",mimeType:"image/png",buffer:replacement});assert.equal((await saved).status(),200,"replacement avatar saved");const secondAvatar=Buffer.from(await (await page.request.get(`${origin}/api/account/avatar`)).body());assert.notDeepEqual(firstAvatar,secondAvatar,"replacing the photo changes stored image");await page.getByRole("button",{name:"Opsi foto profil"}).click();await page.getByRole("button",{name:"Hapus foto"}).click();await page.getByText("Foto dihapus.").waitFor();await page.screenshot({animations:"disabled",path:"/tmp/madevi-profile-settings-390.png"});await page.setViewportSize({width:1440,height:900});await page.screenshot({animations:"disabled",path:"/tmp/madevi-profile-settings-1440.png"});await page.getByRole("button",{name:"Status",exact:true}).click();await page.screenshot({animations:"disabled",path:"/tmp/madevi-profile-status-1440.png"});await page.setViewportSize({width:390,height:844});await page.goto(`${origin}/admin`);await page.getByRole("heading",{name:"Masuk Admin"}).waitFor();await page.locator('input[name="identity"]').fill("Madevi-Admin");await page.locator('input[name="password"]').fill(env.DEMO_PASSWORD);const browserAdminLogin=page.waitForResponse(r=>r.url().includes("/api/auth/sign-in/username")&&r.request().method()==="POST");await page.getByRole("button",{name:"Masuk",exact:true}).click();assert.equal((await browserAdminLogin).status(),200,"browser admin login succeeds");await page.locator('input[name="code"]').fill(await nextTestTotp());await page.getByRole("button",{name:"Verifikasi",exact:true}).click();await page.getByRole("heading",{name:"Dashboard"}).waitFor();await page.getByText("Terhubung",{exact:true}).waitFor();await page.screenshot({path:"/tmp/madevi-admin-header-check.png"});for(const name of ["Notifikasi","Pengaturan","Profil admin","Menu admin"]){const control=page.getByRole(name==="Profil admin"?"link":"button",{name,exact:true});const rect=await control.boundingBox();assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=390,`admin header ${name} visible on mobile: ${JSON.stringify(rect)}`);}await page.setViewportSize({width:320,height:844});for(const name of ["Notifikasi","Pengaturan","Profil admin","Menu admin"]){const control=page.getByRole(name==="Profil admin"?"link":"button",{name,exact:true});const rect=await control.boundingBox();assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=320,`admin header ${name} visible at 320px: ${JSON.stringify(rect)}`);}await page.setViewportSize({width:390,height:844});await page.screenshot({animations:"disabled",path:"/tmp/madevi-admin-dashboard-390.png"});await page.getByRole("button",{name:"Menu admin",exact:true}).click();await page.getByRole("dialog",{name:"Menu admin",exact:true}).waitFor();await page.screenshot({animations:"disabled",path:"/tmp/madevi-admin-menu-390.png"});await page.getByRole("dialog",{name:"Menu admin",exact:true}).getByRole("button",{name:"Ruang Madevi",exact:true}).click();await page.getByRole("heading",{name:"Buat draf"}).waitFor();await page.screenshot({animations:"disabled",path:"/tmp/madevi-admin-content-390.png"});await page.setViewportSize({width:1440,height:900});await page.goto(`${origin}/admin`);await page.getByRole("heading",{name:"Dashboard"}).waitFor();await page.getByText("Terhubung",{exact:true}).waitFor();await page.screenshot({animations:"disabled",path:"/tmp/madevi-admin-dashboard-1440.png"});await page.getByRole("button",{name:"Menu admin",exact:true}).click();await page.getByRole("dialog",{name:"Menu admin",exact:true}).waitFor();await page.screenshot({animations:"disabled",path:"/tmp/madevi-admin-menu-1440.png"});await page.getByRole("dialog",{name:"Menu admin",exact:true}).getByRole("button",{name:"Ruang Madevi",exact:true}).click();await page.getByRole("heading",{name:"Buat draf"}).waitFor();await page.screenshot({animations:"disabled",path:"/tmp/madevi-admin-content-1440.png"});await page.setViewportSize({width:390,height:844});await page.getByLabel("Slug").fill("uji-antarmuka");await page.getByLabel("Judul",{exact:true}).fill("Draf antarmuka uji");await page.getByLabel("Materi teks").fill("Paragraf sintetis.");await page.getByRole("button",{name:"Simpan draf"}).click();await page.getByText("Draf tersimpan.").waitFor();await page.goto(`${origin}/admin`);await page.getByRole("heading",{name:"Dashboard"}).waitFor();await page.goto(`${origin}/admin/security`);await page.getByRole("heading",{name:"Keamanan Admin"}).waitFor();await page.screenshot({animations:"disabled",path:"/tmp/madevi-admin-security-390.png"});await page.setViewportSize({width:1440,height:900});await page.screenshot({animations:"disabled",path:"/tmp/madevi-admin-security-1440.png"});for(const viewport of [{width:390,height:844},{width:1440,height:900}])for(const theme of ["light","dark"]){await page.setViewportSize(viewport);await page.evaluate(t=>localStorage.setItem("madevi-theme",t),theme);await page.goto(`${origin}/admin`);await page.getByRole("heading",{name:"Dashboard"}).waitFor();for(const [label,heading] of [["Pengguna","Pengguna"],["Ruang Madevi","Buat draf"],["Laporan & Dukungan","Laporan Masalah"]]){await page.getByRole("button",{name:"Menu admin",exact:true}).click();await page.getByRole("dialog",{name:"Menu admin",exact:true}).getByRole("button",{name:label,exact:true}).click();await page.getByRole("heading",{name:heading,exact:true}).waitFor();await page.screenshot({animations:"disabled",path:`/tmp/madevi-admin-${label.replaceAll(" ","-")}-${viewport.width}-${theme}.png`});}await page.goto(`${origin}/admin/profile`);await page.getByRole("heading",{name:"Profil Admin"}).waitFor();assert.equal(await page.locator("html").getAttribute("data-theme"),theme);await page.screenshot({animations:"disabled",path:`/tmp/madevi-admin-profile-${viewport.width}-${theme}.png`});await page.goto(`${origin}/admin/security`);await page.getByRole("heading",{name:"Keamanan Admin"}).waitFor();await page.screenshot({animations:"disabled",path:`/tmp/madevi-admin-security-${viewport.width}-${theme}.png`});}await page.evaluate(()=>localStorage.setItem("madevi-theme","light"));await context.clearCookies();await page.goto(`${origin}/admin`);await page.getByRole("heading",{name:"Masuk Admin"}).waitFor();await page.setViewportSize({width:1440,height:900});const axeAdmin=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.deepEqual(axeAdmin.violations.map(v=>`${v.id}: ${v.nodes.length}`),[],"desktop admin accessibility");
      for(const viewport of [{width:390,height:844},{width:1440,height:900}])for(const theme of ["light","dark"]){await page.setViewportSize(viewport);await page.goto(origin);await page.getByRole("button",{name:"Buka menu"}).click();await page.getByRole("button",{name:"Pengaturan",exact:true}).click();await page.getByRole("button",{name:theme==="dark"?"Gelap":"Terang",exact:true}).click();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);await page.reload();await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);const heroBackground=await page.getByRole("heading",{name:"Ruang untuk terus belajar."}).evaluate(node=>getComputedStyle(node.closest("section")).backgroundColor);assert.notEqual(heroBackground,"rgba(0, 0, 0, 0)","hero keeps its theme background");await page.screenshot({animations:"disabled",path:`/tmp/madevi-v4-home-${viewport.width}-${theme}.png`});await page.getByRole("button",{name:"Buka menu"}).click();await page.getByText("Ruang Madevi",{exact:true}).last().waitFor();const reportWeight=await page.getByRole("dialog",{name:"Madevi"}).getByRole("button",{name:"Laporkan Masalah"}).evaluate(node=>getComputedStyle(node).fontWeight);assert.ok(Number(reportWeight)>=700,"report button remains bold");await page.screenshot({animations:"disabled",path:`/tmp/madevi-v4-menu-${viewport.width}-${theme}.png`});const menuBox=await page.getByRole("dialog",{name:"Madevi"}).boundingBox();assert.ok(menuBox&&Math.abs(menuBox.width-Math.min(viewport.width*.8,540))<2&&Math.abs(menuBox.x+menuBox.width-viewport.width)<2,"sidebar size and position");if(viewport.width===390&&theme==="light"){const pill=page.getByRole("navigation",{name:"Ruang Madevi"}).getByRole("link",{name:/Explore & Learn/});const box=await pill.boundingBox();assert.ok(box);await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.waitForTimeout(250);const active=await pill.evaluate(node=>({border:getComputedStyle(node).borderColor,scale:new DOMMatrix(getComputedStyle(node).transform).a}));assert.equal(active.border,"rgb(113, 102, 220)","room color on press");assert.ok(active.scale>1,"room grows on press");await page.mouse.move(0,0);await page.mouse.up();}await page.getByRole("dialog",{name:"Madevi"}).getByRole("button",{name:"Laporkan Masalah"}).click();const reportDialog=page.getByRole("dialog",{name:"Laporkan Masalah"});await reportDialog.waitFor();await page.screenshot({animations:"disabled",path:`/tmp/madevi-report-${viewport.width}-${theme}.png`});await reportDialog.getByRole("button",{name:"Tutup"}).click();const sidebar=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();if(sidebar.violations.length)console.error(JSON.stringify(sidebar.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({html:n.html,summary:n.failureSummary}))})),null,2));assert.deepEqual(sidebar.violations.map(v=>`${v.id}: ${v.nodes.length}`),[],`sidebar ${viewport.width} ${theme}`);await page.getByRole("button",{name:"Profil",exact:true}).click();await page.locator('input[name="identity"]').waitFor();await page.screenshot({animations:"disabled",path:`/tmp/madevi-v4-profile-${viewport.width}-${theme}.png`});await page.getByRole("button",{name:"Daftar",exact:true}).click();await page.getByText("Langkah 1 dari 2",{exact:false}).waitFor();await page.screenshot({animations:"disabled",path:`/tmp/madevi-signup-${viewport.width}-${theme}.png`});await page.getByRole("button",{name:"Masuk",exact:true}).first().click();await page.getByRole("button",{name:"Lupa password"}).click();await page.getByRole("button",{name:"Kirim kode OTP"}).waitFor();await page.screenshot({animations:"disabled",path:`/tmp/madevi-forgot-${viewport.width}-${theme}.png`});await page.goto(`${origin}/cari?q=contoh`);await page.getByRole("heading",{name:"Hasil pencarian"}).waitFor();await page.screenshot({path:`/tmp/madevi-v4-search-${viewport.width}-${theme}.png`});await page.goto(`${origin}/ruang/explore`);await page.getByText("Belum ada konten terbit.").waitFor();await page.screenshot({path:`/tmp/madevi-v4-room-${viewport.width}-${theme}.png`});await page.goto(`${origin}/admin`);await page.getByRole("heading",{name:"Masuk Admin"}).waitFor();assert.equal(await page.locator("html").getAttribute("data-theme"),theme,`admin theme ${theme}`);await page.screenshot({path:`/tmp/madevi-v4-admin-login-${viewport.width}-${theme}.png`});await page.goto(`${origin}/reset-password`);await page.getByText("Buka menu Profile di Madevi, lalu pilih Lupa password untuk meminta kode OTP melalui email.").waitFor();await page.screenshot({animations:"disabled",path:`/tmp/madevi-reset-${viewport.width}-${theme}.png`});await page.goto(`${origin}/admin`);await page.getByRole("heading",{name:"Masuk Admin"}).waitFor();const adminAxe=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();assert.deepEqual(adminAxe.violations.map(v=>`${v.id}: ${v.nodes.length}`),[],`admin ${viewport.width} ${theme}`)}
      await page.goto(origin);await page.getByRole("button",{name:"Buka menu"}).click();await page.getByRole("button",{name:"Pengaturan",exact:true}).click();await page.getByRole("button",{name:"English",exact:true}).click();await page.waitForFunction(()=>document.documentElement.lang==="en");await page.goto(`${origin}/ruang/explore`);await page.waitForFunction(()=>document.documentElement.lang==="en");await page.goto(origin);await page.getByRole("button",{name:"Open menu"}).click();await page.getByRole("button",{name:"Settings",exact:true}).click();await page.getByRole("button",{name:"Indonesia",exact:true}).click();await page.waitForFunction(()=>document.documentElement.lang==="id");
      const { verifyRegressionJourneys }=await import("./qa-browser.mjs");await verifyRegressionJourneys({browser,origin,env,db,nextTestTotp});
      const { verifyRegistrationPhoto, verifyAdminWorkflowUI } = await import("./qa-browser.mjs");
      if(external) {
        await verifyAdminWorkflowUI({browser,origin,adminCookie,userCookie:learnerCookie});
        const auditContext=await browser.newContext({viewport:{width:390,height:844}});
        try {
          await auditContext.addCookies(sessionCookies(adminCookie,origin));
          await verifyEditorialLimitsUI({admin:await auditContext.newPage(),origin});
        } finally {await auditContext.close();}
        const {verifyExploreArticle}=await import("./qa-explore.mjs");
        await verifyExploreArticle({browser,origin,adminCookie,image});
        const lineLogin=await callAuth("sign-in/username",{username:"learner-test",password:newPassword});
        assert.equal(lineLogin.status,200,"create a separate session for the Line sign-out check");
        await verifyRoomPilotPages({browser,origin,adminCookie,learnerCookie,logoutCookie:cookieParts(lineLogin),...pilots});
        await verifyServicesUI({browser,origin,adminCookie,customerCookie:learnerCookie,image});
        await verifyShopUI({browser,origin,adminCookie,image});
      }
      await verifyRegistrationPhoto({browser,origin,env,mail,image});
      console.log("Lulus: ponsel dan desktop, tema terang/gelap, sidebar, profil dan masuk admin; axe pada sidebar dan login admin.");}finally{await browser.close()}
  }
  async function action(action){return fetch(`${origin}/api/admin/users`,{method:"POST",headers:{cookie:adminCookie,origin,"content-type":"application/json"},body:JSON.stringify({id:user.id,action,reason:"Pengujian pembatasan sintetis"})})}
  assert.equal((await action("block")).status,200);assert.equal((await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:userCookie}})).status,200);
  const session=await (await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:userCookie}})).json();assert.equal(session,null,"blocked user session must be revoked");
  assert.equal((await action("restore")).status,200);
  const update=await fetch(`${origin}/api/auth/update-user`,{method:"POST",headers:{cookie:adminCookie,origin,"content-type":"application/json"},body:JSON.stringify({username:"different-name"})});assert.notEqual(update.status,200,"username must be immutable");
  assert.equal((await fetch(`${origin}/api/admin/users`,{method:"POST",headers:{cookie:adminCookie,origin:"http://malicious.invalid","content-type":"application/json"},body:JSON.stringify({id:user.id,action:"block"})})).status,403,"cross-origin admin operation must be rejected");
  assert.equal((await fetch(`${origin}/api/auth/sign-up/email`,{method:"POST",headers:{origin,"content-type":"application/json"},body:"{}"})).status,403,"direct signup must be blocked");
  await verifyRateIsolation(origin, db, env.DEMO_PASSWORD);
  await verifySessionAndProviderPolicy(run, env);
  assert.equal(
    (await fetch(`${origin}/api/auth/link-social`, {method:"POST", headers:{origin,cookie:adminCookie,"content-type":"application/json"}, body:JSON.stringify({provider:"google"})})).status,
    403, "admin cannot start provider linking",
  );
  await db.exec("DELETE FROM madevi_rate_limits");
  const mfaCookie=adminCookie;
  if(opsFixture)await verifyOperations({origin,adminCookie:mfaCookie,unverifiedCookie:passwordOnly,userCookie:learnerCookie,
    password:env.DEMO_PASSWORD,fixture:opsFixture,pool:realPool,browserEnabled:process.env.MADEVI_VISUAL_CHECK==="1"||process.env.MADEVI_TEST_OPERATIONS_UI==="1",
    invoke:(extra={})=>run(["scripts/run-operations.mjs"],{...env,...opsFixture.env,...extra})});
  if(external) {
    const settings={mode:"dry-run",batch:1,limits:7,metrics:7,backupDays:30};
    await realPool.query(`INSERT INTO madevi_rate_limits(key,window_start,hits) VALUES
      ('qa-retention-old-a',now()-interval '9 days',1),('qa-retention-old-b',now()-interval '8 days',1),
      ('qa-retention-fresh',now()-interval '6 days',1)`);
    await realPool.query(`INSERT INTO madevi_monitor_buckets(hour,route,result,count,total_ms,max_ms)
      VALUES(now()-interval '9 days','qa-retention','ok',1,1,1)`);
    const durable=(await realPool.query("SELECT count(*)::int AS n FROM madevi_audit")).rows[0].n;
    const snapshot=await maintain(realPool,settings);
    assert.equal(snapshot.rate_limits,1);
    assert.equal(snapshot.monitor_buckets,1);
    assert.deepEqual(await maintain(realPool,{...settings,mode:"prune"}),{...snapshot,mode:"prune"});
    assert.equal((await maintain(realPool,{...settings,mode:"prune"})).rate_limits,1);
    assert.equal((await maintain(realPool,{...settings,mode:"prune"})).rate_limits,0);
    assert.deepEqual((await realPool.query("SELECT key FROM madevi_rate_limits WHERE key LIKE 'qa-retention-%'")).rows,[{key:"qa-retention-fresh"}]);
    assert.ok((await realPool.query("SELECT count(*)::int AS n FROM madevi_audit")).rows[0].n>=durable);
    console.log("Lulus: retensi PostgreSQL per batch, dry-run, batas umur, pengulangan dan perlindungan audit.");
  }

  await db.exec(`UPDATE "session" SET "madeviMfa"=false WHERE "userId"=(SELECT id FROM "user" WHERE username='madevi-admin')`);
  assert.ok(await (await fetch(`${origin}/api/auth/get-session`,{headers:{cookie:mfaCookie}})).json(), "legacy-style session still authenticates");
  assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:mfaCookie}})).status,403,"MFA-enabled account needs proof on its individual session");
  // Isolate this challenge from earlier auth traffic in the temporary test database.
  await db.exec('DELETE FROM madevi_rate_limits');
  assert.equal((await fetch(`${origin}/api/auth/sign-out`,{method:"POST",headers:{cookie:mfaCookie,origin,"content-type":"application/json"},body:"{}"})).status,200);
  async function mfaChallenge(){const login=await fetch(`${origin}/api/auth/sign-in/username`,{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({username:"madevi-admin",password:env.DEMO_PASSWORD})});assert.equal(login.status,200);const data=await login.json();assert.equal(data.twoFactorRedirect,true,"admin must complete MFA at login");return login.headers.getSetCookie().filter(x=>!x.includes("Max-Age=0")).map(x=>x.split(";")[0]).join("; ")}
  if(external) {
    const countPrivilege=async()=>(await realPool.query(`SELECT count(*)::int AS total FROM "session" s JOIN "user" u ON u.id=s."userId"
      WHERE u.username='madevi-admin' AND s."madeviMfa"`)).rows[0].total;
    const signOut=cookie=>callAuth("sign-out",{},cookie);
    const canUseAdmin=async cookie=>(await fetch(`${origin}/api/admin/users`,{headers:{cookie}})).status;
    const verify=(cookie,code)=>callAuth("two-factor/verify-totp",{code,trustDevice:false},cookie);
    const challenges=await Promise.all([mfaChallenge(),mfaChallenge()]);
    const countBefore=await countPrivilege();
    const code=await nextTestTotp();
    const pair=await Promise.all(challenges.map(cookie=>verify(cookie,code)));
    assert.equal(pair.filter(response=>response.status===200).length,1);
    assert.equal(await countPrivilege(),countBefore+1,"one ordinary verification issues one privileged session");
    for(const [index,response] of pair.entries()) {
      if(response.ok){assert.equal(await canUseAdmin(cookieParts(response)),200);assert.equal((await signOut(cookieParts(response))).status,200);}
      else {assert.ok(response.status>=400&&response.status<500);assert.equal(await canUseAdmin(cookieParts(response)),403);assert.equal(await canUseAdmin(challenges[index]),403);}
    }

    const unavailableChallenge=await mfaChallenge();
    const freshChallenge=await mfaChallenge();
    const freshCode=await nextTestTotp();
    const sessionsBeforeFault=await countPrivilege();
    await db.exec("ALTER TABLE madevi_totp_consumptions RENAME TO madevi_totp_qa_unavailable");
    try {
      const unavailable=await verify(unavailableChallenge,freshCode);
      assert.ok(unavailable.status>=500,"storage outage returns a server error");
      assert.equal(await canUseAdmin(cookieParts(unavailable)),403);
      assert.equal(await canUseAdmin(unavailableChallenge),403);
      assert.equal(await countPrivilege(),sessionsBeforeFault);
    } finally {await db.exec("ALTER TABLE madevi_totp_qa_unavailable RENAME TO madevi_totp_consumptions");}
    const fresh=await verify(freshChallenge,freshCode);
    assert.equal(fresh.status,200,"fresh authenticator code works after storage recovers");
    assert.equal(await canUseAdmin(cookieParts(fresh)),200);
    assert.equal((await signOut(cookieParts(fresh))).status,200);
    await db.exec("DELETE FROM madevi_rate_limits");
    console.log("MFA autentikasi lulus: satu sesi berprivilege per kode, penolakan duplikat, dan kegagalan store tanpa sesi baru.");
  }
  const challengeCookie=await mfaChallenge();assert.ok(challengeCookie,"temporary MFA challenge cookie");
  const useBackup=cookie=>fetch(`${origin}/api/auth/two-factor/verify-backup-code`,{method:"POST",headers:{cookie,origin,"content-type":"application/json"},body:JSON.stringify({code:enrollment.backupCodes[0],trustDevice:false})});
  const recovery=await useBackup(challengeCookie);assert.equal(recovery.status,200,"backup code restores access");
  const recoveryCookie=recovery.headers.getSetCookie().filter(x=>!x.includes("Max-Age=0")).map(x=>x.split(";")[0]).join("; ");assert.ok(recoveryCookie);assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:recoveryCookie}})).status,200,"recovered admin has access");
  assert.equal((await fetch(`${origin}/api/auth/sign-out`,{method:"POST",headers:{cookie:recoveryCookie,origin,"content-type":"application/json"},body:"{}"})).status,200);
  const secondChallenge=await mfaChallenge();assert.notEqual((await useBackup(secondChallenge)).status,200,"a used backup code must be rejected");

  if(external) {
    const challenges=await Promise.all([mfaChallenge(),mfaChallenge()]);
    const twice=await Promise.all(challenges.map(cookie=>callAuth("two-factor/verify-backup-code",{
      code:enrollment.backupCodes[1],trustDevice:false
    },cookie)));
    assert.equal(twice.filter(response=>response.ok).length,1,"a recovery code can authorize at most one concurrent request");
    const one=twice.find(response=>response.ok);
    const renewedAdmin=cookieParts(one);
    const securityAudit=await realPool.query("SELECT count(*)::int AS n FROM madevi_audit WHERE action='account.mfa.enrollment_verified'");
    assert.equal(securityAudit.rows[0].n,1);
    const changed=await callAuth("change-password",{currentPassword:env.DEMO_PASSWORD,newPassword:"synthetic-admin-alternate-password",
      revokeOtherSessions:false},renewedAdmin);
    assert.equal(changed.status,200,"password change with recent MFA");
    assert.equal((await fetch(`${origin}/api/admin/users`,{headers:{cookie:renewedAdmin}})).status,403,"password change revokes the current session");
    assert.equal((await realPool.query("SELECT count(*)::int AS n FROM madevi_audit WHERE action='account.password.changed'")).rows[0].n>=1,true);
  }

  if(process.env.MADEVI_TEST_LOAD==="1"){
    const times=[];const loadStarted=performance.now();for(let batch=0;batch<10;batch++)await Promise.all(Array.from({length:3},async()=>{const start=performance.now();const response=await fetch(`${origin}/api/content?limit=1`);assert.equal(response.status,200);times.push(performance.now()-start)}));times.sort((a,b)=>a-b);const p95=times[Math.ceil(times.length*.95)-1];assert.ok(p95<2000,`local p95 ${p95.toFixed(0)}ms`);console.log(`Lulus: beban ringan 30 permintaan, 3 bersamaan, 0 error, p50 ${times[14].toFixed(0)} ms, p95 ${p95.toFixed(0)} ms, max ${times.at(-1).toFixed(0)} ms, durasi ${(performance.now()-loadStarted).toFixed(0)} ms.`);
  }

  if(external){
  await db.exec('ALTER TABLE madevi_rate_limits RENAME TO madevi_rate_limits_qa_unavailable');
  try {const unavailable=await fetch(`${origin}/api/features`);assert.equal(unavailable.status,503,"database limiter failure fails closed");assert.equal((await fetch(`${origin}/api/health/live`)).status,200,"liveness stays available during degraded dependency");}
  finally {await db.exec('ALTER TABLE madevi_rate_limits_qa_unavailable RENAME TO madevi_rate_limits');}
  await db.exec('DELETE FROM madevi_rate_limits');assert.equal((await fetch(`${origin}/api/features`)).status,200,"application recovers after dependency restored");
  } else console.log("Tidak dijalankan di PGlite: fault injection SQL; diuji pada PostgreSQL terisolasi.");
  console.log("Lulus: migrasi, demo, izin admin, blokir/pemulihan, sesi, username tetap, CSRF, MFA dan rate limit.");
} finally { if(app){app.kill("SIGTERM");await new Promise(resolve=>app.once("exit",resolve));} smtp.close();if(server)server.close();await db.close();await opsFixture?.close(); }
