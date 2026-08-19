import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { Public } from "./auth/public.decorator";
import { PrismaService } from "./common/prisma.service";

@Controller("health")
@Public()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("live")
  getLiveness() {
    return { ok: true, service: "api" };
  }

  @Get("ready")
  async getReadiness() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { ok: true, service: "api", database: "ready" };
    } catch {
      throw new ServiceUnavailableException("Database is unavailable");
    }
  }
}
