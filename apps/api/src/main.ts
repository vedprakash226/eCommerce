import { ConfigService } from "@nestjs/config";
import "./instrument";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import helmet from "helmet";
import "reflect-metadata";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  const config = app.get(ConfigService);
  const webOrigins = (config.get<string>("WEB_ORIGIN") ?? "http://localhost:3000").split(",").map((origin) => origin.trim());
  const trustProxyHops = config.get<number>("TRUST_PROXY_HOPS") ?? 0;

  app.setGlobalPrefix("api/v1", { exclude: ["health/live", "health/ready"] });
  if (trustProxyHops > 0) app.set("trust proxy", trustProxyHops);
  app.useBodyParser("json", { limit: "256kb" });
  app.use(helmet());
  app.enableShutdownHooks();

  app.enableCors({
    origin: webOrigins,
    credentials: true,
    allowedHeaders: ["authorization", "content-type", "x-request-id"],
    exposedHeaders: ["x-request-id", "retry-after", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset"],
    methods: ["GET", "PUT", "POST", "PATCH", "DELETE", "OPTIONS"]
  });

  const port = config.get<number>("PORT") ?? 4000;
  await app.listen(port);
}

void bootstrap();
