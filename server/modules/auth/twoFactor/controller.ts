/** Two-factor authentication. */
import type { Response } from "express";
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import { TRUSTED_DEVICE_TTL_MS, trustedDeviceCookieName } from "./twoFactorAuth";
import * as service from "./service";

/** Sets the httpOnly cookie that lets this browser skip the code for 30 days. */
const rememberDevice = (res: Response) => (userId: string, value: string) => {
  res.cookie(trustedDeviceCookieName(userId), value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api',
    maxAge: TRUSTED_DEVICE_TTL_MS,
  });
};

export const getStatus = handle("Failed to check 2FA status", async (req, res) =>
  sendResult(res, await service.getStatus({ actor: req.user })));

export const enroll = handle("Failed to start 2FA enrollment", async (req, res) =>
  sendResult(res, await service.enroll({ actor: req.user, ip: req.ip, userAgent: req.get('user-agent') })));

export const verifyEnrollment = handle("Failed to verify 2FA enrollment", async (req, res) =>
  sendResult(res, await service.verifyEnrollment({ actor: req.user, body: req.body, ip: req.ip, userAgent: req.get('user-agent') })));

export const verifyLogin = handle("Failed to verify 2FA", async (req, res) =>
  sendResult(res, await service.verifyLogin({ body: req.body, ip: req.ip, userAgent: req.get('user-agent'), rememberDevice: rememberDevice(res) })));

export const regenerateBackupCodes = handle("Failed to regenerate backup codes", async (req, res) =>
  sendResult(res, await service.regenerateBackupCodes({ actor: req.user, ip: req.ip, userAgent: req.get('user-agent') })));

export const disable = handle("Failed to disable 2FA", async (req, res) =>
  sendResult(res, await service.disable({ actor: req.user, body: req.body, ip: req.ip, userAgent: req.get('user-agent') })));

export const getAuditLogs = handle("Failed to fetch audit logs", async (req, res) =>
  sendResult(res, await service.getAuditLogs({ actor: req.user })));
