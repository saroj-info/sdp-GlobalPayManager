/** The signed-in user's own profile and picture. */
import type { Response } from "express";
import bcrypt from "bcrypt";
import { eq as drizzleEq } from "drizzle-orm";
import { z } from "zod";
import { workers as workersTable } from "@shared/schema";
import { db as drizzleDb } from "../../db";
import { emailService } from "../../emailService";
import { toPublicUser } from "../../lib/publicUser";
import { hashToken, newToken } from "../../lib/tokens";
import { computeAvailableRoles, createAuthToken, tokenFieldsFor } from "../../middleware/jwtAuth";
import { ObjectStorageService } from "../../objectStorage";
import { storage } from "../../storage";
import { claimUploadedObject, UPLOAD_CODE } from "../../uploadClaims";
import { findEmailConflict, normalizeEmail } from "../workforce";

// Profile Management Routes
// Get user profile
export async function getProfile(req: any, res: Response) {
  try {
    // Prevent all caching and disable ETag
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
      'ETag': ''
    });

    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    // Get fresh user data from storage to ensure latest profile info
    const freshUser = await storage.getUser(user.id);
    if (!freshUser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Return combined user and profile information
    const profileData = {
      id: freshUser.id,
      firstName: freshUser.firstName,
      lastName: freshUser.lastName,
      email: freshUser.email,
      userType: freshUser.userType,
      profileImageUrl: freshUser.profileImageUrl || "",
      // Additional profile fields that can be extended
      phoneNumber: freshUser.phoneNumber || "",
      jobTitle: freshUser.jobTitle || "",
      company: freshUser.company || "",
      address: freshUser.address || "",
      city: freshUser.city || "",
      state: freshUser.state || "",
      postcode: freshUser.postcode || "",
      country: freshUser.country || ""
    };

    res.json(profileData);
  } catch (error: any) {
    console.error("Error fetching profile:", error);
    res.status(500).json({ message: "Failed to fetch profile" });
  }
}

// Update user profile
export async function updateProfile(req: any, res: Response) {
  try {
    // Prevent caching for profile updates
    res.set({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });

    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const profileSchema = z.object({
      firstName: z.string().optional(),
      lastName: z.string().optional(),
      email: z.string().email().optional(),
      currentPassword: z.string().optional(), // only when the email changes
      profileImageUrl: z.string().optional(),
      phoneNumber: z.string().optional(),
      jobTitle: z.string().optional(),
      company: z.string().optional(),
      address: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      postcode: z.string().optional(),
      country: z.string().optional()
    });

    const data = profileSchema.parse(req.body);

    // A new picture must be one this user uploaded through /api/profile/upload-url.
    const { profileImageUrl: requestedImage, email: requestedEmail, currentPassword, ...profileFields } = data;

    // The login email changes only after the password is checked here and the new address
    // confirms the link (GET /api/confirm-email-change/:token).
    let pendingEmail: string | undefined;
    if (requestedEmail !== undefined) {
      const account = await storage.getUser(user.id);
      const nextEmail = normalizeEmail(requestedEmail);
      if (account && nextEmail && nextEmail !== normalizeEmail(account.email)) {
        const passwordOk = !!account.passwordHash && !!currentPassword && await bcrypt.compare(currentPassword, account.passwordHash);
        if (!passwordOk) {
          return res.status(403).json({ message: "Enter your current password to change your email address.", code: "PASSWORD_REQUIRED" });
        }
        const conflict = await findEmailConflict(nextEmail, { excludeUserId: user.id, excludeWorkerId: (await storage.getWorkerByUserId(user.id))?.id });
        if (conflict) {
          return res.status(409).json({ message: "This email address cannot be used.", code: "EMAIL_IN_USE" });
        }
        const emailToken = newToken();
        await storage.updateSdpUser(user.id, {
          pendingEmail: nextEmail,
          pendingEmailTokenHash: hashToken(emailToken),
          pendingEmailExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
        if (!(await emailService.sendEmailChangeConfirmation(nextEmail, account.firstName ?? '', emailToken))) {
          return res.status(502).json({ message: "Could not send the confirmation email. Your email address was not changed.", code: "EMAIL_SEND_FAILED" });
        }
        pendingEmail = nextEmail;
      }
    }
    let imageUpdate: { profileImageUrl?: string | null } = {};
    if (requestedImage !== undefined) {
      const current = await storage.getUser(user.id);
      if (requestedImage.trim() === '') {
        imageUpdate = { profileImageUrl: null };
      } else if (requestedImage !== current?.profileImageUrl) {
        const claimed = await claimUploadedObject(user.id, requestedImage, {
          contentTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
          maxBytes: 5 * 1024 * 1024,
          typeMessage: "Upload a PNG, JPEG, WebP or GIF image.",
          sizeMessage: "The picture must be 5 MB or smaller.",
          visibility: 'public',
        });
        if (!claimed.ok) return res.status(claimed.status).json({ message: claimed.message, code: UPLOAD_CODE[claimed.reason] });
        imageUpdate = { profileImageUrl: claimed.data.objectPath };
      }
    }

    // Update user information
    const updatedUser = await storage.upsertUser({
      id: user.id,
      ...profileFields,
      ...imageUpdate,
    });

    // If the user's display name changed, propagate it to two other places
    // that hold a snapshot of it:
    //   1) every workers row this user owns — the wizard picker + AI @-picker
    //      read firstName/lastName off `workers`, not `users`, so without this
    //      the current user shows their old name in every contract-creation UI.
    //   2) the JWT itself — GET /api/auth/user parses `name` out of the JWT
    //      payload, so the navbar keeps the old name until re-login otherwise.
    const jwtName = ((user as any).name ?? '').trim();
    const newName = `${updatedUser?.firstName ?? ''} ${updatedUser?.lastName ?? ''}`.trim();
    const nameChanged = !!updatedUser && jwtName !== newName;

    let reissuedToken: string | undefined;
    if (nameChanged) {
      await drizzleDb
        .update(workersTable)
        .set({
          firstName: updatedUser!.firstName ?? '',
          lastName: updatedUser!.lastName ?? '',
          updatedAt: new Date(),
        })
        .where(drizzleEq(workersTable.userId, user.id));

      const availableRoles = computeAvailableRoles(updatedUser as any);
      const { token } = createAuthToken(tokenFieldsFor(updatedUser!, (user as any).activeRole ?? updatedUser!.userType ?? undefined));
      reissuedToken = token;
    }

    res.json({
      message: pendingEmail ? `Profile updated. Confirm the link sent to ${pendingEmail} to change your email address.` : "Profile updated successfully",
      ...(pendingEmail ? { pendingEmail } : {}),
      user: updatedUser ? toPublicUser(updatedUser) : updatedUser,
      ...(reissuedToken ? { token: reissuedToken } : {}),
    });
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

// Profile picture upload URL
export async function getPictureUploadUrl(req: any, res: Response) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const objectStorage = new ObjectStorageService();
    const uploadUrl = await objectStorage.getProfilePictureUploadURL();
    
    res.json({ uploadUrl });
  } catch (error: any) {
    console.error("Error generating profile picture upload URL:", error);
    res.status(500).json({ message: "Failed to generate upload URL" });
  }
}

// Delete profile picture permanently
export async function deletePicture(req: any, res: Response) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    // Permanently delete profile picture by setting profileImageUrl to null
    const updatedUser = await storage.upsertUser({
      id: user.id,
      profileImageUrl: null,
    });

    // Update session

    res.json({ 
      message: "Profile picture deleted permanently",
      user: toPublicUser(updatedUser)
    });
  } catch (error: any) {
    console.error("Error deleting profile picture:", error);
    res.status(500).json({ message: "Failed to delete profile picture" });
  }
}

// Simple base64 profile picture upload
export async function uploadPicture(req: any, res: Response) {
  try {
    // Prevent caching for profile updates
    res.set({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });

    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { imageData } = req.body;
    
    if (!imageData || !imageData.startsWith('data:image/')) {
      return res.status(400).json({ message: "Invalid image data" });
    }

    // Extract base64 data and mime type
    const matches = imageData.match(/^data:image\/(png|jpe?g|gif|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!matches || matches.length !== 3) {
      return res.status(400).json({ message: "Invalid base64 image format" });
    }

    const base64Data = matches[2];
    
    // Convert base64 to buffer to check file size
    const buffer = Buffer.from(base64Data, 'base64');
    
    // Validate file size (2MB max for base64 storage)
    const maxSize = 2 * 1024 * 1024;
    if (buffer.length > maxSize) {
      return res.status(400).json({ message: "Image too large. Maximum size is 2MB" });
    }

    // Safely update only the profileImageUrl field by preserving all existing data
    const updatedUser = await storage.upsertUser({
      id: user.id,
      profileImageUrl: imageData,
    });

    res.json({ 
      message: "Profile picture uploaded successfully",
      imageUrl: imageData,
      user: toPublicUser(updatedUser)
    });
  } catch (error: any) {
    console.error("Error uploading profile picture:", error);
    res.status(500).json({ message: "Failed to upload profile picture" });
  }
}
