/**
 * Opt-out switches. Both features are ON by default and need no env var; set the var to
 * the literal string "false" to turn one off. The client reads them from `featureFlags`
 * on `GET /api/auth/user`.
 */

/** Award picker in the contract wizard, the rate checker panel and the AU Awards page. */
export function isAuAwardsEnabled(): boolean {
  return process.env.AU_AWARDS_ENABLED !== "false";
}

/**
 * Pay interpretation: holds the auto-invoice of an award-linked contract until a
 * reviewer confirms the interpreted pay. Off ("false") = every timesheet invoices on approval
 * exactly as before, and the `/api/pay-interpretations*` routes answer 404.
 */
export function isPayInterpretationEnabled(): boolean {
  return process.env.AU_PAY_INTERPRETATION_ENABLED !== "false";
}
