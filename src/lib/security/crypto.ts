import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function keyFrom(secretHex: string | undefined): Buffer {
  if (!secretHex || !/^[0-9a-f]{64}$/i.test(secretHex)) {
    throw new Error("ENCRYPTION_SECRET must be 64 hex characters (32 bytes).");
  }
  return Buffer.from(secretHex, "hex");
}

/** AES-256-GCM. Output: base64url iv.tag.ciphertext */
export function encrypt(plaintext: string, secretHex = process.env.ENCRYPTION_SECRET): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secretHex), iv);
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64url")).join(".");
}

export function decrypt(payload: string, secretHex = process.env.ENCRYPTION_SECRET): string {
  const parts = payload.split(".");
  if (parts.length !== 3) throw new Error("Malformed encrypted payload.");
  const [iv, tag, body] = parts.map((part) => Buffer.from(part, "base64url")) as [Buffer, Buffer, Buffer];
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(secretHex), iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
