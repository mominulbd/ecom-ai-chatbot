import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { AppError, channelTokenAad, decryptSecret, encryptSecret, randomSecret, type ApiEnv, type KeyRing } from "@ecom/shared";
import { API_ENV, KEY_RING } from "../../config/config.module.js";
import { REDIS } from "../../redis/redis.module.js";

export type OAuthKind = "facebook" | "instagram";

export interface OAuthState {
  kind: OAuthKind;
  workspaceId: string;
  userId: string;
  returnTo: string;
  createdAt: string;
}

/** Server-side handle for the Facebook page picker. Tokens never leave the server. */
export interface FacebookConnectSession {
  workspaceId: string;
  userId: string;
  metaUserId: string;
  grantedScopes: string[];
  pages: Array<{
    id: string;
    name: string;
    category: string | null;
    pictureUrl: string | null;
    accessToken: string | null;
    tasks: string[];
    instagram: { igUserId: string; username: string } | null;
  }>;
}

const STATE_TTL_SEC = 10 * 60;
const SESSION_TTL_SEC = 30 * 60;

/**
 * OAuth `state` (CSRF + tenant binding) and the encrypted Facebook connect session, both in Redis.
 * The connect session is envelope-encrypted with AAD bound to its id, so a leaked Redis dump exposes nothing.
 */
@Injectable()
export class ConnectStateStore {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(KEY_RING) private readonly keys: KeyRing,
  ) {}

  private key(kind: string, id: string): string {
    return `${this.env.REDIS_PREFIX}:channels:${kind}:${id}`;
  }

  async createState(s: Omit<OAuthState, "createdAt">): Promise<string> {
    const state = randomSecret(24);
    const value: OAuthState = { ...s, createdAt: new Date().toISOString() };
    await this.redis.set(this.key("oauth", state), JSON.stringify(value), "EX", STATE_TTL_SEC);
    return state;
  }

  /** One-time use: returns and deletes the state. Validates kind + workspace + user. */
  async consumeState(state: string, expect: { kind: OAuthKind; workspaceId: string; userId: string }): Promise<OAuthState> {
    if (!/^[\w-]{16,128}$/.test(state)) throw AppError.badRequest("Invalid OAuth state");
    const raw = await this.redis.getdel(this.key("oauth", state));
    if (!raw) throw new AppError("GONE", "The connection request expired. Please start again.");
    const s = JSON.parse(raw) as OAuthState;
    if (s.kind !== expect.kind || s.workspaceId !== expect.workspaceId || s.userId !== expect.userId) {
      throw AppError.forbidden("OAuth state does not belong to this workspace or user");
    }
    return s;
  }

  async saveFacebookSession(session: FacebookConnectSession): Promise<string> {
    const id = randomSecret(24);
    const sealed = encryptSecret(this.keys, JSON.stringify(session), this.aad(id));
    await this.redis.set(this.key("connect", id), sealed, "EX", SESSION_TTL_SEC);
    return id;
  }

  async loadFacebookSession(id: string, expect: { workspaceId: string; userId: string }): Promise<FacebookConnectSession> {
    if (!/^[\w-]{16,128}$/.test(id)) throw AppError.badRequest("Invalid connect session");
    const sealed = await this.redis.get(this.key("connect", id));
    if (!sealed) throw new AppError("GONE", "The Facebook session expired. Please connect again.");
    const session = JSON.parse(decryptSecret(this.keys, sealed, this.aad(id))) as FacebookConnectSession;
    if (session.workspaceId !== expect.workspaceId || session.userId !== expect.userId) {
      throw AppError.forbidden("Connect session does not belong to this workspace or user");
    }
    return session;
  }

  async deleteFacebookSession(id: string): Promise<void> {
    await this.redis.del(this.key("connect", id));
  }

  private aad(id: string): string {
    return channelTokenAad("connect-session", id, "facebook_user_token");
  }
}
