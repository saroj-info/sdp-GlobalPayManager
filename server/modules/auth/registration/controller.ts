/** Signup, worker invitation lookup and email verification. */
import type { Response } from "express";
import { logError } from "../../../lib/logger";
import { handle } from "../../../middleware/errorHandler";
import { getEmailBaseUrl } from "../../../emailService";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export const getWorkerInvite = handle("Unable to check this invitation. Please try again.", async (req, res) =>
  sendResult(res, await service.getWorkerInvite({ params: req.params })));

export const signup = handle("Unable to create your account. Please try again.", async (req, res) =>
  sendResult(res, await service.signup({ body: req.body })));

/** Opened from an email, so every outcome is a redirect to the login page, which explains it. */
const redirectToLogin = (what: string, run: (token: string) => Promise<string>) => async (req: any, res: Response) => {
  let outcome: string;
  try {
    outcome = await run(String(req.params.token));
  } catch (error) {
    logError(what, error);
    outcome = "verification_error=error";
  }
  return res.redirect(`${getEmailBaseUrl()}/login?${outcome}`);
};

export const confirmEmailChange = redirectToLogin("Email change confirmation failed", service.confirmEmailChange);
export const verifyEmail = redirectToLogin("Email verification failed", service.verifyEmail);

export const resendVerification = handle("Unable to process request. Please try again.", async (req, res) =>
  sendResult(res, await service.resendVerification({ body: req.body })));
