import { Injectable } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: { sellerProfileId?: string; userId?: string; action: string; entityType: string; entityId?: string; requestId?: string; metadata?: Record<string, string | number | boolean> }) {
    await this.prisma.auditLog.create({ data: input });
  }
}
