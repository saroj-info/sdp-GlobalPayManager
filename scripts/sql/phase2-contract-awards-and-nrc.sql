-- Phase 2: Global rate statutory basis, Australian Modern Award / EBA contract fields,
-- and Pre-Engagement Negotiated Rate Compliance Checker assessments.
-- Strictly additive migration.

ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS rate_statutory_basis varchar(16) NOT NULL DEFAULT 'exclusive',
  ADD COLUMN IF NOT EXISTS casual_loading_included boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS au_award_code varchar(32),
  ADD COLUMN IF NOT EXISTS au_award_fy varchar(16),
  ADD COLUMN IF NOT EXISTS au_classification_id varchar,
  ADD COLUMN IF NOT EXISTS au_classification_name varchar(300),
  ADD COLUMN IF NOT EXISTS au_work_state varchar(16),
  ADD COLUMN IF NOT EXISTS au_rate_mode varchar(24),
  ADD COLUMN IF NOT EXISTS au_award_min_hourly_rate numeric(12, 4),
  ADD COLUMN IF NOT EXISTS au_covered_entitlements jsonb;

CREATE TABLE IF NOT EXISTS contract_negotiated_rate_assessments (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id varchar NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  award_code varchar(32),
  financial_year varchar(16),
  classification_name varchar(300),
  work_state varchar(16),
  pay_cycle varchar(24) NOT NULL DEFAULT 'Weekly',
  entered_flat_rate numeric(12, 4),
  rate_statutory_basis varchar(16) NOT NULL DEFAULT 'exclusive',
  statutory_rate_pct numeric(6, 3) NOT NULL DEFAULT 12.000,
  negotiated_wage_ex_super numeric(12, 4),
  award_base_hourly_rate numeric(12, 4),
  casual_loading_pct numeric(6, 2) NOT NULL DEFAULT 25.00,
  allowance_per_hour numeric(12, 4) NOT NULL DEFAULT 0.0000,
  covered_entitlements jsonb NOT NULL DEFAULT '[]'::jsonb,
  excluded_entitlements jsonb NOT NULL DEFAULT '[]'::jsonb,
  clause_references text,
  assumptions jsonb,
  roster_shifts jsonb NOT NULL DEFAULT '[]'::jsonb,
  calculation_snapshot jsonb,
  special_conditions_draft text,
  review_status varchar(32) NOT NULL DEFAULT 'needs_review',
  verified_rates boolean NOT NULL DEFAULT false,
  verified_rules boolean NOT NULL DEFAULT false,
  approved_contract boolean NOT NULL DEFAULT false,
  reviewer_notes text,
  reviewed_by_user_id varchar REFERENCES users(id),
  reviewed_at timestamp,
  created_by_user_id varchar REFERENCES users(id),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contract_nrc_contract
  ON contract_negotiated_rate_assessments (contract_id);
CREATE INDEX IF NOT EXISTS idx_contract_nrc_status
  ON contract_negotiated_rate_assessments (review_status);
