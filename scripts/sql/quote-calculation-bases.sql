-- Additive and idempotent. Run before deploying code that reads these columns.
BEGIN;
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS presentation_basis varchar(10) NOT NULL DEFAULT 'monthly';
ALTER TABLE country_cost_items ADD COLUMN IF NOT EXISTS basis_cost_keys text[] NOT NULL DEFAULT '{}';
-- Existing quotes keep their snapshotted cost/fee behavior. Country rule bases
-- are configured explicitly in Cost Settings; no historical amounts are rewritten.
COMMIT;
