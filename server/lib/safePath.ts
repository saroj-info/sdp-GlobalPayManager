import path from "path";

/** Absolute path of `name` inside `root`, or null when it would leave it. */
export function resolveInside(root: string, name: string): string | null {
  if (!name || name.includes("\0")) return null;
  const base = path.resolve(root);
  const resolved = path.resolve(base, name);
  return resolved.startsWith(base + path.sep) ? resolved : null;
}
