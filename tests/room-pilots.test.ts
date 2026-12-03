import assert from "node:assert/strict";
import { test } from "node:test";
import pilot from "../database/seeds/tutorial-cadangan.json" with {type:"json"};
import school from "../database/seeds/school-pecahan.json" with {type:"json"};
import { emptyTutorial,tutorialBody,tutorialPublicationIssue } from "../src/lib/tutorial.ts";
import { lengthConverter } from "../src/lib/unit-converter.ts";
import { chapterBody,chapterIssue,emptyChapter,gradeChapter,publicChapter,publicChapterBody,quizInput } from "../src/lib/school.ts";
import { lineAction,linePilotEnabled } from "../src/lib/line-policy.ts";
import { serviceBrief,serviceChange,servicesPilotEnabled } from "../src/lib/services-policy.ts";
import { currentShopPrice,emptyShopProduct,shopProductBody,shopPublicationIssue } from "../src/lib/shop.ts";

test("tutorial accepts partial drafts and requires a complete publication",()=>{
  assert.ok(tutorialBody.safeParse(emptyTutorial).success);
  assert.match(tutorialPublicationIssue(emptyTutorial,"keterampilan-digital","easy")??"",/Lengkapi/);
  const body=tutorialBody.parse(pilot.body);
  assert.equal(tutorialPublicationIssue(body,pilot.metadata.category,pilot.metadata.difficulty),undefined);
  assert.equal(tutorialBody.safeParse({...body,steps:[body.steps[0],body.steps[0]]}).success,false);
  assert.match(tutorialPublicationIssue({...body,verification:""},pilot.metadata.category,pilot.metadata.difficulty)??"",/verifikasi/);
});

test("length conversions keep exact factors and round only the result",()=>{
  const calculate=(value:string,from:string,to:string)=>lengthConverter.calculate(lengthConverter.input.parse({value,from,to}));
  assert.deepEqual(calculate("1","in","cm"),{value:"2.54",rounded:false});
  assert.deepEqual(calculate(" 2,5 ","ft","mm"),{value:"762",rounded:false});
  assert.deepEqual(calculate("0.000005","mm","cm"),{value:"0.000001",rounded:true});
  assert.equal(calculate("999999999999.999999","km","mm").value,"999999999999999999");
  assert.equal(calculate("1","cm","in").value,"0.393701");
  for(const value of ["","1.000,5","1e9","-1","1000000000000","0.0000001"]) {
    assert.equal(lengthConverter.input.safeParse({value,from:"m",to:"km"}).success,false);
  }
  assert.equal(lengthConverter.input.safeParse({value:"1",from:"kg",to:"m"}).success,false);
});

test("school publishes complete chapters and keeps the grading key out of public data",()=>{
  const chapter=chapterBody.parse(school.body);
  assert.ok(chapterBody.safeParse(emptyChapter).success);
  assert.equal(chapterIssue(chapter),undefined);
  assert.match(chapterIssue({...chapter,summary:""})??"",/500 kata/);
  assert.match(chapterIssue({...chapter,questions:[]})??"",/lima soal/);
  assert.equal(publicChapterBody.safeParse(chapter).success,false);
  assert.ok(publicChapterBody.safeParse(publicChapter(chapter)).success);
  const answers=chapter.questions.map(item=>item.answer);
  assert.equal(gradeChapter(chapter,answers).score,5);
  assert.equal(gradeChapter(chapter,[...answers.slice(0,4),(answers[4]+1)%3]).passed,true);
  assert.equal(quizInput.safeParse({revision:1,answers:[0,1,2,3,4]}).success,false);
});

test("Line can only run against a local test database in dev mode",()=>{
  const local={MADEVI_ENV:"dev",NODE_ENV:"development",MADEVI_LINE_PILOT:"true",
    BETTER_AUTH_URL:"http://127.0.0.1:3000",DATABASE_URL:"postgresql://tester:fixture@127.0.0.1:5432/madevi_ci_test"};
  assert.equal(linePilotEnabled(local),true);
  for(const overrides of [
    {MADEVI_LINE_PILOT:"false"},{MADEVI_ENV:"staging"},{NODE_ENV:"production"},{TRUST_PROXY_HEADERS:"true"},
    {BETTER_AUTH_URL:"https://madevi.example"},{DATABASE_URL:"postgresql://tester@db.example/madevi_ci_test"},
    {DATABASE_URL:"postgresql://tester@localhost/madevi"},{DATABASE_URL:local.DATABASE_URL+"?host=db.example"},
  ])assert.equal(linePilotEnabled({...local,...overrides}),false);
  assert.equal(lineAction.safeParse({action:"report",handle:"line-alfa",message:"Laporan sintetis."}).success,false);
  assert.equal(lineAction.safeParse({action:"request",handle:"line-alfa",userId:"someone-else"}).success,false);
});

test("Services opens only on an isolated local dev database and validates quoted rupiah",()=>{
  const local={MADEVI_ENV:"dev",NODE_ENV:"development",MADEVI_SERVICES_PILOT:"true",
    BETTER_AUTH_URL:"http://127.0.0.1:3000",DATABASE_URL:"postgresql://tester:fixture@127.0.0.1:5432/madevi_ci_services"};
  assert.equal(servicesPilotEnabled(local),true);
  for(const override of [
    {MADEVI_SERVICES_PILOT:"false"}, {MADEVI_ENV:"staging"}, {NODE_ENV:"production"},
    {BETTER_AUTH_URL:"https://madevi.example"}, {DATABASE_URL:local.DATABASE_URL.replace("madevi_ci_services","madevi")},
    {TRUST_PROXY_HEADERS:"true"}, {DATABASE_URL:local.DATABASE_URL+"?host=db.example"},
  ])assert.equal(servicesPilotEnabled({...local,...override}),false);
  const quote={expectedVersion:3,action:"quote",scope:"Logo untuk kebutuhan digital dan pratinjau klien."};
  for(const amount of [0,-500000,450000.5,1_000_000_001,"500000"]) {
    assert.equal(serviceChange.safeParse({...quote,amount}).success,false);
  }
  assert.equal(serviceChange.safeParse({...quote,amount:500000}).success,true);
  assert.equal(serviceBrief.safeParse({id:"09953ed4-5903-47d4-a755-685ec0ed73f1",brief:"Singkat"}).success,false);
});

test("Shop accepts incomplete drafts and gates publication on a safe link and permitted cover",()=>{
  const image="01153ed4-5903-47d4-a755-685ec0ed73f1";
  const now=new Date("2026-12-03T08:00:00Z");
  const draft=shopProductBody.parse(emptyShopProduct);
  assert.match(shopPublicationIssue(draft,"produk-edukasi",[],now)??"",/Lengkapi deskripsi/);
  for(const link of ["bukan tautan","https://","https:\\example.invalid","javascript:alert(1)","http://example.invalid",
    "https://user:pass@example.invalid","https://localhost/produk","https://example.invalid:9888"]) {
    assert.equal(shopProductBody.safeParse({...draft,link}).success,false);
  }
  const product=shopProductBody.parse({...draft,link:"https://toko.example.invalid/produk?ref=madevi%2Btest",
    description:"Produk sintetis untuk uji.",merchant:"Toko Uji",imageAlt:"Bentuk sintetis",imageCredit:"Dibuat Madevi",
    imagePermitted:true,priceIdr:45000,checkedOn:"2026-12-03"});
  assert.equal(shopPublicationIssue(product,"peralatan-belajar",[image],now),undefined);
  assert.match(shopPublicationIssue({...product,imagePermitted:false},"peralatan-belajar",[image],now)??"",/izin/);
  assert.match(shopPublicationIssue({...product,checkedOn:"2026-12-04"},"peralatan-belajar",[image],now)??"",/tanggal/);
  assert.equal(currentShopPrice(product,new Date("2026-12-09T16:59:59Z")),45000);
  assert.equal(currentShopPrice(product,new Date("2026-12-09T17:00:00Z")),null);
  assert.equal(currentShopPrice({...product,checkedOn:"2026-12-04"},now),null);
});
