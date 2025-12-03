# Character Card V3 数据库设计文档 V3（简化版）

## 设计理念

基于 **原始数据与结构化数据分离** 的架构，同时遵循 **实用主义** 原则：
- 只有真正需要独立查询、有大量数据、或有复杂关系的才建独立表
- 简单的数组和对象直接用 JSONB 存储
- 减少不必要的 JOIN 开销

## 核心架构

### 双表模型

**`character_cards`** - 原始 JSON 数据（唯一可信源）
**`characters`** - 结构化数据（查询优化）

### 什么时候建独立表？

✅ **应该建独立表：**
- `character_assets` - 可能有几十个（表情包），需要按类型查询
- `lorebooks` + `lorebook_entries` - 复杂结构，需要独立管理
- `extensions` - 需要查询、验证、统计

❌ **不需要独立表，用 JSONB：**
- `greetings` - 通常只有 1-5 个，总是和字符一起查询
- `creator_notes_i18n` - 简单的语言映射，很少有超过 3-5 种语言
- `tags`, `source` - 简单数组

---

## 数据库表结构

本设计包含 **7 张核心表**（从原来的 10 张减少到 7 张）：

**原始数据表（1张）:**
1. `character_cards` - 原始 JSON 数据

**结构化数据表（3张）:**
2. `characters` - 字符主表（包含 greetings, notes_i18n 等）
3. `character_assets` - 资产管理（图片、音频等）
4. `lorebooks` - 知识库

**知识库表（1张）:**
5. `lorebook_entries` - 知识库条目（包含 decorators）

**扩展数据表（2张）:**
6. `extensions` - 扩展数据
7. `extension_schemas` - 扩展字段模式

---

### 1. character_cards（原始数据表）

```sql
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
```

---

### 2. characters（结构化字符表）⭐️ 简化版

```sql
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
  tags                        JSONB DEFAULT '[]'::jsonb,                    -- 标签数组
  source                      JSONB DEFAULT '[]'::jsonb,                    -- 来源数组

  -- 问候语 - 使用 JSONB 数组 ⭐️ 简化
  first_mes                   TEXT NOT NULL DEFAULT '',
  alternate_greetings         JSONB DEFAULT '[]'::jsonb,                    -- 文本数组
  group_only_greetings        JSONB DEFAULT '[]'::jsonb,                    -- 文本数组

  -- 多语言备注 - 使用 JSONB 对象 ⭐️ 简化
  creator_notes               TEXT NOT NULL DEFAULT '',                     -- 英文默认
  creator_notes_multilingual  JSONB DEFAULT '{}'::jsonb,                    -- {lang: text}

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

-- 全文搜索（PostgreSQL）
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_characters_name_trgm ON characters USING GIN(name gin_trgm_ops);
CREATE INDEX idx_characters_description_trgm ON characters USING GIN(description gin_trgm_ops);

-- COMMENT
COMMENT ON COLUMN characters.alternate_greetings IS '备选问候语数组，例如: ["Hi!", "Hello there!"]';
COMMENT ON COLUMN characters.group_only_greetings IS '仅限群组的问候语数组';
COMMENT ON COLUMN characters.creator_notes_multilingual IS '多语言备注对象，例如: {"zh": "中文备注", "ja": "日本語"}';
```

---

### 3. character_assets（资产表）

**保留独立表**，因为：
- 可能有几十个资产（表情包）
- 需要按类型查询
- 需要排序和管理

```sql
CREATE TABLE character_assets (
  -- 主键
  id              BIGSERIAL PRIMARY KEY,

  -- 外键
  character_id    BIGINT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,

  -- 资产信息
  asset_type      VARCHAR(50) NOT NULL,  -- 'icon', 'background', 'emotion', 'user_icon', 'x_*'
  uri             TEXT NOT NULL,
  name            VARCHAR(255) NOT NULL,
  ext             VARCHAR(20) NOT NULL,
  order_index     INTEGER NOT NULL DEFAULT 0,

  -- 元数据（可选）
  file_size       BIGINT,                -- 文件大小（字节）
  width           INTEGER,               -- 图片宽度
  height          INTEGER,               -- 图片高度
  mime_type       VARCHAR(100),          -- MIME 类型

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
```

---

### 4. lorebooks（知识库表）

```sql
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
```

---

### 5. lorebook_entries（知识库条目表）⭐️ 简化版

**装饰器合并到主表**，用 JSONB 存储：

```sql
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
  keys                  JSONB NOT NULL,           -- 主键数组
  secondary_keys        JSONB,                    -- 次要键数组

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

  -- 装饰器 - 使用 JSONB 数组 ⭐️ 简化
  decorators            JSONB DEFAULT '[]'::jsonb,
  -- 格式: [
  --   {"name": "activate_only_after", "value": "5"},
  --   {"name": "depth", "value": "0", "fallback": {"name": "position", "value": "before_char"}}
  -- ]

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
```

---

### 6. extensions（扩展数据表）

```sql
CREATE TABLE extensions (
  -- 主键
  id                    BIGSERIAL PRIMARY KEY,

  -- 实体类型和 ID（多态关联）
  entity_type           VARCHAR(50) NOT NULL,   -- 'character', 'lorebook', 'lorebook_entry'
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
```

---

### 7. extension_schemas（扩展模式表）

```sql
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
  display_name          VARCHAR(255),
  description           TEXT,
  example_value         TEXT,

  -- 系统字段
  created_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deprecated_at         TIMESTAMP WITH TIME ZONE,

  CONSTRAINT chk_schema_entity_type CHECK (entity_type IN ('character', 'lorebook', 'lorebook_entry')),
  CONSTRAINT chk_schema_value_type CHECK (value_type IN ('string', 'number', 'boolean', 'json', 'text'))
);

CREATE INDEX idx_extension_schemas_app ON extension_schemas(app_name, app_version);
CREATE INDEX idx_extension_schemas_entity ON extension_schemas(entity_type);
CREATE UNIQUE INDEX uq_extension_schemas
  ON extension_schemas(app_name, app_version, entity_type, extension_key);
```

---

## 数据关系图

```
character_cards (1) ──── (1) characters
                              │
                              ├── (*) character_assets
                              ├── (0..1) lorebooks ──── (*) lorebook_entries
                              └── (*) extensions

extensions ←──── extension_schemas (模式定义)
```

---

## 解析函数（简化版）

```sql
CREATE OR REPLACE FUNCTION parse_character_card(card_id BIGINT)
RETURNS BIGINT AS $$
DECLARE
  v_data JSONB;
  v_character_id BIGINT;
BEGIN
  SELECT raw_data INTO v_data FROM character_cards WHERE id = card_id;

  -- 插入结构化字符数据
  INSERT INTO characters (
    character_card_id, name, description, nickname, creator, character_version,
    tags, source, first_mes, alternate_greetings, group_only_greetings,
    creator_notes, creator_notes_multilingual,
    system_prompt, post_history_instructions, personality, scenario, mes_example,
    creation_date, modification_date
  )
  SELECT
    card_id,
    v_data->'data'->>'name',
    COALESCE(v_data->'data'->>'description', ''),
    v_data->'data'->>'nickname',
    COALESCE(v_data->'data'->>'creator', ''),
    COALESCE(v_data->'data'->>'character_version', ''),
    COALESCE(v_data->'data'->'tags', '[]'::jsonb),
    COALESCE(v_data->'data'->'source', '[]'::jsonb),
    COALESCE(v_data->'data'->>'first_mes', ''),
    COALESCE(v_data->'data'->'alternate_greetings', '[]'::jsonb),
    COALESCE(v_data->'data'->'group_only_greetings', '[]'::jsonb),
    COALESCE(v_data->'data'->>'creator_notes', ''),
    COALESCE(v_data->'data'->'creator_notes_multilingual', '{}'::jsonb),
    COALESCE(v_data->'data'->>'system_prompt', ''),
    COALESCE(v_data->'data'->>'post_history_instructions', ''),
    COALESCE(v_data->'data'->>'personality', ''),
    COALESCE(v_data->'data'->>'scenario', ''),
    COALESCE(v_data->'data'->>'mes_example', ''),
    (v_data->'data'->>'creation_date')::BIGINT,
    (v_data->'data'->>'modification_date')::BIGINT
  RETURNING id INTO v_character_id;

  -- 插入资产
  INSERT INTO character_assets (character_id, asset_type, uri, name, ext, order_index)
  SELECT
    v_character_id,
    asset->>'type',
    asset->>'uri',
    asset->>'name',
    asset->>'ext',
    idx - 1
  FROM jsonb_array_elements(
    COALESCE(
      v_data->'data'->'assets',
      '[{"type":"icon","uri":"ccdefault:","name":"main","ext":"png"}]'::jsonb
    )
  ) WITH ORDINALITY AS t(asset, idx);

  -- 解析知识库（如果存在）
  IF v_data->'data'->'character_book' IS NOT NULL THEN
    PERFORM parse_character_lorebook(v_character_id, v_data->'data'->'character_book');
  END IF;

  -- 标记为已解析
  UPDATE character_cards SET is_parsed = true, parsed_at = CURRENT_TIMESTAMP
  WHERE id = card_id;

  RETURN v_character_id;
END;
$$ LANGUAGE plpgsql;
```

---

## 常用查询示例

### 1. 查询字符及其问候语

```sql
-- 简单！所有数据都在一张表里
SELECT
  id,
  name,
  first_mes,
  alternate_greetings,
  group_only_greetings,
  creator_notes_multilingual
FROM characters
WHERE id = $1;

-- 不再需要 JOIN！
```

### 2. 查询特定语言的备注

```sql
-- 使用 JSONB 操作符
SELECT
  name,
  COALESCE(
    creator_notes_multilingual->>$2,  -- 尝试获取指定语言
    creator_notes                      -- 回退到英文
  ) as notes
FROM characters
WHERE id = $1;

-- 例如: $2 = 'zh' 获取中文备注
```

### 3. 查询有特定标签的字符

```sql
SELECT c.*
FROM characters c
WHERE c.tags @> '["anime"]'::jsonb;
```

### 4. 查询字符的所有问候语（展开数组）

```sql
SELECT
  c.name,
  'first' as greeting_type,
  c.first_mes as greeting_text,
  0 as order_index
FROM characters c
WHERE c.id = $1

UNION ALL

SELECT
  c.name,
  'alternate',
  greeting,
  idx - 1
FROM characters c,
  jsonb_array_elements_text(c.alternate_greetings) WITH ORDINALITY AS t(greeting, idx)
WHERE c.id = $1

UNION ALL

SELECT
  c.name,
  'group_only',
  greeting,
  idx - 1
FROM characters c,
  jsonb_array_elements_text(c.group_only_greetings) WITH ORDINALITY AS t(greeting, idx)
WHERE c.id = $1;
```

### 5. 导出完整字符卡片

```sql
-- 最简单：直接返回原始 JSON
SELECT raw_data FROM character_cards WHERE id = $1;
```

---

## 触发器

```sql
-- 自动更新 updated_at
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

CREATE TRIGGER trg_assets_updated_at
  BEFORE UPDATE ON character_assets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_lorebooks_updated_at
  BEFORE UPDATE ON lorebooks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_entries_updated_at
  BEFORE UPDATE ON lorebook_entries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_extensions_updated_at
  BEFORE UPDATE ON extensions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

---

## 表结构对比

| 特性 | V2 设计 | V3 设计（简化版） |
|------|---------|-------------------|
| 总表数 | 10 张 | **7 张** ✅ |
| character_greetings | 独立表 | **JSONB 数组** ✅ |
| creator_notes_i18n | 独立表 | **JSONB 对象** ✅ |
| lorebook_entry_decorators | 独立表 | **JSONB 数组** ✅ |
| 查询复杂度 | 需要多次 JOIN | **单表查询** ✅ |
| 问候语查询 | JOIN 表 | **直接访问字段** ✅ |
| 多语言备注 | JOIN 表 | **JSONB 操作符** ✅ |

---

## 优缺点分析

### ✅ V3 简化设计的优势

1. **更少的表** - 从 10 张减少到 7 张
2. **更少的 JOIN** - 大部分查询是单表查询
3. **更快的查询** - 减少 JOIN 开销
4. **更简单的代码** - 不需要处理多表关联
5. **更好的局部性** - 相关数据存储在一起

### ⚠️ 潜在的劣势

1. **数组操作** - 更新数组元素需要 JSONB 操作
2. **索引限制** - 不能对数组中的单个元素建立常规索引（但可以用 GIN 索引）
3. **类型检查** - JSONB 是弱类型，需要应用层验证

### 🎯 什么时候用独立表 vs JSONB？

| 场景 | 推荐方案 | 原因 |
|------|----------|------|
| 数据量小（< 10 项） | **JSONB** | 减少 JOIN，简化查询 |
| 总是一起查询 | **JSONB** | 局部性好，性能更好 |
| 很少单独查询 | **JSONB** | 不需要独立索引 |
| 数据量大（> 20 项） | **独立表** | 更好的索引和管理 |
| 需要复杂查询 | **独立表** | 支持更复杂的 SQL |
| 有复杂关系 | **独立表** | 外键和约束 |

---

## 实际应用示例

### 添加问候语

```sql
-- V2 设计（需要 INSERT 到独立表）
INSERT INTO character_greetings (character_id, greeting_text, greeting_type, order_index)
VALUES (1, 'Hello!', 'alternate', 1);

-- V3 设计（JSONB 数组操作）
UPDATE characters
SET alternate_greetings = alternate_greetings || '["Hello!"]'::jsonb
WHERE id = 1;
```

### 添加多语言备注

```sql
-- V2 设计（需要 INSERT 到独立表）
INSERT INTO character_creator_notes_i18n (character_id, language_code, notes)
VALUES (1, 'zh', '这是中文备注');

-- V3 设计（JSONB 对象操作）
UPDATE characters
SET creator_notes_multilingual = jsonb_set(
  creator_notes_multilingual,
  '{zh}',
  '"这是中文备注"'::jsonb
)
WHERE id = 1;
```

### 添加装饰器

```sql
-- V2 设计（需要 INSERT 到独立表）
INSERT INTO lorebook_entry_decorators (entry_id, decorator_name, decorator_value)
VALUES (1, 'depth', '0');

-- V3 设计（JSONB 数组操作）
UPDATE lorebook_entries
SET decorators = decorators || '[{"name": "depth", "value": "0"}]'::jsonb
WHERE id = 1;
```

---

## 总结

### 🎯 核心改进

**从 10 张表减少到 7 张表**
- 移除 `character_greetings` 表 → 合并到 `characters.alternate_greetings` (JSONB)
- 移除 `character_creator_notes_i18n` 表 → 合并到 `characters.creator_notes_multilingual` (JSONB)
- 移除 `lorebook_entry_decorators` 表 → 合并到 `lorebook_entries.decorators` (JSONB)

### ✨ 优势

1. **简化架构** - 更少的表，更容易理解
2. **提高性能** - 减少 JOIN 操作
3. **简化代码** - 不需要处理多表关联
4. **保持灵活性** - JSONB 支持灵活的数据结构
5. **原始数据保护** - `character_cards` 仍然保存完整 JSON

### 🎨 适用场景

- ✅ 中小型应用（< 100万字符卡片）
- ✅ 查询性能优先
- ✅ 简化开发和维护
- ✅ PostgreSQL 数据库

该设计是 **实用主义** 和 **性能优化** 的完美平衡！
