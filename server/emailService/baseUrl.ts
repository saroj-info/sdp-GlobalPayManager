/** Base URL of the links in emails. */
export function getEmailBaseUrl(): string {
  if (process.env.FRONTEND_URL) {
    return process.env.FRONTEND_URL;
  } 

  return 'https://sdpglobalpay.com';
}
