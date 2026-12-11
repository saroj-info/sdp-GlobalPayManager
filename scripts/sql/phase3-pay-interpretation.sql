-- Phase 3: Country-agnostic Pay Interpretation Engine, review overrides,
-- auto-invoicing confirmation gate, and Payroll-Ready handoff tables.
-- Strictly additive migration.

CREATE TABLE IF NOT EXISTS timesheet_interpretations (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  timesheet_id varchar NOT NULL REFERENCES timesheets(id) ON DELETE CASCADE,
  contract_id varchar NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  worker_id varchar NOT NULL REFERENCES workers(id),
  business_id varchar NOT NULL REFERENCES businesses(id),
  country_code varchar(10) NOT NULL,
  engine_key varchar(48) NOT NULL,
  instrument_code varchar(64),
  instrument_name varchar(300),
  classification_name varchar(300),
  jurisdiction varchar(32),
  rate_mode varchar(32) NOT NULL DEFAULT 'standard_award',
  currency varchar(8) NOT NULL DEFAULT 'AUD',
  period_start timestamp NOT NULL,
  period_end timestamp NOT NULL,
  status varchar(32) NOT NULL DEFAULT 'needs_review',
  payroll_status varchar(32) NOT NULL DEFAULT 'needs_review',
  invoicing_status varchar(32) NOT NULL DEFAULT 'held_pending_confirmation',
  total_hours numeric(10, 4) NOT NULL DEFAULT 0,
  engine_interpreted_total numeric(12, 2) NOT NULL DEFAULT 0,
  interpreted_pay_total numeric(12, 2) NOT NULL DEFAULT 0,
  contract_pay_total numeric(12, 2) NOT NULL DEFAULT 0,
  variance_amount numeric(12, 2) NOT NULL DEFAULT 0,
  shortfall_amount numeric(12, 2) NOT NULL DEFAULT 0,
  top_up_amount numeric(12, 2) NOT NULL DEFAULT 0,
  payable_total numeric(12, 2) NOT NULL DEFAULT 0,
  has_shortfall boolean NOT NULL DEFAULT false,
  has_warnings boolean NOT NULL DEFAULT false,
  has_manual_overrides boolean NOT NULL DEFAULT false,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  assumptions jsonb,
  override_reason text,
  overridden_by_user_id varchar REFERENCES users(id),
  overridden_at timestamp,
  confirmed_by_user_id varchar REFERENCES users(id),
  confirmed_at timestamp,
  invoiced_at timestamp,
  interpreted_at timestamp NOT NULL DEFAULT now(),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_timesheet_interpretations_timesheet
  ON timesheet_interpretations (timesheet_id);
CREATE INDEX IF NOT EXISTS idx_timesheet_interpretations_country_status
  ON timesheet_interpretations (country_code, status);
CREATE INDEX IF NOT EXISTS idx_timesheet_interpretations_payroll_status
  ON timesheet_interpretations (payroll_status);
CREATE INDEX IF NOT EXISTS idx_timesheet_interpretations_business
  ON timesheet_interpretations (business_id);
CREATE INDEX IF NOT EXISTS idx_timesheet_interpretations_period
  ON timesheet_interpretations (period_start, period_end);

CREATE TABLE IF NOT EXISTS timesheet_interpretation_lines (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  interpretation_id varchar NOT NULL REFERENCES timesheet_interpretations(id) ON DELETE CASCADE,
  timesheet_entry_id varchar,
  work_date varchar(10),
  line_type varchar(24) NOT NULL DEFAULT 'earnings',
  pay_code varchar(48) NOT NULL,
  pay_category varchar(120) NOT NULL,
  units numeric(10, 4) NOT NULL DEFAULT 0,
  unit_type varchar(16) NOT NULL DEFAULT 'hours',
  base_rate numeric(12, 4) NOT NULL DEFAULT 0,
  multiplier numeric(8, 4) NOT NULL DEFAULT 1,
  effective_rate numeric(12, 4) NOT NULL DEFAULT 0,
  amount numeric(12, 2) NOT NULL DEFAULT 0,
  rule_explanation text,
  clause_reference varchar(200),
  is_manual_override boolean NOT NULL DEFAULT false,
  override_note text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_timesheet_interp_lines_interp
  ON timesheet_interpretation_lines (interpretation_id);
CREATE INDEX IF NOT EXISTS idx_timesheet_interp_lines_date
  ON timesheet_interpretation_lines (work_date);
