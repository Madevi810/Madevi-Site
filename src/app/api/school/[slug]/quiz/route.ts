import { currentAccount } from "@/lib/access";
import { bodyJson,failure,sameOrigin,slug as contentSlug } from "@/lib/api";
import { apiRoute } from "@/lib/api-response";
import { readSchoolProgress,submitSchoolQuiz } from "@/lib/school-progress";
import { quizInput } from "@/lib/school";
import { consumeRateLimit } from "@/lib/rate-limit";
import { rateHash } from "@/lib/rate-identity";

type Context={params:Promise<{slug:string}>};
const cache={"Cache-Control":"private, no-store"};

async function getProgress(_request:Request,{params}:Context) {
  const {slug}=await params;
  if(!contentSlug.safeParse(slug).success)return failure("Bab tidak ditemukan.",404);
  const account=await currentAccount();
  if(!account)return failure("Masuk untuk melihat progres.",401);
  const current=await readSchoolProgress(account.row.id,slug);
  return current?Response.json(current,{headers:cache}):failure("Bab tidak ditemukan.",404);
}
async function takeQuiz(request:Request,{params}:Context) {
  if(!sameOrigin(request))return failure("Permintaan ditolak.",403);
  const {slug}=await params;
  if(!contentSlug.safeParse(slug).success)return failure("Bab tidak ditemukan.",404);
  const account=await currentAccount();
  if(!account)return failure("Masuk untuk mengirim latihan.",401);
  const input=quizInput.safeParse(await bodyJson(request).catch(()=>null));
  if(!input.success)return failure("Jawab lima soal dengan pilihan yang tersedia.",400);
  if(!await consumeRateLimit(`school:${rateHash(account.row.id)}`,20))return failure("Tunggu sebelum mencoba latihan lagi.",429);
  const outcome=await submitSchoolQuiz(account.row.id,slug,input.data.revision,input.data.answers);
  if(outcome.status===404)return failure("Bab tidak ditemukan.",404);
  if(outcome.status===409)return failure("Latihan sudah berubah. Muat ulang bab ini.",409);
  return Response.json(outcome.result,{headers:cache});
}

export const GET=apiRoute("/api/school/[slug]/quiz","GET",getProgress);
export const POST=apiRoute("/api/school/[slug]/quiz","POST",takeQuiz);
