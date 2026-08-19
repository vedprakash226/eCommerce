import { BadRequestException } from "@nestjs/common";

type CursorValue = { date: string; id: string };

export function encodeCursor(value: { date: Date; id: string }): string {
  return Buffer.from(JSON.stringify({ date: value.date.toISOString(), id: value.id })).toString("base64url");
}

export function decodeCursor(value?: string): CursorValue | undefined {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as CursorValue;
    if (!parsed.id || Number.isNaN(new Date(parsed.date).valueOf())) throw new Error();
    return parsed;
  } catch {
    throw new BadRequestException("Pagination cursor is invalid");
  }
}
