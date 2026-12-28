import express from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { storage } from "./storage";
import { cors, securityHeaders } from "./lib/httpSecurity";
import { errorHandler } from "./middleware/errorHandler";
import { ensureCountryCostDefaults } from "./modules/countryCosts";

const app = express();

// One proxy (Replit's) sits in front of the app: req.ip is the address it reports.
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(securityHeaders());

// Reads the trusted-device cookie at login
import cookieParser from 'cookie-parser';
app.use(cookieParser());

app.use(cors);

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      // Never the response body: it carries tokens and personal data.
      log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
    }
  });

  next();
});

(async () => {
  await storage.initializeCountries();

  const server = await registerRoutes(app);

  app.use(errorHandler);

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // Seed the "SDP as employer" business row so admins can hire workers
  // directly under SDP. Best-effort — on a fresh DB with no sdp_internal
  // users yet the throw is expected; the POST /api/workers fallback will
  // lazily retry once a user exists.
  try {
    await storage.ensureSdpOwnedBusiness();
  } catch (err: any) {
    log(`SDP-owned business seed skipped: ${err?.message ?? err}`);
  }

  // Cost Settings: load the seed for every active country that has no cost
  // items yet (first boot, or a country added later). Best-effort — before the
  // table is pushed this only logs.
  try {
    await ensureCountryCostDefaults();
  } catch (err: any) {
    log(`cost items seed skipped: ${err?.message ?? err}`);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || '5000', 10);
  server.listen(port, "0.0.0.0", () => {
    log(`serving on port ${port}`);
  });
})();
