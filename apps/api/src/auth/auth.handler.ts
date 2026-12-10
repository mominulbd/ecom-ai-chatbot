import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { AUTH_BASE_PATH } from "@ecom/contracts";
import type { Auth } from "./auth.js";

/**
 * Mounts Better Auth at /api/auth/* on the raw Fastify instance (outside Nest's /api/v1 prefix).
 * Runs in an encapsulated plugin whose body parser keeps the raw bytes, so Better Auth sees the exact body.
 */
export function registerAuthRoutes(fastify: FastifyInstance, auth: Auth): void {
  void fastify.register(async (instance) => {
    instance.removeAllContentTypeParsers();
    instance.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => done(null, body));

    instance.route({
      method: ["GET", "POST"],
      url: `${AUTH_BASE_PATH}/*`,
      handler: async (request: FastifyRequest, reply: FastifyReply) => {
        // Workspaces, members and invitations are managed only through /api/v1 (team/workspaces modules), which
        // enforce the role rules and write audit logs. Better Auth's own organization HTTP endpoints would bypass
        // both, so they are not exposed (server-side auth.api calls are unaffected).
        if (isBlockedAuthPath(request.url)) {
          return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Not found" } });
        }
        const proto = (request.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim() ?? request.protocol;
        const host = (request.headers["x-forwarded-host"] as string | undefined) ?? request.headers.host ?? "localhost";
        const url = new URL(request.url, `${proto}://${host}`);
        const body = request.body instanceof Buffer && request.body.length > 0 ? new Uint8Array(request.body) : undefined;

        const response = await auth.handler(
          new Request(url, {
            method: request.method,
            headers: fromNodeHeaders(request.headers),
            ...(body && request.method !== "GET" ? { body } : {}),
          }),
        );

        reply.status(response.status);
        const cookies = response.headers.getSetCookie();
        response.headers.forEach((value, key) => {
          if (key.toLowerCase() !== "set-cookie") void reply.header(key, value);
        });
        if (cookies.length) void reply.header("set-cookie", cookies);
        const text = response.body ? await response.text() : null;
        return reply.send(text);
      },
    });
  });
}

/** Better Auth endpoints that must not be reachable over HTTP. */
export function isBlockedAuthPath(rawUrl: string): boolean {
  const path = rawUrl.split("?")[0] ?? "";
  return path.startsWith(`${AUTH_BASE_PATH}/organization/`) || path === `${AUTH_BASE_PATH}/organization`;
}
