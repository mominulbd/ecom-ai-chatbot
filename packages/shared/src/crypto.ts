/**
 * Server-side crypto (Node only).
 *
 * Envelope encryption for channel tokens and other tenant secrets:
 *   - A random 256-bit data key (DEK) encrypts the plaintext with AES-256-GCM.
 *   - The DEK is wrapped with the master key (KEK = APP_ENCRYPTION_KEY) using AES-256-GCM.
 *   - AAD binds ciphertext to its row/purpose (e.g. "ws:<id>|channel:<id>|page_token"), so a ciphertext
 *     copied into another row fails to decrypt.
 *   - Output is a compact string "v1.<kid>.<base64url(json)>" safe for a text column.
 *   - Rotation: set APP_ENCRYPTION_KEY_PREVIOUS to the old key; decrypt tries the key whose kid matches.
 *     Re-encrypt lazily on write (needsReencrypt()).
 * Never log plaintext or ciphertext.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const VERSION = "v1";

export interface KeyRing {
  current: Buffer;
  previous?: Buffer | undefined;
}

export function keyId(key: Buffer): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 8);
}

export function parseKey(base64: string): Buffer {
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) throw new Error("Encryption key must be 32 bytes (base64)");
  return key;
}

export function createKeyRing(current: string, previous?: string): KeyRing {
  return { current: parseKey(current), previous: previous ? parseKey(previous) : undefined };
}

interface GcmBox {
  iv: string;
  tag: string;
  ct: string;
}

function seal(key: Buffer, plaintext: Buffer, aad?: Buffer): GcmBox {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, key, iv);
  if (aad) cipher.setAAD(aad);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { iv: iv.toString("base64url"), tag: cipher.getAuthTag().toString("base64url"), ct: ct.toString("base64url") };
}

function open(key: Buffer, box: GcmBox, aad?: Buffer): Buffer {
  const decipher = createDecipheriv(ALGO, key, Buffer.from(box.iv, "base64url"));
  if (aad) decipher.setAAD(aad);
  decipher.setAuthTag(Buffer.from(box.tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(box.ct, "base64url")), decipher.final()]);
}

interface Envelope {
  dek: GcmBox;
  data: GcmBox;
}

/** Encrypts a secret. `aad` should identify the owner row + purpose. */
export function encryptSecret(ring: KeyRing, plaintext: string, aad?: string): string {
  const dek = randomBytes(32);
  const aadBuf = aad !== undefined ? Buffer.from(aad, "utf8") : undefined;
  try {
    const envelope: Envelope = {
      dek: seal(ring.current, dek, aadBuf),
      data: seal(dek, Buffer.from(plaintext, "utf8"), aadBuf),
    };
    const payload = Buffer.from(JSON.stringify(envelope), "utf8").toString("base64url");
    return `${VERSION}.${keyId(ring.current)}.${payload}`;
  } finally {
    dek.fill(0);
  }
}

/** Decrypts a value produced by encryptSecret. Throws on tampering, wrong AAD or unknown key. */
export function decryptSecret(ring: KeyRing, value: string, aad?: string): string {
  const [version, kid, payload] = value.split(".");
  if (version !== VERSION || !kid || !payload) throw new Error("Unsupported ciphertext format");
  const key =
    kid === keyId(ring.current) ? ring.current : ring.previous && kid === keyId(ring.previous) ? ring.previous : undefined;
  if (!key) throw new Error(`No encryption key for kid ${kid}`);
  const envelope = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Envelope;
  const aadBuf = aad !== undefined ? Buffer.from(aad, "utf8") : undefined;
  const dek = open(key, envelope.dek, aadBuf);
  try {
    return open(dek, envelope.data, aadBuf).toString("utf8");
  } finally {
    dek.fill(0);
  }
}

/** True when the value was encrypted with a non-current key and should be re-encrypted. */
export function needsReencrypt(ring: KeyRing, value: string): boolean {
  return value.split(".")[1] !== keyId(ring.current);
}

/** Standard AAD for channel tokens. */
export function channelTokenAad(workspaceId: string, channelConnectionId: string, purpose = "access_token"): string {
  return `ws:${workspaceId}|channel:${channelConnectionId}|${purpose}`;
}

/* ----------------------------------- HMAC ----------------------------------- */

export function hmacSha256(secret: string | Buffer, data: string | Buffer, encoding: "hex" | "base64" | "base64url" = "hex"): string {
  return createHmac("sha256", secret).update(data).digest(encoding);
}

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/** Constant-time string compare (returns false on length mismatch without leaking timing on content). */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) {
    // compare against itself to keep timing similar
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

/**
 * Verifies Meta's X-Hub-Signature-256 ("sha256=<hex>") over the RAW request body.
 * Accepts several app secrets (rotation). SHA-1 signatures are rejected.
 */
export function verifyMetaSignature(rawBody: Buffer | string, header: string | undefined | null, secrets: ReadonlyArray<string | undefined>): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  const received = header.slice("sha256=".length);
  for (const secret of secrets) {
    if (!secret) continue;
    if (timingSafeEqualStr(hmacSha256(secret, rawBody, "hex"), received)) return true;
  }
  return false;
}

/**
 * Parses and verifies a Meta `signed_request` (data deletion / deauthorize callbacks).
 * Returns the decoded payload or null when the signature is invalid.
 */
export function parseMetaSignedRequest<T = Record<string, unknown>>(signedRequest: string, appSecret: string): T | null {
  const [encodedSig, payload] = signedRequest.split(".", 2);
  if (!encodedSig || !payload) return null;
  const expected = hmacSha256(appSecret, payload, "base64url");
  if (!timingSafeEqualStr(expected, encodedSig.replace(/=+$/, ""))) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** appsecret_proof for Graph API calls: HMAC-SHA256(access_token, app_secret). */
export function appSecretProof(accessToken: string, appSecret: string): string {
  return hmacSha256(appSecret, accessToken, "hex");
}

export function randomSecret(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}
