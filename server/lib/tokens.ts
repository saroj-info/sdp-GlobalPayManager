/** Secrets sent by email are stored only as this hash. */
import crypto from "crypto";

export const newToken = (): string => crypto.randomBytes(32).toString("hex");
export const hashToken = (raw: string): string => crypto.createHash("sha256").update(raw).digest("hex");
