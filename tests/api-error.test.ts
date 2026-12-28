/** The client side of the error standard: readable text for every kind of failure. */
import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, apiFetch, extractApiErrorBody, extractApiErrorMessage, isLoadFailure, readApiError } from "../client/src/lib/apiError";

test("a server error carries its message, code, field errors and extra fields", async () => {
  const body = { message: "Used by timesheets", code: "CONTRACT_HAS_ACTIVITY", blockers: { timesheets: 2 } };
  const error = await readApiError(new Response(JSON.stringify(body), { status: 409 }));
  assert.equal(error.message, "Used by timesheets");
  assert.equal(error.status, 409);
  assert.equal(error.code, "CONTRACT_HAS_ACTIVITY");
  assert.deepEqual(error.errors, []);
  assert.deepEqual(extractApiErrorBody(error), body);
  assert.equal(extractApiErrorMessage(error, "Failed"), "Used by timesheets");
});

test("an HTML page from a proxy is never shown", async () => {
  const error = await readApiError(new Response("<html>502 Bad Gateway</html>", { status: 502 }));
  assert.equal(error.message, "Something went wrong. Please try again.");
  assert.equal(extractApiErrorMessage(error, "Failed to load payslips"), "Failed to load payslips");
  assert.equal(extractApiErrorBody(error), null);
});

test("no connection says so", async () => {
  const error = await apiFetch("http://127.0.0.1:1/").catch((e) => e);
  assert.ok(error instanceof ApiError);
  assert.equal(error.status, 0);
  assert.match(extractApiErrorMessage(error, "Failed"), /Could not reach the server/);
});

test("other thrown values", () => {
  assert.equal(extractApiErrorMessage(new Error("Pick a file"), "Failed"), "Pick a file");
  assert.equal(extractApiErrorMessage(undefined, "Failed"), "Failed");
});

test("only a fault replaces a list with the error panel", () => {
  for (const status of [400, 401, 403, 404]) assert.equal(isLoadFailure(new ApiError(status, null)), false, String(status));
  for (const status of [0, 500, 503]) assert.equal(isLoadFailure(new ApiError(status, null)), true, String(status));
  assert.equal(isLoadFailure(null), false);
});
