/** CORS, security headers and the last error handler. Mounted first / last in server/index.ts. */
import type { ErrorRequestHandler, RequestHandler } from "express";
import helmet from "helmet";

/** Sites that may call the API from a browser. The app itself is same-origin and needs no entry. */
export function allowedOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const origins = new Set<string>();
  const add = (value: string) => {
    try {
      origins.add(new URL(value).origin);
    } catch {
      console.warn(`Ignoring invalid origin in FRONTEND_URL / REPLIT_DOMAINS: ${value}`);
    }
  };
  if (env.FRONTEND_URL) add(env.FRONTEND_URL);
  for (const domain of (env.REPLIT_DOMAINS ?? "").split(",")) {
    if (domain.trim()) add(`https://${domain.trim()}`);
  }
  return origins;
}

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function isOriginAllowed(origin: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return allowedOrigins(env).has(origin) || (env.NODE_ENV !== "production" && LOCAL_ORIGIN.test(origin));
}

/** Unknown origins get no CORS headers at all, so the browser blocks them. */
export const cors: RequestHandler = (req, res, next) => {
  const origin = req.headers.origin;
  res.vary("Origin");
  if (origin && isOriginAllowed(origin)) {
    res.header("Access-Control-Allow-Origin", origin);
    res.header("Access-Control-Allow-Credentials", "true");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
};

const STORAGE = "https://storage.googleapis.com"; // presigned uploads and document previews

/**
 * The content policy is enforced on the production build only: Vite's dev server needs inline
 * scripts. Stripe's hosts are the ones its docs list for Elements.
 */
export function securityHeaders(production: boolean = process.env.NODE_ENV === "production"): RequestHandler {
  return helmet({
    contentSecurityPolicy: production
      ? {
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            baseUri: ["'self'"],
            objectSrc: ["'none'"],
            formAction: ["'self'"],
            frameAncestors: ["'self'"],
            scriptSrc: ["'self'", "https://js.stripe.com", "https://*.js.stripe.com"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
            fontSrc: ["'self'", "data:", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
            imgSrc: ["'self'", "data:", "blob:", STORAGE, "https://*.stripe.com"],
            mediaSrc: ["'self'", "blob:"],
            connectSrc: ["'self'", STORAGE, "https://api.stripe.com"],
            frameSrc: ["'self'", "blob:", STORAGE, "https://js.stripe.com", "https://*.js.stripe.com", "https://hooks.stripe.com"],
            workerSrc: ["'self'", "blob:"],
          },
        }
      : false,
    strictTransportSecurity: production ? { maxAge: 15552000, includeSubDomains: false } : false,
    frameguard: { action: "sameorigin" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" }, // links carry tokens in their path
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }, // Stripe and print windows
    crossOriginResourcePolicy: { policy: "cross-origin" }, // logos are shown in emails
  });
}

/** Details go to the log. The client sees a message only for its own bad requests (4xx). */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  const status = Number(err?.status ?? err?.statusCode) || 500;
  if (status >= 500) console.error(`Unhandled error on ${req.method} ${req.path}:`, err?.stack ?? String(err));
  if (res.headersSent) return next(err);
  res.status(status).json({ message: status < 500 && err?.expose !== false ? err.message : "Internal Server Error" });
};
