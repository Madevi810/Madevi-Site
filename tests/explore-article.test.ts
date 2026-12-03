import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { editorialMetadata } from "../src/lib/content-metadata.ts";
import { exploreArticleBody, exploreArticleFormat, exploreCategories, explorePublicationIssue, exploreWordCount } from "../src/lib/explore-article.ts";

const pilot = JSON.parse(await readFile(new URL("../database/seeds/explore-fotosintesis.json",import.meta.url),"utf8"));
const article = exploreArticleBody.parse(pilot.body);
const metadata = editorialMetadata.parse(pilot.metadata);

test("the original Explore pilot has a complete article and stable category", () => {
  assert.equal(Object.keys(exploreCategories).length,17);
  assert.equal(exploreCategories.biologis,"Biologis");
  assert.ok(exploreWordCount(article)>=700);
  assert.equal(explorePublicationIssue(article,metadata),undefined);
});

test("short drafts are valid and the publication boundary is 700 content words", () => {
  const sample = {
    format:exploreArticleFormat,
    concept:[Array.from({length:697},()=>"kata").join(" ")],
    purpose:["Peran."],
    examples:["Contoh."],
  };
  assert.equal(exploreArticleBody.safeParse(sample).success,true);
  assert.equal(exploreWordCount(sample),699);
  assert.match(explorePublicationIssue(sample,metadata) ?? "",/700/);
  const complete = {...sample,examples:["Contoh lain."]};
  assert.equal(exploreWordCount(complete),700);
  assert.equal(explorePublicationIssue(complete,metadata),undefined);
});

test("publication checks summary, category, required sections and distinct HTTPS sources", () => {
  assert.match(explorePublicationIssue(article,{...metadata,category:"unknown"}) ?? "",/kategori/);
  assert.match(explorePublicationIssue(article,{...metadata,description:""}) ?? "",/ringkasan/);
  assert.match(explorePublicationIssue({...article,examples:[]},metadata) ?? "",/bagian/);
  const original = metadata.sources![0];
  const duplicates = [original,{...original,url:`${original.url}#part`},metadata.sources![1]];
  assert.match(explorePublicationIssue(article,{...metadata,sources:duplicates}) ?? "",/tiga rujukan/);
  const http = [...metadata.sources!,{title:"Tambahan",url:"http://example.invalid"}];
  assert.match(explorePublicationIssue(article,{...metadata,sources:http}) ?? "",/HTTPS/);
  assert.equal(exploreArticleBody.safeParse({...article,format:"explore.v2"}).success,false);
});
