/** Two-factor authentication. */
import type { Request, Response } from "express";
import { sendResult } from "../../../lib/result";
import { TRUSTED_DEVICE_TTL_MS, trustedDeviceCookieName } from "../../../twoFactorAuth";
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

export async function getStatus(req: any, res: Response) {
  try {
    return sendResult(res, await service.getStatus({ actor: req.user }));
  } catch (error: any) {
    console.error('Error checking 2FA status:', error);
    res.status(500).json({ message: 'Failed to check 2FA status' });
  }
}

export async function enroll(req: any, res: Response) {
  try {
    return sendResult(res, await service.enroll({ actor: req.user, ip: req.ip, userAgent: req.get('user-agent') }));
  } catch (error: any) {
    console.error('Error starting 2FA enrollment:', error);
    res.status(500).json({ message: 'Failed to start 2FA enrollment' });
  }
}

export async function verifyEnrollment(req: any, res: Response) {
  try {
    return sendResult(res, await service.verifyEnrollment({ actor: req.user, body: req.body, ip: req.ip, userAgent: req.get('user-agent') }));
  } catch (error: any) {
    console.error('Error verifying 2FA enrollment:', error);
    res.status(500).json({ message: 'Failed to verify 2FA enrollment' });
  }
}

export async function verifyLogin(req: Request, res: Response) {
  try {
    return sendResult(res, await service.verifyLogin({ body: req.body, ip: req.ip, userAgent: req.get('user-agent'), rememberDevice: rememberDevice(res) }));
  } catch (error: any) {
    console.error('Error verifying 2FA login:', error);
    res.status(500).json({ message: 'Failed to verify 2FA' });
  }
}

export async function regenerateBackupCodes(req: any, res: Response) {
  try {
    return sendResult(res, await service.regenerateBackupCodes({ actor: req.user, ip: req.ip, userAgent: req.get('user-agent') }));
  } catch (error: any) {
    console.error('Error regenerating backup codes:', error);
    res.status(500).json({ message: 'Failed to regenerate backup codes' });
  }
}

export async function disable(req: any, res: Response) {
  try {
    return sendResult(res, await service.disable({ actor: req.user, body: req.body, ip: req.ip, userAgent: req.get('user-agent') }));
  } catch (error: any) {
    console.error('Error disabling 2FA:', error);
    res.status(500).json({ message: 'Failed to disable 2FA' });
  }
}

export async function getAuditLogs(req: any, res: Response) {
  try {
    return sendResult(res, await service.getAuditLogs({ actor: req.user }));
  } catch (error: any) {
    console.error('Error fetching 2FA audit logs:', error);
    res.status(500).json({ message: 'Failed to fetch audit logs' });
  }
}
