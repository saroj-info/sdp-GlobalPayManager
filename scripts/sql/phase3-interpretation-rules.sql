-- Phase 3.1: Admin-configurable Pay Interpretation Rules per country, instrument, and employment basis.
-- Strictly additive migration.

CREATE TABLE IF NOT EXISTS pay_interpretation_rules (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code varchar(10) NOT NULL DEFAULT 'AU',
  instrument_code varchar(64) NOT NULL,
  employment_basis varchar(24) NOT NULL DEFAULT 'all',
  ordinary_daily_limit numeric(6, 2) NOT NULL DEFAULT 7.60,
  ordinary_weekly_limit numeric(6, 2) DEFAULT 38.00,
  ot_first_hours numeric(6, 2) NOT NULL DEFAULT 2.00,
  mult_ordinary_pct numeric(8, 3),
  mult_ot1_pct numeric(8, 3),
  mult_ot2_pct numeric(8, 3),
  mult_sat_pct numeric(8, 3),
  mult_sun_pct numeric(8, 3),
  mult_ph_pct numeric(8, 3),
  mult_afternoon_pct numeric(8, 3),
  mult_night_pct numeric(8, 3),
  shift_start_afternoon integer NOT NULL DEFAULT 12,
  shift_start_night integer NOT NULL DEFAULT 18,
  include_shift_premium boolean NOT NULL DEFAULT false,
  clause_notes text,
  is_verified boolean NOT NULL DEFAULT false,
  verified_by_user_id varchar REFERENCES users(id),
  verified_at timestamp,
  updated_by_user_id varchar REFERENCES users(id),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pay_interp_rules_key
  ON pay_interpretation_rules (country_code, instrument_code, employment_basis);
CREATE INDEX IF NOT EXISTS idx_pay_interp_rules_instrument
  ON pay_interpretation_rules (country_code, instrument_code);
