import { Injectable, type NestMiddleware } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { NextFunction, Response } from "express";
import type { AuthenticatedRequest } from "../auth/auth.types";

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(request: AuthenticatedRequest, response: Response, next: NextFunction) {
    const incoming = request.headers["x-request-id"];
    request.requestId = typeof incoming === "string" && incoming.length <= 100 ? incoming : randomUUID();
    response.setHeader("x-request-id", request.requestId);
    next();
  }
}
