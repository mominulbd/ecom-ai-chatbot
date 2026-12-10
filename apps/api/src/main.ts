import "reflect-metadata";
import type { IncomingMessage } from "node:http";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import type { LoggerService } from "@nestjs/common";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import { WORKSPACE_HEADER } from "@ecom/contracts";
import { runWithLogContext, uuidv7, type Logger } from "@ecom/shared";
import { AppModule } from "./app.module.js";
import { getApiEnv, getAppLogger } from "./config/config.module.js";
import { getAuth } from "./auth/auth.module.js";
import { registerAuthRoutes } from "./auth/auth.handler.js";
import { requestContextStorage, type RequestContext } from "./common/request-context.js";

/** Routes Nest's internal logs through pino. */
class PinoNestLogger implements LoggerService {
  constructor(private readonly pino: Logger) {}
  log(message: unknown, context?: string) {
    this.pino.info({ context }, String(message));
  }
  error(message: unknown, trace?: string, context?: string) {
    this.pino.error({ context, trace }, String(message));
  }
  warn(message: unknown, context?: string) {
    this.pino.warn({ context }, String(message));
  }
  debug(message: unknown, context?: string) {
    this.pino.debug({ context }, String(message));
  }
  verbose(message: unknown, context?: string) {
    this.pino.trace({ context }, String(message));
  }
}

async function bootstrap(): Promise<void> {
  const env = getApiEnv();
  const log = getAppLogger();

  const adapter = new FastifyAdapter({
    trustProxy: env.TRUST_PROXY,
    bodyLimit: 2 * 1024 * 1024,
    genReqId: (req: IncomingMessage) => {
      const incoming = req.headers["x-request-id"];
      return typeof incoming === "string" && /^[\w.-]{8,128}$/.test(incoming) ? incoming : uuidv7();
    },
  });
  const app = await NestFactory.create(AppModule, adapter, {
    logger: new PinoNestLogger(log),
    bufferLogs: false,
  });
  const fastify = app.getHttpAdapter().getInstance();

  /* ---------------------------- request context ---------------------------- */
  fastify.decorateRequest("ctx", null as unknown as RequestContext);
  fastify.addHook("onRequest", (req, reply, done) => {
    req.ctx = {
      requestId: String(req.id),
      ip: req.ip ?? null,
      userAgent: (req.headers["user-agent"] as string | undefined) ?? null,
    };
    void reply.header("x-request-id", String(req.id));
    (req as unknown as { startedAt: number }).startedAt = performance.now();
    done();
  });
  // Bind ALS after body parsing so the context survives into guards/handlers.
  fastify.addHook("preHandler", (req, _reply, done) => {
    runWithLogContext({ requestId: req.ctx.requestId }, () => requestContextStorage.run(req.ctx, done));
  });
  fastify.addHook("onResponse", (req, reply, done) => {
    const ms = performance.now() - ((req as unknown as { startedAt?: number }).startedAt ?? performance.now());
    log.info(
      {
        requestId: req.ctx?.requestId,
        method: req.method,
        url: req.url,
        status: reply.statusCode,
        ms: Math.round(ms),
        userId: req.ctx?.user?.id,
        workspaceId: req.ctx?.workspace?.id,
      },
      "request",
    );
    done();
  });

  /* -------------------------------- plugins -------------------------------- */
  await app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "same-site" } });
  await app.register(cookie, { secret: env.BETTER_AUTH_SECRET });
  await app.register(multipart, { limits: { fileSize: env.UPLOAD_MAX_BYTES, files: 1, fields: 20 } });
  // JSON and application/x-www-form-urlencoded (Meta signed_request callbacks) are parsed by the Nest Fastify adapter.

  const origins = [env.APP_URL, env.ADMIN_URL, ...env.CORS_ORIGINS].filter((o): o is string => Boolean(o));
  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["content-type", "authorization", "x-request-id", WORKSPACE_HEADER],
    exposedHeaders: ["x-request-id"],
    maxAge: 600,
  });

  /* ------------------------------ Better Auth ------------------------------ */
  registerAuthRoutes(fastify, getAuth());

  app.setGlobalPrefix("api/v1");
  app.enableShutdownHooks();

  await app.listen({ host: env.API_HOST, port: env.API_PORT });
  log.info({ port: env.API_PORT, env: env.NODE_ENV }, "api listening");
}

bootstrap().catch((err: unknown) => {
  getAppLogger().fatal({ err }, "api failed to start");
  process.exit(1);
});
