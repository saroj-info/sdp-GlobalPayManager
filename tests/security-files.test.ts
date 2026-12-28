/** Paths and signed links for stored files. Run: npm test */
import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { resolveInside } from "../server/lib/safePath";
import { localObjectPath, signLocalUploadURL, sniffContentType, verifyLocalUpload } from "../server/lib/localUploads";
import { isObjectPath } from "../server/lib/objectStorage/objectStorage";

test("resolveInside keeps a name inside its folder", () => {
  const root = path.resolve("attached_assets");
  assert.equal(resolveInside(root, "a.png"), path.join(root, "a.png"));
  for (const bad of ["../package.json", "../.env", "a/../../.env", "/etc/passwd", "..", ".", "", "a\0.png", "../attached_assets_x/a"]) {
    assert.equal(resolveInside(root, bad), null, JSON.stringify(bad));
  }
});

test("a local upload link works only for its own file, method and time", () => {
  const url = new URL(signLocalUploadURL("bucket/dir/payslips/1", "PUT", 60), "http://x");
  const query = Object.fromEntries(url.searchParams);
  assert.equal(localObjectPath(url.pathname + url.search), "bucket/dir/payslips/1");
  assert.equal(verifyLocalUpload("bucket/dir/payslips/1", "PUT", query), true);
  assert.equal(verifyLocalUpload("bucket/dir/payslips/2", "PUT", query), false);
  assert.equal(verifyLocalUpload("bucket/dir/payslips/1", "GET", query), false);
  assert.equal(verifyLocalUpload("bucket/dir/payslips/1", "PUT", { ...query, expires: String(Date.now() + 1e9) }), false);
  assert.equal(verifyLocalUpload("bucket/dir/payslips/1", "PUT", {}), false);
  const old = new URL(signLocalUploadURL("b/x", "GET", -1), "http://x");
  assert.equal(verifyLocalUpload("b/x", "GET", Object.fromEntries(old.searchParams)), false);
  assert.equal(localObjectPath("/api/dev-uploads/b/..%2F..%2F.env"), null);
  assert.equal(localObjectPath("https://evil.example/x"), null);
});

test("only object paths are signed, and unknown content is never shown inline", () => {
  assert.equal(isObjectPath("/objects/payslips/abc-1"), true);
  for (const bad of ["https://evil.example/a", "/objects/../secret", "/bucket/x", "javascript:alert(1)", "/objects/a?b"]) {
    assert.equal(isObjectPath(bad), false, bad);
  }
  assert.equal(sniffContentType(Buffer.from("%PDF-1.7 .......")), "application/pdf");
  assert.equal(sniffContentType(Buffer.from("<html><script>..")), null);
});

/** Object storage replaced by a map of fake files: { metadata, timeCreated, owner }. */
test("a file can be claimed only by whoever just uploaded it", async (t) => {
  const { ObjectStorageService, ObjectNotFoundError } = await import("../server/lib/objectStorage/objectStorage");
  const { claimUploadedObject, isUploadOwnedBy, DOCUMENT_LIMITS } = await import("../server/lib/objectStorage/uploadClaims");
  const previous = process.env.USE_LOCAL_OBJECT_STORAGE;
  process.env.USE_LOCAL_OBJECT_STORAGE = "false";
  t.after(() => {
    if (previous === undefined) delete process.env.USE_LOCAL_OBJECT_STORAGE;
    else process.env.USE_LOCAL_OBJECT_STORAGE = previous;
  });

  const files = new Map<string, any>();
  const add = (path: string, contentType: string, extra: object = {}) => {
    const meta: any = { contentType, size: "100", timeCreated: new Date().toISOString(), metadata: {}, ...extra };
    files.set(path, {
      name: path,
      exists: async () => [true],
      getMetadata: async () => [meta],
      setMetadata: async (m: any) => void Object.assign(meta.metadata, m.metadata),
    });
  };
  t.mock.method(ObjectStorageService.prototype, "getObjectEntityFile", async (path: string) => {
    const file = files.get(path);
    if (!file) throw new ObjectNotFoundError();
    return file;
  });

  const id = (n: number) => `/objects/uploads/00000000-0000-4000-8000-00000000000${n}`;
  add(id(1), "application/pdf");
  add(id(2), "text/html");
  add(id(3), "application/pdf", { timeCreated: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() });
  add(id(4), "application/pdf", { size: String(11 * 1024 * 1024) });

  assert.equal((await claimUploadedObject("alice", id(1), DOCUMENT_LIMITS)).ok, true);
  assert.equal(await isUploadOwnedBy(id(1), "alice"), true);
  assert.equal(await isUploadOwnedBy(id(1), "mallory"), false);

  const refused = async (user: string, path: string, reason: string, extra = {}) => {
    const result = await claimUploadedObject(user, path, { ...DOCUMENT_LIMITS, ...extra });
    assert.equal(result.ok ? "claimed" : result.reason, reason, path);
  };
  await refused("mallory", id(1), "not_owner");
  await refused("alice", id(1), "invalid", { visibility: "public" });
  await refused("alice", id(2), "type");
  await refused("alice", id(3), "invalid");
  await refused("alice", id(4), "too_large");
  await refused("alice", id(5), "not_found");
  await refused("alice", "/api/dev-uploads/bucket/x", "invalid");
});
