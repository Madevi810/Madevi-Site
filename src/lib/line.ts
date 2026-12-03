import "server-only";
import { createHash } from "node:crypto";
import { pool } from "./db";
import { accountRestricted } from "./account-status";
import type { LineAction,LineOverview,LineProfile } from "./line-policy";
import { rateHash } from "./rate-identity";

type Member=LineOverview["profile"]&{id:string};
type Pair={friends:boolean;requested_by:string|null;first_blocks:boolean;second_blocks:boolean};
const active=`u."emailVerified" AND NOT (${accountRestricted})`;
const fields='m.handle,m.display_name AS name,m.bio,m.visibility';

export class LineError extends Error {
  constructor(public status:number,message:string){super(message);}
}
const missing=()=>new LineError(404,"Profil Line tidak tersedia.");

export async function lineOverview(userId:string):Promise<LineOverview|null> {
  const {rows:[row]}=await pool.query<LineOverview>(
    `SELECT json_build_object('handle',m.handle,'name',m.display_name,'bio',m.bio,'visibility',m.visibility) AS profile,
       coalesce(json_agg(json_build_object('handle',other.handle,'state',CASE WHEN r.friends THEN 'friend'
         WHEN r.requested_by=m.user_id THEN 'outgoing' ELSE 'incoming' END) ORDER BY other.handle)
         FILTER(WHERE NOT r.first_blocks AND NOT r.second_blocks), '[]') AS connections,
       coalesce(json_agg(other.handle ORDER BY other.handle)
         FILTER(WHERE (r.first_user=m.user_id AND r.first_blocks) OR (r.second_user=m.user_id AND r.second_blocks)), '[]') AS blocked
     FROM madevi_line_members m JOIN "user" u ON u.id=m.user_id
     LEFT JOIN madevi_line_relationships r ON m.user_id IN (r.first_user,r.second_user)
       AND EXISTS (SELECT 1 FROM "user" u WHERE u.id=CASE WHEN r.first_user=m.user_id THEN r.second_user ELSE r.first_user END AND ${active})
     LEFT JOIN madevi_line_members other ON other.user_id=CASE WHEN r.first_user=m.user_id THEN r.second_user ELSE r.first_user END
     WHERE m.user_id=$1 AND ${active} GROUP BY m.user_id`,[userId],
  );
  return row??null;
}

export async function findLineProfile(userId:string,handle:string) {
  const {rows:[row]}=await pool.query<Pick<Member,"handle"|"name"|"bio">>(
    `SELECT m.handle,m.display_name AS name,m.bio
     FROM madevi_line_members m JOIN "user" u ON u.id=m.user_id
     LEFT JOIN madevi_line_relationships r ON
       r.first_user=least(m.user_id COLLATE "C", $1::text COLLATE "C") AND
       r.second_user=greatest(m.user_id COLLATE "C", $1::text COLLATE "C")
     WHERE m.handle=$2 AND ${active}
       AND EXISTS(SELECT 1 FROM madevi_line_members viewer JOIN "user" u ON u.id=viewer.user_id WHERE viewer.user_id=$1 AND ${active})
       AND (m.user_id=$1 OR (NOT coalesce(r.first_blocks OR r.second_blocks,false)
       AND (m.visibility='pilot' OR (m.visibility='friends' AND r.friends))))`,[userId,handle],
  );
  return row??null;
}

export async function saveLineProfile(userId:string,profile:LineProfile) {
  const result=await pool.query(
    `UPDATE madevi_line_members SET display_name=$2,bio=$3,visibility=$4
      WHERE user_id=$1 AND EXISTS(SELECT 1 FROM "user" u WHERE u.id=$1 AND ${active})`,
    [userId,profile.name,profile.bio,profile.visibility],
  );
  if(!result.rowCount)throw missing();
}

export async function actOnLineMember(userId:string,input:LineAction) {
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    // Shared participant locks serialize both directions and profile changes.
    const {rows:members}=await client.query<Member>(
      `SELECT m.user_id AS id,${fields} FROM madevi_line_members m JOIN "user" u ON u.id=m.user_id
       WHERE (m.user_id=$1 OR m.handle=$2) AND ${active}
       ORDER BY m.user_id COLLATE "C" FOR UPDATE OF m`,[userId,input.handle],
    );
    if(members.length!==2||!members.some(member=>member.id===userId))throw missing();
    const ids=members.map(member=>member.id);
    const target=members.find(member=>member.id!==userId)!;
    const {rows:[stored]}=await client.query<Pair>(
      "SELECT friends,requested_by,first_blocks,second_blocks FROM madevi_line_relationships WHERE first_user=$1 AND second_user=$2",ids,
    );
    const pair:Pair=stored??{friends:false,requested_by:null,first_blocks:false,second_blocks:false};
    const ownBlock=ids[0]===userId?"first_blocks":"second_blocks";
    const blocked=pair.first_blocks||pair.second_blocks;
    const visible=!blocked&&(target.visibility==="pilot"||(target.visibility==="friends"&&pair.friends));
    const related=!blocked&&(pair.friends||Boolean(pair.requested_by));
    if(!(visible||related||pair[ownBlock]))throw missing();

    if(input.action==="report") {
      const key=`account:${rateHash(userId)}`;
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",[`report:${key}`]);
      const signature=createHash("sha256").update(JSON.stringify(["line",target.id,input.message])).digest("hex");
      const {rows:[previous]}=await client.query<{request_signature:string|null}>(
        "SELECT request_signature FROM madevi_reports WHERE request_id=$1 AND user_id=$2",[input.requestId,userId],
      );
      if(previous) {
        if(previous.request_signature!==signature)throw new LineError(409,"ID laporan sudah digunakan.");
      } else {
        const {rows:[usage]}=await client.query<{n:number}>(
          "SELECT count(*)::int AS n FROM madevi_reports WHERE user_id=$1 AND created_at>now()-interval '24 hours'",[userId],
        );
        if(usage.n>=3)throw new LineError(429,"Batas laporan tercapai. Coba lagi dalam 24 jam.");
        const inserted=await client.query<{id:string}>(
          `INSERT INTO madevi_reports(body,user_id,rate_key,request_id,request_signature,line_subject)
           VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(request_id) DO NOTHING RETURNING id`,
          [input.message,userId,key,input.requestId,signature,target.handle],
        );
        if(!inserted.rowCount)throw new LineError(409,"ID laporan sudah digunakan.");
        await client.query("INSERT INTO madevi_audit(actor_id,action,target_id) VALUES($1,'line.report',$2)",[userId,inserted.rows[0].id]);
      }
    } else {
      if(input.action==="block") {
        pair[ownBlock]=true;pair.friends=false;pair.requested_by=null;
      } else if(input.action==="unblock") {
        if(!pair[ownBlock])throw new LineError(409,"Blokir belum aktif.");
        pair[ownBlock]=false;
      } else {
        if(blocked)throw missing();
        if(input.action==="request"&&visible&&!pair.friends&&!pair.requested_by)pair.requested_by=userId;
        else if(input.action==="accept"&&pair.requested_by===target.id) {
          pair.friends=true;pair.requested_by=null;
        } else if(input.action==="remove"&&related) {
          pair.friends=false;pair.requested_by=null;
        } else throw new LineError(409,"Status hubungan sudah berubah.");
      }
      if(pair.friends||pair.requested_by||pair.first_blocks||pair.second_blocks) {
        await client.query(
          `INSERT INTO madevi_line_relationships(first_user,second_user,friends,requested_by,first_blocks,second_blocks)
           VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(first_user,second_user) DO UPDATE SET
           friends=excluded.friends,requested_by=excluded.requested_by,first_blocks=excluded.first_blocks,second_blocks=excluded.second_blocks`,
          [...ids,pair.friends,pair.requested_by,pair.first_blocks,pair.second_blocks],
        );
      } else await client.query("DELETE FROM madevi_line_relationships WHERE first_user=$1 AND second_user=$2",ids);
    }
    await client.query("COMMIT");
  } catch(error) {
    await client.query("ROLLBACK").catch(()=>{});
    throw error;
  } finally {
    client.release();
  }
}
