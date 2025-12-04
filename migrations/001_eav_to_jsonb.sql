-- Migration: EAV to JSONB
-- Description: Migrate extension storage from EAV pattern to JSONB
-- Author: CCv3 System
-- Date: 2025-01-XX

-- ============================================================================
-- STEP 1: Create new JSONB table
-- ============================================================================

CREATE TABLE extensions_jsonb (
  id BIGSERIAL PRIMARY KEY,
  entity_type VARCHAR(50) NOT NULL,
  entity_id BIGINT NOT NULL,
  app_name VARCHAR(100) NOT NULL,

  -- Core: JSONB column for all extension data
  extension_data JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Metadata
  is_public BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  -- Unique constraint
  UNIQUE(entity_type, entity_id, app_name)
);

-- ============================================================================
-- STEP 2: Create indexes
-- ============================================================================

-- Entity lookup (most common query)
CREATE INDEX idx_extensions_jsonb_entity
ON extensions_jsonb (entity_type, entity_id);

-- GIN index for JSONB queries
CREATE INDEX idx_extensions_jsonb_data
ON extensions_jsonb USING GIN (extension_data);

-- App name filter
CREATE INDEX idx_extensions_jsonb_app
ON extensions_jsonb (app_name);

-- Public extensions
CREATE INDEX idx_extensions_jsonb_public
ON extensions_jsonb (entity_type, is_public)
WHERE is_public = TRUE;

-- ============================================================================
-- STEP 3: Create trigger for updated_at
-- ============================================================================

CREATE OR REPLACE FUNCTION update_extensions_jsonb_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER extensions_jsonb_updated_at
BEFORE UPDATE ON extensions_jsonb
FOR EACH ROW
EXECUTE FUNCTION update_extensions_jsonb_updated_at();

-- ============================================================================
-- STEP 4: Migrate data from EAV to JSONB
-- ============================================================================

-- This query aggregates all extension rows for each entity+app combination
-- into a single JSONB object
INSERT INTO extensions_jsonb (entity_type, entity_id, app_name, extension_data, is_public, created_at, updated_at)
SELECT
  entity_type,
  entity_id,
  app_name,
  -- Aggregate all key-value pairs into a single JSONB object
  jsonb_object_agg(
    extension_key,
    CASE
      -- Convert each value type to JSONB
      WHEN value_type = 'string' THEN to_jsonb(value_string)
      WHEN value_type = 'text' THEN to_jsonb(value_text)
      WHEN value_type = 'number' THEN to_jsonb(value_number)
      WHEN value_type = 'boolean' THEN to_jsonb(value_boolean)
      WHEN value_type = 'json' THEN value_json
      ELSE NULL
    END
  ) FILTER (WHERE extension_key IS NOT NULL) as extension_data,
  -- Use AND logic for is_public (if any is private, result is private)
  bool_and(COALESCE(is_public, true)) as is_public,
  MIN(created_at) as created_at,
  MAX(updated_at) as updated_at
FROM extensions
GROUP BY entity_type, entity_id, app_name;

-- ============================================================================
-- STEP 5: Verification
-- ============================================================================

-- Check row counts
DO $$
DECLARE
  old_count INTEGER;
  new_count INTEGER;
  eav_distinct_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO old_count FROM extensions;
  SELECT COUNT(*) INTO new_count FROM extensions_jsonb;
  SELECT COUNT(DISTINCT (entity_type, entity_id, app_name)) INTO eav_distinct_count FROM extensions;

  RAISE NOTICE 'EAV table rows: %', old_count;
  RAISE NOTICE 'JSONB table rows: %', new_count;
  RAISE NOTICE 'EAV distinct entities: %', eav_distinct_count;

  IF new_count != eav_distinct_count THEN
    RAISE EXCEPTION 'Migration failed: row count mismatch. Expected %, got %', eav_distinct_count, new_count;
  END IF;

  RAISE NOTICE 'Migration verification passed!';
END $$;

-- ============================================================================
-- STEP 6: Rename tables (FINAL STEP - DO THIS AFTER TESTING!)
-- ============================================================================

-- IMPORTANT: Only run this after thorough testing!
-- Uncomment the following lines when ready to switch:

-- BEGIN;
--   -- Rename old table to backup
--   ALTER TABLE extensions RENAME TO extensions_eav_backup;
--
--   -- Rename new table to production name
--   ALTER TABLE extensions_jsonb RENAME TO extensions;
--
--   -- Update indexes names
--   ALTER INDEX idx_extensions_jsonb_entity RENAME TO idx_extensions_entity;
--   ALTER INDEX idx_extensions_jsonb_data RENAME TO idx_extensions_data;
--   ALTER INDEX idx_extensions_jsonb_app RENAME TO idx_extensions_app;
--   ALTER INDEX idx_extensions_jsonb_public RENAME TO idx_extensions_public;
--
--   -- Update trigger name
--   DROP TRIGGER extensions_jsonb_updated_at ON extensions;
--   CREATE TRIGGER extensions_updated_at
--   BEFORE UPDATE ON extensions
--   FOR EACH ROW
--   EXECUTE FUNCTION update_extensions_jsonb_updated_at();
-- COMMIT;

-- ============================================================================
-- STEP 7: Cleanup (ONLY AFTER CONFIRMING EVERYTHING WORKS!)
-- ============================================================================

-- Wait at least 1 week after migration before running this!
-- DROP TABLE extensions_eav_backup;

-- ============================================================================
-- Rollback Plan
-- ============================================================================

-- If something goes wrong, rollback with:
-- BEGIN;
--   DROP TABLE extensions_jsonb;
--   -- Old table is still intact as 'extensions'
-- COMMIT;

-- ============================================================================
-- Sample Queries to Test
-- ============================================================================

-- Test 1: Get all extensions for an entity
-- SELECT extension_data FROM extensions_jsonb
-- WHERE entity_type = 'character' AND entity_id = 1;

-- Test 2: Query by field value
-- SELECT entity_id FROM extensions_jsonb
-- WHERE entity_type = 'character'
--   AND app_name = 'sillytavern'
--   AND extension_data->>'age' = '25';

-- Test 3: Range query
-- SELECT entity_id FROM extensions_jsonb
-- WHERE entity_type = 'character'
--   AND (extension_data->>'age')::int BETWEEN 20 AND 30;

-- Test 4: Check key exists
-- SELECT entity_id FROM extensions_jsonb
-- WHERE entity_type = 'character'
--   AND extension_data ? 'age';

-- Test 5: Multiple fields
-- SELECT entity_id FROM extensions_jsonb
-- WHERE entity_type = 'character'
--   AND extension_data->>'age' = '25'
--   AND extension_data->>'mood' = 'happy';
