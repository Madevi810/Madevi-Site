import { readEditorialRequest } from "@/lib/editorial-request";
import { apiRoute } from "@/lib/api-response";
import { NextResponse } from "next/server";
import { currentPrincipal } from "@/lib/access";
import { contentInput,failure,parseQuery,sameOrigin } from "@/lib/api";
import { ContentError,createContent,listContent } from "@/lib/content";
export const dynamic="force-dynamic";
async function handleGET(request:Request){const a=await currentPrincipal("content.readAny")||await currentPrincipal("content.readOwn");if(!a)return failure("Tidak diizinkan",403);const q=parseQuery(request.url);if(!q.success)return failure("Parameter tidak valid",400);try{return NextResponse.json(await listContent(q.data,{id:a.row.id,role:a.row.madeviRole}),{headers:{"Cache-Control":"no-store"}})}catch{return failure("Data belum tersedia",503)}}
async function handlePOST(request:Request) {
  const actor=await currentPrincipal("content.create");
  if (!actor) return failure("Tidak diizinkan",403);
  if (!sameOrigin(request)) return failure("Asal permintaan tidak valid",403);
  const input=await readEditorialRequest(request,contentInput,"Data konten tidak valid",true);
  if (input instanceof Response) return input;
  try {
    return NextResponse.json(await createContent({id:actor.row.id,role:actor.row.madeviRole},input),{status:201});
  } catch (error) {
    if (error instanceof ContentError) return failure(error.message,error.status);
    throw error;
  }
}

export const GET=apiRoute("/api/admin/content", "GET", handleGET);
export const POST=apiRoute("/api/admin/content", "POST", handlePOST);
