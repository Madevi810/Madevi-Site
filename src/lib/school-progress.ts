import "server-only";
import { pool } from "./db";
import { chapterBody, gradeChapter, schoolType } from "./school";

export async function readSchoolProgress(userId:string,slug:string) {
  const {rows:[row]}=await pool.query(
    `SELECT r.revision,p.best_score AS "bestScore",p.attempts
     FROM madevi_content c JOIN madevi_content_revisions r ON r.content_id=c.id AND r.revision=c.published_revision
     LEFT JOIN madevi_school_progress p ON p.content_id=c.id AND p.revision=r.revision AND p.user_id=$3
     WHERE c.space='school' AND c.content_type=$1 AND c.slug=$2 AND c.deleted_at IS NULL AND c.workflow_status<>'archived'`,
    [schoolType,slug,userId],
  );
  return row??null;
}

export async function submitSchoolQuiz(userId:string,slug:string,revision:number,answers:number[]) {
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const {rows:[row]}=await client.query(
      `SELECT c.id,r.revision,r.body
       FROM madevi_content c JOIN madevi_content_revisions r ON r.content_id=c.id AND r.revision=c.published_revision
       WHERE c.space='school' AND c.content_type=$1 AND c.slug=$2 AND c.deleted_at IS NULL AND c.workflow_status<>'archived'
       FOR SHARE OF c`,[schoolType,slug],
    );
    if(!row||row.revision!==revision) {
      await client.query("ROLLBACK");
      return row?{status:409 as const}:{status:404 as const};
    }
    const result=gradeChapter(chapterBody.parse(row.body),answers);
    const {rows:[progress]}=await client.query(
      `INSERT INTO madevi_school_progress(user_id,content_id,revision,best_score)
       VALUES($1,$2,$3,$4)
       ON CONFLICT(user_id,content_id,revision) DO UPDATE SET
       best_score=greatest(madevi_school_progress.best_score,excluded.best_score),
       attempts=madevi_school_progress.attempts+1,updated_at=now()
       RETURNING best_score AS "bestScore",attempts`,[userId,row.id,revision,result.score],
    );
    await client.query("COMMIT");
    return {status:200 as const,result:{...progress,...result,revision}};
  } catch(error) {
    await client.query("ROLLBACK").catch(()=>{});
    throw error;
  } finally {
    client.release();
  }
}
