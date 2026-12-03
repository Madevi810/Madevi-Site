export const editorialLimits = {
  body: 32_000,
  metadata: 20_000,
  bytes: 64_000,
} as const;

const encoder = new TextEncoder();
const jsonLength = (value: unknown) => (JSON.stringify(value) ?? "").length;

export function measureEditorial(payload: unknown) {
  const values = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const serialized = JSON.stringify(payload) ?? "";
  return {
    serialized,
    body: jsonLength(values.body),
    metadata: jsonLength(values.metadata),
    bytes: encoder.encode(serialized).length,
  };
}

export function editorialSizeIssue(size: ReturnType<typeof measureEditorial>) {
  if (size.body > editorialLimits.body) return "Isi konten melewati batas 32.000 karakter JSON.";
  if (size.metadata > editorialLimits.metadata) return "Metadata melewati batas 20.000 karakter JSON.";
  if (size.bytes > editorialLimits.bytes) return "Permintaan konten melewati batas 64.000 byte UTF-8.";
}
