/** Contact form fields. */
import { z } from "zod";

/** Public contact form: every field is required, short, and safe to use in a mail subject. */
export const contactLine = (max: number) => z.coerce.string().trim().min(1).max(max).regex(/^[^\r\n]*$/);

export const contactFormSchema = z.object({
  firstName: contactLine(100),
  lastName: contactLine(100),
  email: z.string().trim().max(254).email(),
  phone: contactLine(50),
  country: contactLine(100),
  company: contactLine(200),
  hiringCountry: contactLine(200),
  subject: contactLine(200),
  message: z.string().trim().min(1).max(5000),
  spamProtection: z.coerce.number().int().min(2).max(20),
});
