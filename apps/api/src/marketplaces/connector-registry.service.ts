import { Injectable } from "@nestjs/common";
import type { MarketplaceCode } from "@ecommerce/shared";
import type { MarketplaceConnector } from "./connectors/connector.types";
import { FlipkartConnector } from "./flipkart/flipkart.connector";
import { MeeshoConnector } from "./meesho/meesho.connector";

@Injectable()
export class ConnectorRegistryService {
  constructor(private readonly flipkart: FlipkartConnector, private readonly meesho: MeeshoConnector) {}

  get(code: MarketplaceCode): MarketplaceConnector {
    return code === "FLIPKART" ? this.flipkart : this.meesho;
  }
}
