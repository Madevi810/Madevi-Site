import { readEditorialRequest } from "@/lib/editorial-request";
import { apiRoute } from "@/lib/api-response";
import { NextResponse } from "next/server";
import { z } from "zod";
import { currentPrincipal } from "@/lib/access";
import { failure,revisionInput,sameOrigin,transitionInput } from "@/lib/api";
import { ContentError,getContent,reviseContent,transitionContent } from "@/lib/content";
async function actor(){return await currentPrincipal("content.editAny")||await currentPrincipal("content.editOwn")||await currentPrincipal("content.review")||await currentPrincipal("content.publish")||await currentPrincipal("content.moderate")}
async function handleGET(request:Request,{params}:{params:Promise<{id:string}>}){const a=await currentPrincipal("content.readAny")||await currentPrincipal("content.readOwn");if(!a)return failure("Tidak diizinkan",403);const {id}=await params;const q=new URL(request.url).searchParams.get("revision");if(!z.uuid().safeParse(id).success||q!==null&&!/^[1-9]\d{0,8}$/.test(q))return failure("Parameter tidak valid",400);try{return NextResponse.json(await getContent({id:a.row.id,role:a.row.madeviRole},id,q?Number(q):undefined),{headers:{"Cache-Control":"no-store"}})}catch(e){return e instanceof ContentError?failure(e.message,e.status):failure("Data belum tersedia",503)}}
async function handlePATCH(request:Request,{params}:{params:Promise<{id:string}>}) {
  const a=await actor();
  if (!a) return failure("Tidak diizinkan",403);
  if (!sameOrigin(request)) return failure("Asal permintaan tidak valid",403);
  const {id}=await params;
  if (!z.uuid().safeParse(id).success) return failure("ID tidak valid",400);
  const input=await readEditorialRequest(request,revisionInput,"Data revisi tidak valid",true);
  if (input instanceof Response) return input;
  try {
    return NextResponse.json(await reviseContent({id:a.row.id,role:a.row.madeviRole},id,input));
  } catch (error) {
    if (error instanceof ContentError) return failure(error.message,error.status);
    throw error;
  }
}

async function handlePOST(request:Request,{params}:{params:Promise<{id:string}>}) {
  const a=await actor();
  if (!a) return failure("Tidak diizinkan",403);
  if (!sameOrigin(request)) return failure("Asal permintaan tidak valid",403);
  const {id}=await params;
  if (!z.uuid().safeParse(id).success) return failure("ID tidak valid",400);
  const input=await readEditorialRequest(request,transitionInput,"Transisi tidak valid");
  if (input instanceof Response) return input;
  try {
    return NextResponse.json(await transitionContent({id:a.row.id,role:a.row.madeviRole},id,input));
  } catch (error) {
    if (error instanceof ContentError) return failure(error.message,error.status);
    throw error;
  }
}

async function handleDELETE(request:Request,{params}:{params:Promise<{id:string}>}) {
  const a=await currentPrincipal("content.moderate");
  if (!a) return failure("Tidak diizinkan",403);
  if (!sameOrigin(request)) return failure("Asal permintaan tidak valid",403);
  const {id}=await params;
  if (!z.uuid().safeParse(id).success) return failure("ID tidak valid",400);
  const input=await readEditorialRequest(request,z.object({expectedRevision:z.number().int().min(1)}).strict(),"Data tidak valid");
  if (input instanceof Response) return input;
  try {
    return NextResponse.json(await transitionContent({id:a.row.id,role:a.row.madeviRole},id,{action:"archive",expectedRevision:input.expectedRevision}));
  } catch (error) {
    if (error instanceof ContentError) return failure(error.message,error.status);
    throw error;
  }
}

export const GET=apiRoute("/api/admin/content/[id]", "GET", handleGET);
export const PATCH=apiRoute("/api/admin/content/[id]", "PATCH", handlePATCH);
export const POST=apiRoute("/api/admin/content/[id]", "POST", handlePOST);
export const DELETE=apiRoute("/api/admin/content/[id]", "DELETE", handleDELETE);
