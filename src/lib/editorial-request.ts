import type { z } from "zod";
import { bodyJson, failure } from "./api";
import { editorialLimits, editorialSizeIssue, measureEditorial } from "./editorial-size";

export async function readEditorialRequest<Schema extends z.ZodType>(
  request: Request, schema: Schema, invalidMessage: string, draft = false,
): Promise<z.output<Schema> | Response> {
  let raw: unknown;
  try {
    raw = await bodyJson(request, draft ? editorialLimits.bytes : undefined);
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_TOO_LARGE") {
      return failure(draft ? "Permintaan konten melewati batas 64.000 byte UTF-8." : "Permintaan melewati batas 32.000 byte UTF-8.", 413);
    }
    return failure("JSON permintaan tidak valid.", 400);
  }
  if (draft) {
    const issue = editorialSizeIssue(measureEditorial(raw));
    if (issue) return failure(issue, 400);
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : failure(invalidMessage, 400);
}
