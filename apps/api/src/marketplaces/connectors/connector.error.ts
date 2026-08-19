export type ConnectorErrorCode = "AUTHORIZATION" | "RATE_LIMIT" | "UNAVAILABLE" | "VALIDATION" | "NOT_CONFIGURED";

export class ConnectorError extends Error {
  constructor(public readonly code: ConnectorErrorCode, message: string, public readonly retryable = false) {
    super(message);
    this.name = "ConnectorError";
  }
}
