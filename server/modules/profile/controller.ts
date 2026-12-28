/** The signed-in user's own profile and picture. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const getProfile = handle("Failed to fetch profile", async (req, res) => {
  // Prevent all caching and disable ETag
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
    'ETag': ''
  });
  return sendResult(res, await service.getProfile({ actor: req.user }));
});

export const updateProfile = handle("Failed to update profile", async (req, res) => {
  // Prevent caching for profile updates
  res.set({
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  });
  return sendResult(res, await service.updateProfile({ actor: req.user, body: req.body }));
});

export const getPictureUploadUrl = handle("Failed to generate upload URL", async (req, res) =>
  sendResult(res, await service.getPictureUploadUrl({ actor: req.user })));

export const deletePicture = handle("Failed to delete profile picture", async (req, res) =>
  sendResult(res, await service.deletePicture({ actor: req.user })));

export const uploadPicture = handle("Failed to upload profile picture", async (req, res) => {
  // Prevent caching for profile updates
  res.set({
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  });
  return sendResult(res, await service.uploadPicture({ actor: req.user, body: req.body }));
});
