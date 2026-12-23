/** Routes that rely on the object's own access rules. */
// Optional authentication middleware for objects - allows both authenticated and unauthenticated access
// This is a simpler implementation that doesn't use authMiddleware to avoid response conflicts
export const optionalAuthMiddleware = (req: any, res: any, next: any) => {
  // For now, skip authentication for objects route and rely on ACL policies
  // Public objects with visibility: "public" will be accessible to everyone
  // Private objects will be blocked by the ACL check in the route handler
  req.user = undefined;
  next();
};
