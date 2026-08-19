import * as Sentry from "@sentry/nestjs";

const dsn = process.env.SENTRY_DSN;

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  sendDefaultPii: false,
  // Keep performance tracing off until transaction/span attributes have an audited scrubber.
  tracesSampleRate: 0,
  beforeSend(event) {
    if (event.request) {
      if (event.request.url) event.request.url = event.request.url.split("?", 1)[0];
      delete event.request.query_string;
      delete event.request.data;
      delete event.request.cookies;
      if (event.request.headers) {
        delete event.request.headers.authorization;
        delete event.request.headers.cookie;
        delete event.request.headers["x-razorpay-signature"];
      }
    }
    event.user = undefined;
    return event;
  }
});
