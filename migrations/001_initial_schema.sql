-- CCv3 System Initial Schema Migration
-- Version: 1.0.0
-- Description: Creates all tables for Character Card V3 system

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- 1. character_cards (原始数据表)
-- =============================================================================

CREATE TABLE character_cards (
  -- 主键
  id                    BIGSERIAL PRIMARY KEY,

  -- 原始 JSON 数据（完整的 CCv3 对象）
  raw_data              JSONB NOT NULL,

  -- 快速访问字段（生成列）
  spec                  VARCHAR(50) GENERATED ALWAYS AS (raw_data->>'spec') STORED,
  spec_version          VARCHAR(20) GENERATED ALWAYS AS (raw_data->>'spec_version') STORED,
  name                  VARCHAR(255) GENERATED ALWAYS AS (raw_data->'data'->>'name') STORED,
  creator               VARCHAR(255) GENERATED ALWAYS AS (raw_data->'data'->>'creator') STORED,

  -- 数据来源
  import_format         VARCHAR(20) NOT NULL,  -- 'json', 'png', 'apng', 'charx'
  import_source         TEXT,

  -- 数据完整性
  data_hash             VARCHAR(64) NOT NULL,  -- SHA-256

  -- 解析状态
  is_parsed             BOOLEAN NOT NULL DEFAULT false,
  parse_error           TEXT,
  parsed_at             TIMESTAMP WITH TIME ZONE,

  -- 系统字段
  created_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at            TIMESTAMP WITH TIME ZONE,

  CONSTRAINT chk_import_format CHECK (import_format IN ('json', 'png', 'apng', 'charx'))
);

-- 索引
CREATE INDEX idx_character_cards_name ON character_cards(name) WHERE deleted_at IS NULL;
CREATE INDEX idx_character_cards_creator ON character_cards(creator) WHERE deleted_at IS NULL;
CREATE INDEX idx_character_cards_hash ON character_cards(data_hash);
CREATE INDEX idx_character_cards_parsed ON character_cards(is_parsed) WHERE is_parsed = false;
CREATE INDEX idx_character_cards_raw_data ON character_cards USING GIN(raw_data);

-- 自动计算哈希
CREATE OR REPLACE FUNCTION calculate_character_card_hash()
RETURNS TRIGGER AS $$
BEGIN
  NEW.data_hash = encode(digest(NEW.raw_data::text, 'sha256'), 'hex');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_character_cards_hash
  BEFORE INSERT OR UPDATE OF raw_data ON character_cards
  FOR EACH ROW EXECUTE FUNCTION calculate_character_card_hash();

-- =============================================================================
-- 2. characters (结构化字符表)
-- =============================================================================

CREATE TABLE characters (
  -- 主键
  id                          BIGSERIAL PRIMARY KEY,

  -- 外键：关联原始数据
  character_card_id           BIGINT NOT NULL REFERENCES character_cards(id) ON DELETE CASCADE,

  -- 基本信息
  name                        VARCHAR(255) NOT NULL,
  description                 TEXT NOT NULL DEFAULT '',
  nickname                    VARCHAR(255),
  creator                     VARCHAR(255) NOT NULL DEFAULT '',
  character_version           VARCHAR(50) NOT NULL DEFAULT '',

  -- 简单数组/对象 - 使用 JSONB
  tags                        JSONB DEFAULT '[]'::jsonb,
  source                      JSONB DEFAULT '[]'::jsonb,

  -- 问候语 - 使用 JSONB 数组
  first_mes                   TEXT NOT NULL DEFAULT '',
  alternate_greetings         JSONB DEFAULT '[]'::jsonb,
  group_only_greetings        JSONB DEFAULT '[]'::jsonb,

  -- 多语言备注 - 使用 JSONB 对象
  creator_notes               TEXT NOT NULL DEFAULT '',
  creator_notes_multilingual  JSONB DEFAULT '{}'::jsonb,

  -- 提示词相关
  system_prompt               TEXT NOT NULL DEFAULT '',
  post_history_instructions   TEXT NOT NULL DEFAULT '',
  personality                 TEXT NOT NULL DEFAULT '',
  scenario                    TEXT NOT NULL DEFAULT '',
  mes_example                 TEXT NOT NULL DEFAULT '',

  -- 时间戳
  creation_date               BIGINT,
  modification_date           BIGINT,

  -- 系统字段
  created_at                  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at                  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT uq_characters_card_id UNIQUE (character_card_id)
);

-- 索引
CREATE INDEX idx_characters_card_id ON characters(character_card_id);
CREATE INDEX idx_characters_name ON characters(name);
CREATE INDEX idx_characters_creator ON characters(creator);
CREATE INDEX idx_characters_tags ON characters USING GIN(tags);
CREATE INDEX idx_characters_created_at ON characters(created_at);

-- 全文搜索
CREATE INDEX idx_characters_name_trgm ON characters USING GIN(name gin_trgm_ops);
CREATE INDEX idx_characters_description_trgm ON characters USING GIN(description gin_trgm_ops);

-- COMMENT
COMMENT ON COLUMN characters.alternate_greetings IS '备选问候语数组，例如: ["Hi!", "Hello there!"]';
COMMENT ON COLUMN characters.group_only_greetings IS '仅限群组的问候语数组';
COMMENT ON COLUMN characters.creator_notes_multilingual IS '多语言备注对象，例如: {"zh": "中文备注", "ja": "日本語"}';

-- =============================================================================
-- 3. character_assets (资产表)
-- =============================================================================

CREATE TABLE character_assets (
  -- 主键
  id              BIGSERIAL PRIMARY KEY,

  -- 外键
  character_id    BIGINT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,

  -- 资产信息
  asset_type      VARCHAR(50) NOT NULL,
  uri             TEXT NOT NULL,
  name            VARCHAR(255) NOT NULL,
  ext             VARCHAR(20) NOT NULL,
  order_index     INTEGER NOT NULL DEFAULT 0,

  -- 元数据（可选）
  file_size       BIGINT,
  width           INTEGER,
  height          INTEGER,
  mime_type       VARCHAR(100),

  -- 系统字段
  created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT chk_ext_lowercase CHECK (ext = LOWER(ext))
);

-- 索引
CREATE INDEX idx_assets_character_id ON character_assets(character_id);
CREATE INDEX idx_assets_type ON character_assets(character_id, asset_type);
CREATE INDEX idx_assets_name ON character_assets(character_id, asset_type, name);

-- 唯一约束：每个字符只能有一个 main icon
CREATE UNIQUE INDEX idx_assets_main_icon
  ON character_assets(character_id)
  WHERE asset_type = 'icon' AND name = 'main';

-- =============================================================================
-- 4. lorebooks (知识库表)
-- =============================================================================

CREATE TABLE lorebooks (
  -- 主键
  id                    BIGSERIAL PRIMARY KEY,

  -- 外键
  character_id          BIGINT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,

  -- 基本信息
  name                  VARCHAR(255),
  description           TEXT,

  -- 配置
  scan_depth            INTEGER,
  token_budget          INTEGER,
  recursive_scanning    BOOLEAN,

  -- 系统字段
  created_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT chk_scan_depth CHECK (scan_depth IS NULL OR scan_depth > 0),
  CONSTRAINT chk_token_budget CHECK (token_budget IS NULL OR token_budget > 0),
  CONSTRAINT uq_lorebooks_character UNIQUE (character_id)
);

CREATE INDEX idx_lorebooks_character_id ON lorebooks(character_id);

-- =============================================================================
-- 5. lorebook_entries (知识库条目表)
-- =============================================================================

CREATE TABLE lorebook_entries (
  -- 主键
  id                    BIGSERIAL PRIMARY KEY,

  -- 外键
  lorebook_id           BIGINT NOT NULL REFERENCES lorebooks(id) ON DELETE CASCADE,

  -- 标识
  entry_id              VARCHAR(255),
  name                  VARCHAR(255),
  comment               TEXT,

  -- 匹配键
  keys                  JSONB NOT NULL,
  secondary_keys        JSONB,

  -- 内容
  content               TEXT NOT NULL,

  -- 配置
  enabled               BOOLEAN NOT NULL DEFAULT true,
  use_regex             BOOLEAN NOT NULL DEFAULT false,
  case_sensitive        BOOLEAN,
  constant              BOOLEAN,
  selective             BOOLEAN,

  insertion_order       INTEGER NOT NULL,
  priority              INTEGER,
  position              VARCHAR(50),

  -- 装饰器 - 使用 JSONB 数组
  decorators            JSONB DEFAULT '[]'::jsonb,

  -- 系统字段
  created_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT chk_position CHECK (position IS NULL OR position IN ('before_char', 'after_char'))
);

-- 索引
CREATE INDEX idx_entries_lorebook_id ON lorebook_entries(lorebook_id);
CREATE INDEX idx_entries_enabled ON lorebook_entries(lorebook_id, enabled);
CREATE INDEX idx_entries_insertion_order ON lorebook_entries(lorebook_id, insertion_order);
CREATE INDEX idx_entries_keys ON lorebook_entries USING GIN(keys);
CREATE INDEX idx_entries_decorators ON lorebook_entries USING GIN(decorators);

COMMENT ON COLUMN lorebook_entries.decorators IS '装饰器数组，例如: [{"name": "depth", "value": "0"}]';

-- =============================================================================
-- 6. extensions (扩展数据表)
-- =============================================================================

CREATE TABLE extensions (
  -- 主键
  id                    BIGSERIAL PRIMARY KEY,

  -- 实体类型和 ID（多态关联）
  entity_type           VARCHAR(50) NOT NULL,
  entity_id             BIGINT NOT NULL,

  -- 扩展标识
  app_name              VARCHAR(100) NOT NULL,
  extension_key         VARCHAR(255) NOT NULL,

  -- 数据类型和值
  value_type            VARCHAR(20) NOT NULL,
  value_string          VARCHAR(1000),
  value_text            TEXT,
  value_number          NUMERIC,
  value_boolean         BOOLEAN,
  value_json            JSONB,

  -- 元数据
  description           TEXT,
  is_public             BOOLEAN DEFAULT true,
  schema_version        VARCHAR(20),

  -- 系统字段
  created_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT chk_entity_type CHECK (entity_type IN ('character', 'lorebook', 'lorebook_entry')),
  CONSTRAINT chk_value_type CHECK (value_type IN ('string', 'number', 'boolean', 'json', 'text')),
  CONSTRAINT chk_value_not_null CHECK (
    (value_type = 'string' AND value_string IS NOT NULL) OR
    (value_type = 'text' AND value_text IS NOT NULL) OR
    (value_type = 'number' AND value_number IS NOT NULL) OR
    (value_type = 'boolean' AND value_boolean IS NOT NULL) OR
    (value_type = 'json' AND value_json IS NOT NULL)
  )
);

-- 索引
CREATE INDEX idx_extensions_entity ON extensions(entity_type, entity_id);
CREATE INDEX idx_extensions_app ON extensions(app_name);
CREATE INDEX idx_extensions_key ON extensions(entity_type, entity_id, app_name, extension_key);
CREATE INDEX idx_extensions_json ON extensions USING GIN(value_json) WHERE value_type = 'json';

CREATE UNIQUE INDEX uq_extensions_entity_app_key
  ON extensions(entity_type, entity_id, app_name, extension_key);

-- =============================================================================
-- 7. extension_schemas (扩展模式表)
-- =============================================================================

CREATE TABLE extension_schemas (
  -- 主键
  id                    BIGSERIAL PRIMARY KEY,

  -- 应用信息
  app_name              VARCHAR(100) NOT NULL,
  app_version           VARCHAR(20) NOT NULL,

  -- 适用的实体类型
  entity_type           VARCHAR(50) NOT NULL,

  -- 扩展字段定义
  extension_key         VARCHAR(255) NOT NULL,
  value_type            VARCHAR(20) NOT NULL,

  -- 验证规则
  is_required           BOOLEAN DEFAULT false,
  default_value         TEXT,
  validation_rules      JSONB,

  -- 文档
  label                 VARCHAR(255),
  description           TEXT,
  examples              JSONB,

  -- 系统字段
  created_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT chk_schema_entity_type CHECK (entity_type IN ('character', 'lorebook', 'lorebook_entry')),
  CONSTRAINT chk_schema_value_type CHECK (value_type IN ('string', 'number', 'boolean', 'json', 'text'))
);

-- 索引
CREATE INDEX idx_extension_schemas_app ON extension_schemas(app_name, app_version);
CREATE INDEX idx_extension_schemas_entity_key ON extension_schemas(entity_type, extension_key);

CREATE UNIQUE INDEX uq_extension_schemas
  ON extension_schemas(app_name, app_version, entity_type, extension_key);

-- =============================================================================
-- Triggers for updated_at
-- =============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_character_cards_updated_at
  BEFORE UPDATE ON character_cards
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_characters_updated_at
  BEFORE UPDATE ON characters
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_character_assets_updated_at
  BEFORE UPDATE ON character_assets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_lorebooks_updated_at
  BEFORE UPDATE ON lorebooks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_lorebook_entries_updated_at
  BEFORE UPDATE ON lorebook_entries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_extensions_updated_at
  BEFORE UPDATE ON extensions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_extension_schemas_updated_at
  BEFORE UPDATE ON extension_schemas
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- Schema Info
-- =============================================================================

-- Table comments
COMMENT ON TABLE character_cards IS '原始 CCv3 JSON 数据存储（单一可信源）';
COMMENT ON TABLE characters IS '结构化字符数据（查询优化）';
COMMENT ON TABLE character_assets IS '字符资产（图片、音频等）';
COMMENT ON TABLE lorebooks IS '知识库';
COMMENT ON TABLE lorebook_entries IS '知识库条目';
COMMENT ON TABLE extensions IS '扩展数据（EAV 模型）';
COMMENT ON TABLE extension_schemas IS '扩展字段模式定义';
