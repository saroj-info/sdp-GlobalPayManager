/**
 * Encryption of TOTP secrets. New values use AES-256-GCM (`v2:<iv>:<tag>:<data>`), which
 * detects tampering. Older AES-256-CBC values (`<iv>:<data>`) stay readable.
 */
import crypto from "crypto";

export function createTotpCipher(secret: string) {
  const legacyKey = Buffer.from(secret, "utf8").subarray(0, 32);
  const key = Buffer.from(crypto.hkdfSync("sha256", secret, "", "sdp-totp-v2", 32));

  return {
    encrypt(text: string): string {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
      const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
      return ["v2", iv.toString("hex"), cipher.getAuthTag().toString("hex"), data.toString("hex")].join(":");
    },
    decrypt(value: string): string {
      const parts = value.split(":");
      if (parts[0] === "v2") {
        const [, iv, tag, data] = parts;
        const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "hex"), { authTagLength: 16 });
        decipher.setAuthTag(Buffer.from(tag, "hex"));
        return Buffer.concat([decipher.update(Buffer.from(data, "hex")), decipher.final()]).toString("utf8");
      }
      const decipher = crypto.createDecipheriv("aes-256-cbc", legacyKey, Buffer.from(parts[0], "hex"));
      return decipher.update(parts[1], "hex", "utf8") + decipher.final("utf8");
    },
  };
}
