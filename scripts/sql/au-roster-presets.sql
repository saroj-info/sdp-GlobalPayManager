-- Additive migration: reusable Australian roster / work-pattern presets (FIFO 14:7, 8:6, award-specific learned presets)
CREATE TABLE IF NOT EXISTS au_roster_presets (
  id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  description VARCHAR(300),
  award_code VARCHAR(32),
  pay_cycle VARCHAR(32) NOT NULL DEFAULT 'Weekly',
  days_on INTEGER,
  days_off INTEGER,
  ordinary_daily_limit DECIMAL(5,2) NOT NULL DEFAULT 7.60,
  pattern_shifts JSONB NOT NULL DEFAULT '[]'::jsonb,
  usage_count INTEGER NOT NULL DEFAULT 0,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_user_id VARCHAR REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_au_roster_presets_award ON au_roster_presets(award_code);
CREATE INDEX IF NOT EXISTS idx_au_roster_presets_usage ON au_roster_presets(usage_count DESC);
