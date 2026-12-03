import { currentAccount } from "@/lib/access";
import { bodyJson,failure,sameOrigin } from "@/lib/api";
import { apiRoute } from "@/lib/api-response";
import { actOnLineMember,findLineProfile,LineError,lineOverview,saveLineProfile } from "@/lib/line";
import { lineAction,lineHandle,linePilotEnabled,lineProfile } from "@/lib/line-policy";
import { consumeRateLimit } from "@/lib/rate-limit";
import { rateHash } from "@/lib/rate-identity";

const closed=()=>failure("Madevi Line masih tertutup.",404);
const privateHeaders={"Cache-Control":"private, no-store"};
async function handleGET(request:Request) {
  if(!linePilotEnabled())return closed();
  const account=await currentAccount();
  if(!account)return closed();
  const raw=new URL(request.url).searchParams.get("handle");
  if(raw===null) {
    const data=await lineOverview(account.row.id);
    return data?Response.json(data,{headers:privateHeaders}):closed();
  }
  const handle=lineHandle.safeParse(raw);
  if(!handle.success)return failure("Gunakan nama pengguna Line yang valid.",400);
  if(!await consumeRateLimit(`line:lookup:${rateHash(account.row.id)}`,40))return failure("Tunggu sebelum mencari lagi.",429);
  const profile=await findLineProfile(account.row.id,handle.data);
  return profile?Response.json(profile,{headers:privateHeaders}):failure("Profil Line tidak tersedia.",404);
}

async function write(request:Request,method:"PATCH"|"POST") {
  if(!linePilotEnabled())return closed();
  const account=await currentAccount();
  if(!account)return closed();
  if(!sameOrigin(request))return failure("Permintaan ditolak.",403);
  if(!await consumeRateLimit(`line:change:${rateHash(account.row.id)}`,40))return failure("Tunggu sebelum mencoba lagi.",429);
  const data=await bodyJson(request).catch(()=>null);
  try {
    if(method==="PATCH") {
      const input=lineProfile.safeParse(data);
      if(!input.success)return failure("Periksa profil Line.",400);
      await saveLineProfile(account.row.id,input.data);
    } else {
      const input=lineAction.safeParse(data);
      if(!input.success)return failure("Periksa tindakan Line.",400);
      await actOnLineMember(account.row.id,input.data);
    }
    return Response.json({ok:true},{headers:privateHeaders});
  } catch(error) {
    if(error instanceof LineError)return failure(error.message,error.status,error.status===429?86400:undefined);
    throw error;
  }
}
export const GET=apiRoute("/api/line","GET",handleGET);
export const PATCH=apiRoute("/api/line","PATCH",(request:Request)=>write(request,"PATCH"));
export const POST=apiRoute("/api/line","POST",(request:Request)=>write(request,"POST"));
