/** What `POST /api/businesses/host-clients` says about the contact's login. */
export interface HostClientLoginResult {
  contactEmail?: string | null;
  loginCreated?: boolean;
  loginEmailSent?: boolean;
}

/**
 * One sentence for the success toast after a host client is created.
 * `requested` is the "Send login details to this host client" checkbox.
 */
export function describeHostClientLogin(
  requested: boolean,
  result: HostClientLoginResult,
): { message: string; failed: boolean } {
  if (!requested) return { message: "No login details were sent.", failed: false };
  if (!result.loginCreated) {
    return {
      message: "No login details were sent: no new login was created. The contact email may already have an account.",
      failed: true,
    };
  }
  if (!result.loginEmailSent) {
    return { message: "A login was created, but the email with the login details could not be sent.", failed: true };
  }
  return { message: `Login details were emailed to ${result.contactEmail}.`, failed: false };
}
