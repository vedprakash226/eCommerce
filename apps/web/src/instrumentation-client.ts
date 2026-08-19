import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  sendDefaultPii: false,
  tracesSampleRate: 0,
  beforeSend(event) {
    if (event.request?.headers) {
      delete event.request.headers.authorization;
      delete event.request.headers.cookie;
    }
    if (event.request?.url) event.request.url = event.request.url.split("?", 1)[0];
    if (event.request) delete event.request.query_string;
    event.user = undefined;
    return event;
  }
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
