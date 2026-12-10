import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createKeyRing, decryptSecret, encryptSecret, hmacSha256, needsReencrypt, verifyMetaSignature } from "./crypto.js";

const k1 = randomBytes(32).toString("base64");
const k2 = randomBytes(32).toString("base64");

describe("envelope encryption", () => {
  it("round-trips with AAD and rejects a different AAD", () => {
    const ring = createKeyRing(k1);
    const ct = encryptSecret(ring, "EAAG-page-token", "ws:a|channel:b|access_token");
    expect(decryptSecret(ring, ct, "ws:a|channel:b|access_token")).toBe("EAAG-page-token");
    expect(() => decryptSecret(ring, ct, "ws:x|channel:b|access_token")).toThrow();
  });
  it("decrypts with the previous key during rotation", () => {
    const old = createKeyRing(k1);
    const ct = encryptSecret(old, "secret");
    const rotated = createKeyRing(k2, k1);
    expect(decryptSecret(rotated, ct)).toBe("secret");
    expect(needsReencrypt(rotated, ct)).toBe(true);
  });
});

describe("meta signature", () => {
  it("verifies sha256 signatures against any configured secret", () => {
    const body = Buffer.from('{"object":"page"}');
    const header = `sha256=${hmacSha256("s2", body)}`;
    expect(verifyMetaSignature(body, header, ["s1", "s2"])).toBe(true);
    expect(verifyMetaSignature(body, header, ["s1"])).toBe(false);
    expect(verifyMetaSignature(body, "sha1=abc", ["s2"])).toBe(false);
  });
});
