import { ArgumentsHost, Catch, HttpException, HttpStatus, Logger, type ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { ZodError } from "zod";
import * as Sentry from "@sentry/nestjs";

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<AuthenticatedRequest>();
    const response = context.getResponse<Response>();
    const status = exception instanceof HttpException
      ? exception.getStatus()
      : exception instanceof ZodError
        ? HttpStatus.BAD_REQUEST
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload = exception instanceof HttpException
      ? exception.getResponse()
      : exception instanceof ZodError
        ? {
            message: "Invalid request",
            issues: exception.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))
          }
        : null;
    const fieldErrors = this.fieldErrors(payload);
    const path = safeRequestPath(request.originalUrl);
    const log = JSON.stringify({ requestId: request.requestId, method: request.method, path, status, error: exception instanceof Error ? exception.name : "UnknownError" });
    if (status >= 500) {
      this.logger.error(log);
      Sentry.withScope((scope) => {
        scope.setTag("request_id", request.requestId ?? "unknown");
        scope.setContext("request", { method: request.method, path });
        Sentry.captureException(exception);
      });
    }
    else this.logger.warn(log);
    response.status(status).json({
      error: {
        code: this.codeFor(status, payload),
        message: this.safeMessage(payload, status),
        requestId: request.requestId,
        ...(fieldErrors ? { fieldErrors } : {})
      }
    });
  }

  private safeMessage(payload: string | object | null, status: number): string {
    if (status >= 500) return "An unexpected error occurred";
    if (typeof payload === "string") return payload;
    if (payload && "message" in payload && typeof (payload as { message: unknown }).message === "string") {
      return (payload as { message: string }).message;
    }
    return "Request failed";
  }

  private fieldErrors(payload: string | object | null): Record<string, string[]> | null {
    if (!payload || typeof payload === "string" || !("issues" in payload)) return null;
    const issues = (payload as { issues?: Array<{ path: string; message: string }> }).issues;
    if (!issues) return null;
    return issues.reduce<Record<string, string[]>>((errors, issue) => {
      errors[issue.path || "request"] = [...(errors[issue.path || "request"] ?? []), issue.message];
      return errors;
    }, {});
  }

  private codeFor(status: number, payload: string | object | null) {
    if (payload && typeof payload === "object" && "code" in payload && typeof (payload as { code: unknown }).code === "string") {
      return (payload as { code: string }).code;
    }
    if (status === 400) return "validation_error";
    if (status === 401) return "unauthorized";
    if (status === 403) return "forbidden";
    if (status === 404) return "not_found";
    if (status === 402) return "subscription_required";
    if (status === 409) return "conflict";
    if (status === 412) return "profile_incomplete";
    if (status === 429) return "rate_limit_exceeded";
    if (status === 503) return "service_unavailable";
    return status >= 500 ? "internal_error" : "request_failed";
  }
}

export function safeRequestPath(originalUrl: string | undefined): string {
  return (originalUrl ?? "/").split("?", 1)[0] || "/";
}
