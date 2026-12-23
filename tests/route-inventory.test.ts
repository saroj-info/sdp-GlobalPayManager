/**
 * The list of API routes: method, path, access checks and order.
 *
 * Express uses the first route that matches, so a missing, added or reordered
 * route can change behaviour without any type error. After an intended change,
 * update the stored list with:
 *   UPDATE_ROUTES=1 node --env-file-if-exists=.env --import tsx --test tests/route-inventory.test.ts
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

delete process.env.USE_LOCAL_OBJECT_STORAGE; // its routes exist only on a developer's machine
process.env.DATABASE_URL ||= "postgresql://unused:unused@127.0.0.1:1/unused";
process.env.TOTP_ENCRYPTION_KEY ||= "route-inventory-test-key-0123456789abcdef";

// The rate limiter's clean-up timer must not keep the test process alive.
const startTimer = globalThis.setInterval;
globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => startTimer(...args).unref()) as typeof setInterval;

const LIST = path.join(import.meta.dirname, "route-inventory.txt");
const METHODS = ["get", "post", "put", "patch", "delete", "use"] as const;

async function collectRoutes(): Promise<string[]> {
  const { registerRoutes } = await import("../server/routes");
  const routes: string[] = [];
  const app: any = () => {};
  for (const method of METHODS) {
    app[method] = (url: unknown, ...handlers: any[]) => {
      const checks = handlers.flat().slice(0, -1).map((h) => h.name || "anonymous");
      routes.push([method.toUpperCase(), url, ...checks].join("  "));
      return app;
    };
  }
  await registerRoutes(app);
  return routes;
}

/** Two paths overlap when some URL matches both, so their order matters. */
function overlap(a: string, b: string): boolean {
  if (a.includes("*") || b.includes("*")) return a.split(/[:*]/)[0].startsWith(b.split(/[:*]/)[0]) || b.split(/[:*]/)[0].startsWith(a.split(/[:*]/)[0]);
  const x = a.split("/"), y = b.split("/");
  return x.length === y.length && x.every((part, i) => part === y[i] || part.startsWith(":") || y[i].startsWith(":"));
}

const methodAndPath = (line: string) => line.split("  ").slice(0, 2);

test("no API route is missing, added, unguarded or shadowed", async () => {
  const routes = await collectRoutes();
  if (process.env.UPDATE_ROUTES) fs.writeFileSync(LIST, routes.join("\n") + "\n");
  const expected = fs.readFileSync(LIST, "utf8").trim().split("\n");

  assert.deepEqual([...routes].sort(), [...expected].sort());

  const position = new Map(routes.map((line, i) => [line, i]));
  for (let i = 0; i < expected.length; i++) {
    for (let j = i + 1; j < expected.length; j++) {
      const [m1, p1] = methodAndPath(expected[i]);
      const [m2, p2] = methodAndPath(expected[j]);
      if (m1 !== m2 && m1 !== "USE" && m2 !== "USE") continue;
      if (m1 !== "USE" && m2 !== "USE" && !overlap(p1, p2)) continue;
      assert.ok(position.get(expected[i])! < position.get(expected[j])!, `"${expected[i]}" must be registered before "${expected[j]}"`);
    }
  }
});
