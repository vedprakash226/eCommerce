import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { ThrottlerException } from "@nestjs/throttler";
import type { Request } from "express";

type Bucket = { count: number; resetsAt: number };

@Injectable()
export class IpAbuseGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();
  private readonly limit = 10_000;
  private readonly windowMs = 60_000;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    const key = request.ip ?? request.socket?.remoteAddress ?? "unknown";
    const existing = this.buckets.get(key);
    const bucket = !existing || existing.resetsAt <= now ? { count: 0, resetsAt: now + this.windowMs } : existing;
    bucket.count += 1;
    this.buckets.set(key, bucket);
    if (this.buckets.size > 10_000) this.removeExpired(now);
    if (bucket.count > this.limit) throw new ThrottlerException();
    return true;
  }

  private removeExpired(now: number) {
    for (const [key, bucket] of this.buckets) if (bucket.resetsAt <= now) this.buckets.delete(key);
    if (this.buckets.size > 20_000) this.buckets.clear();
  }
}
