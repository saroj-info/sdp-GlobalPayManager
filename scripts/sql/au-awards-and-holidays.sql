-- Phase 1: Australian FWC Modern Awards (2026-27+ lean on-demand storage) and Public Holidays
-- Additive migration only; does not alter any existing tables.

CREATE TABLE IF NOT EXISTS fwc_awards (
  code varchar(32) PRIMARY KEY,
  instrument_type varchar(24) NOT NULL DEFAULT 'modern_award',
  award_fixed_id integer,
  award_id integer,
  name varchar(300) NOT NULL,
  eba_agreement_id varchar(64),
  eba_employer_name varchar(200),
  eba_notes text,
  published_year integer,
  version_number integer,
  award_operative_from varchar(20),
  award_operative_to varchar(20),
  last_modified_datetime varchar(64),
  fwc_url varchar(500),
  is_enabled boolean NOT NULL DEFAULT false,
  synced_financial_years jsonb NOT NULL DEFAULT '[]'::jsonb,
  latest_synced_fy varchar(16),
  last_synced_at timestamp,
  classification_count integer NOT NULL DEFAULT 0,
  penalty_count integer NOT NULL DEFAULT 0,
  allowance_count integer NOT NULL DEFAULT 0,
  rates_verified boolean NOT NULL DEFAULT false,
  rates_verified_by_user_id varchar REFERENCES users(id),
  rates_verified_at timestamp,
  rules_status varchar(32) NOT NULL DEFAULT 'incomplete',
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fwc_awards_name ON fwc_awards (name);
CREATE INDEX IF NOT EXISTS idx_fwc_awards_enabled ON fwc_awards (is_enabled);
CREATE INDEX IF NOT EXISTS idx_fwc_awards_instrument_type ON fwc_awards (instrument_type);

CREATE TABLE IF NOT EXISTS fwc_classifications (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  award_code varchar(32) NOT NULL REFERENCES fwc_awards(code) ON DELETE CASCADE,
  financial_year varchar(16) NOT NULL,
  classification_fixed_id integer,
  classification varchar(300) NOT NULL,
  parent_classification_name varchar(300),
  classification_level integer,
  employee_rate_type_code varchar(16) NOT NULL DEFAULT 'AD',
  base_pay_rate_id varchar(64),
  base_rate numeric(12, 4),
  base_rate_type varchar(32),
  calculated_pay_rate_id varchar(64),
  calculated_rate numeric(12, 4),
  calculated_rate_type varchar(32),
  operative_from varchar(20),
  operative_to varchar(20),
  published_year integer,
  version_number integer,
  last_modified_datetime varchar(64),
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fwc_classifications_award_fy ON fwc_classifications (award_code, financial_year);
CREATE INDEX IF NOT EXISTS idx_fwc_classifications_base_rate_id ON fwc_classifications (award_code, base_pay_rate_id);

CREATE TABLE IF NOT EXISTS fwc_penalties (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  award_code varchar(32) NOT NULL REFERENCES fwc_awards(code) ON DELETE CASCADE,
  financial_year varchar(16) NOT NULL,
  penalty_fixed_id integer,
  clause_fixed_id integer,
  clause_description text,
  penalty_description text,
  classification_level integer,
  base_pay_rate_id varchar(64),
  employee_rate_type_code varchar(16) NOT NULL DEFAULT 'AD',
  employment_basis varchar(24) NOT NULL DEFAULT 'all',
  rate numeric(10, 4),
  penalty_calculated_value numeric(12, 4),
  calculated_includes_all_purpose boolean NOT NULL DEFAULT false,
  operative_from varchar(20),
  operative_to varchar(20),
  published_year integer,
  version_number integer,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fwc_penalties_award_fy ON fwc_penalties (award_code, financial_year);
CREATE INDEX IF NOT EXISTS idx_fwc_penalties_base_rate_id ON fwc_penalties (award_code, base_pay_rate_id);
CREATE INDEX IF NOT EXISTS idx_fwc_penalties_emp_basis ON fwc_penalties (award_code, financial_year, employment_basis);

CREATE TABLE IF NOT EXISTS fwc_allowances (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  award_code varchar(32) NOT NULL REFERENCES fwc_awards(code) ON DELETE CASCADE,
  financial_year varchar(16) NOT NULL,
  allowance_type varchar(16) NOT NULL,
  source_fixed_id integer,
  clause_fixed_id integer,
  clauses varchar(120),
  allowance text NOT NULL,
  parent_allowance text,
  is_all_purpose boolean NOT NULL DEFAULT false,
  base_pay_rate_id varchar(64),
  rate numeric(12, 4),
  rate_unit varchar(32),
  allowance_amount numeric(12, 4),
  payment_frequency varchar(64),
  operative_from varchar(20),
  operative_to varchar(20),
  published_year integer,
  version_number integer,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fwc_allowances_award_fy ON fwc_allowances (award_code, financial_year);

CREATE TABLE IF NOT EXISTS fwc_sync_logs (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  sync_type varchar(32) NOT NULL,
  award_code varchar(32),
  financial_year varchar(16),
  status varchar(24) NOT NULL,
  records_synced integer NOT NULL DEFAULT 0,
  summary text,
  error_message text,
  triggered_by_user_id varchar REFERENCES users(id),
  started_at timestamp NOT NULL DEFAULT now(),
  completed_at timestamp
);

CREATE INDEX IF NOT EXISTS idx_fwc_sync_logs_started_at ON fwc_sync_logs (started_at);
CREATE INDEX IF NOT EXISTS idx_fwc_sync_logs_award_code ON fwc_sync_logs (award_code);

CREATE TABLE IF NOT EXISTS public_holidays (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code varchar(10) NOT NULL DEFAULT 'AU',
  jurisdiction varchar(32) NOT NULL,
  holiday_date varchar(10) NOT NULL,
  name varchar(200) NOT NULL,
  is_part_day boolean NOT NULL DEFAULT false,
  part_day_start varchar(8),
  part_day_end varchar(8),
  is_regional boolean NOT NULL DEFAULT false,
  regional_note varchar(300),
  financial_year varchar(16),
  source varchar(200),
  is_verified boolean NOT NULL DEFAULT false,
  verified_by_user_id varchar REFERENCES users(id),
  verified_at timestamp,
  created_by_user_id varchar REFERENCES users(id),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_public_holidays_key
  ON public_holidays (country_code, jurisdiction, holiday_date, name);
CREATE INDEX IF NOT EXISTS idx_public_holidays_lookup
  ON public_holidays (country_code, jurisdiction, holiday_date);
