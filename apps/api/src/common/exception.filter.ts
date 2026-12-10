import { Catch, HttpException, HttpStatus, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import type { ErrorCode, ErrorResponse } from "@ecom/contracts";
import { isAppError, issuesToFields, type Logger } from "@ecom/shared";

const STATUS_TO_CODE: Record<number, ErrorCode> = {
  400: "BAD_REQUEST",
  401: "UNAUTHENTICATED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  410: "GONE",
  412: "PRECONDITION_FAILED",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  422: "VALIDATION_FAILED",
  429: "RATE_LIMITED",
  503: "SERVICE_UNAVAILABLE",
};

/**
 * Serializes every error to the contracts ErrorResponse shape:
 *   { "error": { "code": "NOT_FOUND", "message": "...", "fields"?: {...}, "details"?: {...}, "requestId": "..." } }
 * 5xx errors are logged with stack; messages of unknown errors are not leaked to clients.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly log: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const reply = http.getResponse<FastifyReply>();
    const request = http.getRequest<FastifyRequest>();
    const requestId = request?.ctx?.requestId ?? String(request?.id ?? "");

    let status = HttpStatus.INTERNAL_SERVER_ERROR as number;
    let body: ErrorResponse["error"] = { code: "INTERNAL", message: "Internal server error", requestId };

    if (isAppError(exception)) {
      status = exception.status;
      body = {
        code: exception.code,
        message: exception.message,
        ...(exception.fields ? { fields: exception.fields } : {}),
        ...(exception.details ? { details: exception.details } : {}),
        requestId,
      };
    } else if (exception instanceof ZodError) {
      status = 422;
      body = { code: "VALIDATION_FAILED", message: "Validation failed", fields: issuesToFields(exception.issues), requestId };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      const message = typeof res === "string" ? res : ((res as { message?: unknown }).message ?? exception.message);
      body = {
        code: STATUS_TO_CODE[status] ?? (status >= 500 ? "INTERNAL" : "BAD_REQUEST"),
        message: Array.isArray(message) ? message.join("; ") : String(message),
        requestId,
      };
    } else if (isFastifyError(exception)) {
      status = exception.statusCode ?? 500;
      body = {
        code: STATUS_TO_CODE[status] ?? (status >= 500 ? "INTERNAL" : "BAD_REQUEST"),
        message: status >= 500 ? "Internal server error" : exception.message,
        requestId,
      };
    }

    if (status >= 500) {
      this.log.error({ err: exception, requestId, url: request?.url, method: request?.method }, "request failed");
    } else {
      this.log.debug({ code: body.code, status, url: request?.url }, "request rejected");
    }

    const payload: ErrorResponse = { error: body };
    void reply.status(status).header("content-type", "application/json; charset=utf-8").send(payload);
  }
}

function isFastifyError(e: unknown): e is { statusCode?: number; message: string; code?: string } {
  return typeof e === "object" && e !== null && "statusCode" in e && "message" in e;
}
