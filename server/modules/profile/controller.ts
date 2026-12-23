/** The signed-in user's own profile and picture. */
import type { Response } from "express";
import { z } from "zod";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export async function getProfile(req: any, res: Response) {
  try {
    // Prevent all caching and disable ETag
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
      'ETag': ''
    });
    return sendResult(res, await service.getProfile({ actor: req.user }));
  } catch (error: any) {
    console.error("Error fetching profile:", error);
    res.status(500).json({ message: "Failed to fetch profile" });
  }
}

export async function updateProfile(req: any, res: Response) {
  try {
    // Prevent caching for profile updates
    res.set({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });
    return sendResult(res, await service.updateProfile({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error updating profile:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        message: "Validation error", 
        errors: error.errors 
      });
    }
    res.status(500).json({ message: "Failed to update profile" });
  }
}

export async function getPictureUploadUrl(req: any, res: Response) {
  try {
    return sendResult(res, await service.getPictureUploadUrl({ actor: req.user }));
  } catch (error: any) {
    console.error("Error generating profile picture upload URL:", error);
    res.status(500).json({ message: "Failed to generate upload URL" });
  }
}

export async function deletePicture(req: any, res: Response) {
  try {
    return sendResult(res, await service.deletePicture({ actor: req.user }));
  } catch (error: any) {
    console.error("Error deleting profile picture:", error);
    res.status(500).json({ message: "Failed to delete profile picture" });
  }
}

export async function uploadPicture(req: any, res: Response) {
  try {
    // Prevent caching for profile updates
    res.set({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });
    return sendResult(res, await service.uploadPicture({ actor: req.user, body: req.body }));
  } catch (error: any) {
    console.error("Error uploading profile picture:", error);
    res.status(500).json({ message: "Failed to upload profile picture" });
  }
}
