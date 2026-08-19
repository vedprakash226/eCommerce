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

  app.setGlobalPrefix("api/v1", { exclude: ["health/live", "health/ready"] });
  app.useBodyParser("json", { limit: "6mb" });
  app.use(helmet());
  app.enableShutdownHooks();

  app.enableCors({
    origin: webOrigins,
    credentials: true,
    allowedHeaders: ["authorization", "content-type"],
    methods: ["GET", "PUT", "POST", "PATCH", "DELETE", "OPTIONS"]
  });

  const port = config.get<number>("PORT") ?? 4000;
  await app.listen(port);
}

void bootstrap();
