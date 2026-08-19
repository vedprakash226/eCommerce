import { Injectable, NotImplementedException } from "@nestjs/common";
import type { MarketplaceCode } from "@ecommerce/shared";
import { AmazonConnector } from "./amazon/amazon.connector";
import type { MarketplaceConnector } from "./connectors/connector.types";

@Injectable()
export class ConnectorRegistryService {
  constructor(private readonly amazon: AmazonConnector) {}

  get(code: MarketplaceCode): MarketplaceConnector {
    if (code === "AMAZON") return this.amazon;
    throw new NotImplementedException(`${code} uses report import in this MVP`);
  }
}
