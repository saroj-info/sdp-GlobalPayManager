/** The error standard: one shape, the right status, and no internals in a response. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { AppError, badRequest, conflict, forbidden, notFound, toErrorResponse, unauthorized } from "../server/lib/errors";
import { describeError } from "../server/lib/logger";
import { fail, failValidation } from "../server/lib/result";
import { handle } from "../server/middleware/errorHandler";

const SECRET = "secret-value-42";
/** A database error the way Drizzle throws it. */
const dbError = (code: string, message = `violates something, value ${SECRET}`) =>
  Object.assign(new Error(`Failed query: insert into users values ('${SECRET}')`), { name: "DrizzleQueryError", cause: Object.assign(new Error(message), { code }) });

test("errors written for the user keep their message, status, code and extra fields", () => {
  const cases: [AppError, number, string][] = [
    [badRequest("Bad"), 400, "BAD_REQUEST"],
    [unauthorized(), 401, "UNAUTHORIZED"],
    [forbidden(), 403, "FORBIDDEN"],
    [notFound("Payslip not found"), 404, "NOT_FOUND"],
    [conflict("Taken", "EMAIL_IN_USE"), 409, "EMAIL_IN_USE"],
  ];
  for (const [error, status, code] of cases) {
    assert.deepEqual(toErrorResponse(error, { fallback: "Failed" }), { status, body: { message: error.message, code } });
  }
  assert.deepEqual(toErrorResponse(new AppError(409, "In use", "IN_USE", { blockers: [1] })).body, { message: "In use", code: "IN_USE", blockers: [1] });
});

test("invalid input is 400 with one entry per field and a readable message", () => {
  const schema = z.object({ firstName: z.string(), reason: z.string().min(1, "Please give a reason"), age: z.number(), workerId: z.string(), type: z.enum(["a", "b"]), email: z.string().email() });
  const { error } = schema.safeParse({ reason: "", age: "x", type: "c", email: "nope" });
  const { status, body } = toErrorResponse(error);
  assert.equal(status, 400);
  assert.equal(body.code, "VALIDATION_ERROR");
  assert.equal(body.message, "First name is required");
  assert.deepEqual(body.errors, [
    { field: "firstName", message: "First name is required" },
    { field: "reason", message: "Please give a reason" },
    { field: "age", message: "Age is not valid" },
    { field: "workerId", message: "Worker is required" },
    { field: "type", message: "Type is not one of the available options" },
    { field: "email", message: "Email: Invalid email" },
  ]);
  assert.deepEqual(failValidation(error!).body, body);
});

test("database refusals: duplicate, missing reference, still in use, missing and invalid value", () => {
  const cases: [any, number, string][] = [
    [dbError("23505"), 409, "CONFLICT"],
    [dbError("23503"), 400, "INVALID_REFERENCE"],
    [dbError("23503", 'update or delete on table "workers" violates foreign key constraint'), 409, "IN_USE"],
    [dbError("23502"), 400, "MISSING_FIELD"],
    [dbError("22007"), 400, "INVALID_VALUE"],
    [new RangeError("Invalid time value"), 400, "INVALID_VALUE"],
  ];
  for (const [error, status, code] of cases) {
    const response = toErrorResponse(error, { fallback: "Failed to save" });
    assert.equal(response.status, status, code);
    assert.equal(response.body.code, code);
    assert.ok(!JSON.stringify(response.body).includes(SECRET));
  }
  assert.equal(toErrorResponse(dbError("23505"), { messages: { CONFLICT: "Email taken" } }).body.message, "Email taken");
});

test("anything unexpected is 500 with the route's message and none of the error's text", () => {
  for (const error of [dbError("42P01"), dbError("08006"), new Error(SECRET), new TypeError(SECRET), { message: SECRET }, SECRET, undefined, null]) {
    assert.deepEqual(toErrorResponse(error, { fallback: "Failed to load payslips" }), {
      status: 500,
      body: { message: "Failed to load payslips", code: "INTERNAL_ERROR" },
    });
  }
  // A status on a foreign error (an SDK, a fetch wrapper) does not make its text public.
  assert.equal(toErrorResponse(Object.assign(new Error(SECRET), { status: 404 })).status, 500);
});

test("Express's own refusals keep their status", () => {
  const error = Object.assign(new Error("Unexpected token"), { status: 400, expose: true });
  assert.deepEqual(toErrorResponse(error), { status: 400, body: { message: "Unexpected token", code: "BAD_REQUEST" } });
});

test("the log names a database error without the query's values", () => {
  const text = describeError(dbError("23505", "duplicate key value violates unique constraint"));
  assert.match(text, /23505: duplicate key value/);
  assert.ok(!text.includes(SECRET));
});

test("fail() always carries a code", () => {
  assert.deepEqual(fail(404, { message: "Gone" }).body, { message: "Gone", code: "NOT_FOUND" });
  assert.deepEqual(fail(409, { message: "Used", code: "HAS_LIVE_CONTRACTS" }).body, { message: "Used", code: "HAS_LIVE_CONTRACTS" });
});

test("handle() answers for a controller that throws, and leaves a half-sent response to Express", async () => {
  const run = async (headersSent: boolean) => {
    const out: any = { nexted: 0 };
    const res: any = { headersSent, status: (s: number) => ((out.status = s), res), json: (b: unknown) => ((out.body = b), res) };
    await (handle("Failed to do it", async () => { throw notFound("No such thing"); }) as any)({ method: "GET", path: "/x" }, res, () => out.nexted++);
    return out;
  };
  assert.deepEqual(await run(false), { nexted: 0, status: 404, body: { message: "No such thing", code: "NOT_FOUND" } });
  assert.deepEqual(await run(true), { nexted: 1 });
});

test("every controller uses the standard", () => {
  const root = path.join(import.meta.dirname, "../server");
  const files = (fs.readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts"));
  const outside = ["lib/result.ts", "middleware/errorHandler.ts"];
  for (const file of files.filter((f) => !outside.includes(f))) {
    const code = fs.readFileSync(path.join(root, file), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /status\((4|5)\d\d\)\s*\.json\(/, `${file}: refuse with sendError, fail or an AppError`);
    if (/[cC]ontroller\.ts$/.test(file)) assert.doesNotMatch(code, /export (async )?function \w+\([^)]*\bres: Response[^)]*\)\s*(: Promise<\w+> )?\{\s*try/, `${file}: wrap the controller in handle()`);
  }
});
