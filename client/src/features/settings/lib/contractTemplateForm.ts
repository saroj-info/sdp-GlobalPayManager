/** Contract template form: validation and types. */
import { z } from "zod";

export const templateFormSchema = z.object({
  name: z.string().min(1, "Template name is required"),
  employmentType: z.enum(["contractor", "permanent", "fixed_term", "casual", "third_party_worker", "zero_hours", "at_will", "gig_worker", "on_call", "seasonal", "part_time"]),
  countryId: z.string().nullable().optional(), // Allow null for global templates
  template: z.string().min(1, "Template content is required"),
  variables: z.string().optional(),
});

export type TemplateFormData = z.infer<typeof templateFormSchema>;

export interface ContractTemplate {
  id: string;
  name: string;
  employmentType: string;
  countryId: string | null; // Allow null for global templates
  template: string;
  templateFileUrl?: string;
  variables?: string;
  uploadedBy?: string;
  isActive: boolean;
  createdAt: string;
  country?: { name: string };
  uploadedByUser?: { firstName: string; lastName: string; email: string };
}

export interface Country {
  id: string;
  name: string;
  code: string;
}
