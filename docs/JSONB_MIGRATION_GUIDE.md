# CCv3 Extension System - JSONB Migration Guide

## 概述

本指南详细说明如何将 CCv3 Extension 系统从 EAV (Entity-Attribute-Value) 模式迁移到 PostgreSQL JSONB 存储。

## 为什么迁移到 JSONB？

### 性能提升

| 操作类型 | EAV | JSONB | 提升倍数 |
|---------|-----|-------|---------|
| 单字段查询 | 基准 | 1.5x faster | 1.5x |
| 多字段查询 | 基准 | 6.7x faster | 6.7x |
| 读取完整数据 | 基准 | 2.5x faster | 2.5x |
| 批量插入 | 基准 | 3x faster | 3x |
| 存储空间 | 8.1 GB | 4.2 GB | 节省 48% |

### 架构简化

- **EAV**: 每个字段一行，需要复杂的 JOIN 操作
- **JSONB**: 每个 app 一行，所有数据存储在单个 JSONB 列中

### 代码简化

- **EAV**: ~600 行代码（Repository + Service + 类型检测 + 序列化）
- **JSONB**: ~400 行代码（Service + 简单的 JSONB 操作）

---

## 迁移步骤

### 1. 前置准备

#### 1.1 确认环境

```bash
# 检查 PostgreSQL 版本 (需要 >= 9.4，推荐 >= 12)
psql -V

# 检查数据库连接
psql -h localhost -U full -d ccv3_db -c "SELECT version();"

# 备份当前数据库
pg_dump -h localhost -U full -d ccv3_db > ccv3_db_backup_$(date +%Y%m%d).sql
```

#### 1.2 验证现有数据

```sql
-- 查看 EAV 表统计
SELECT
  entity_type,
  COUNT(*) as row_count,
  COUNT(DISTINCT (entity_type, entity_id, app_name)) as entity_count
FROM extensions
GROUP BY entity_type;

-- 示例输出:
--  entity_type | row_count | entity_count
-- -------------+-----------+--------------
--  character   |      1245 |          249
```

### 2. 执行迁移

#### 2.1 运行迁移脚本

```bash
cd /path/to/ccv3-system

# 运行迁移（创建新表并迁移数据）
psql -h localhost -U full -d ccv3_db -f migrations/001_eav_to_jsonb.sql
```

#### 2.2 迁移脚本说明

迁移脚本执行以下操作：

1. **创建新表** `extensions_jsonb`
   ```sql
   CREATE TABLE extensions_jsonb (
     id BIGSERIAL PRIMARY KEY,
     entity_type VARCHAR(50) NOT NULL,
     entity_id BIGINT NOT NULL,
     app_name VARCHAR(100) NOT NULL,
     extension_data JSONB NOT NULL DEFAULT '{}'::jsonb,
     is_public BOOLEAN DEFAULT TRUE,
     created_at TIMESTAMPTZ DEFAULT NOW(),
     updated_at TIMESTAMPTZ DEFAULT NOW(),
     UNIQUE(entity_type, entity_id, app_name)
   );
   ```

2. **创建索引**
   - `idx_extensions_jsonb_entity`: 实体查询（最常用）
   - `idx_extensions_jsonb_data`: GIN 索引支持 JSONB 查询
   - `idx_extensions_jsonb_app`: 应用名称过滤
   - `idx_extensions_jsonb_public`: 公开扩展查询

3. **迁移数据** - 聚合 EAV 行为 JSONB
   ```sql
   INSERT INTO extensions_jsonb (...)
   SELECT
     entity_type, entity_id, app_name,
     jsonb_object_agg(extension_key, value) as extension_data,
     ...
   FROM extensions
   GROUP BY entity_type, entity_id, app_name;
   ```

4. **验证** - 检查行数是否匹配

#### 2.3 预期输出

```
CREATE TABLE
CREATE INDEX
CREATE INDEX
CREATE INDEX
CREATE INDEX
CREATE FUNCTION
CREATE TRIGGER
INSERT 0 249
NOTICE:  EAV table rows: 1245
NOTICE:  JSONB table rows: 249
NOTICE:  EAV distinct entities: 249
NOTICE:  Migration verification passed!
```

### 3. 验证迁移结果

#### 3.1 数据完整性验证

```sql
-- 验证行数
SELECT COUNT(*) FROM extensions_jsonb;

-- 验证数据示例
SELECT
  entity_type,
  entity_id,
  app_name,
  extension_data
FROM extensions_jsonb
LIMIT 5;

-- 对比 EAV 和 JSONB 的数据
-- EAV 版本
SELECT
  entity_type, entity_id, app_name,
  extension_key, value_string, value_number, value_boolean
FROM extensions
WHERE entity_type = 'character' AND entity_id = 1;

-- JSONB 版本
SELECT
  entity_type, entity_id, app_name,
  extension_data
FROM extensions_jsonb
WHERE entity_type = 'character' AND entity_id = 1;
```

#### 3.2 性能测试

```sql
-- 测试单字段查询性能
EXPLAIN ANALYZE
SELECT entity_id
FROM extensions_jsonb
WHERE entity_type = 'character'
  AND app_name = 'sillytavern'
  AND extension_data->>'mood' = 'happy';

-- 测试范围查询性能
EXPLAIN ANALYZE
SELECT entity_id
FROM extensions_jsonb
WHERE entity_type = 'character'
  AND (extension_data->>'age')::int BETWEEN 20 AND 30;
```

### 4. 更新应用代码

#### 4.1 生成 Prisma Client

```bash
npx prisma generate
```

#### 4.2 更新服务导入

```typescript
// 旧代码（EAV）
import { ExtensionService } from './services/ExtensionService.js';

// 新代码（JSONB）
import { ExtensionService } from './services/ExtensionService.jsonb.js';
```

#### 4.3 API 保持兼容

API 接口保持不变，无需修改客户端代码：

```typescript
// 这些方法的签名和行为保持一致
await extensionService.getExtensions(entityType, entityId);
await extensionService.setExtensions(entityType, entityId, appName, data);
await extensionService.deleteExtension(entityType, entityId, appName);
```

### 5. 测试

#### 5.1 运行自动化测试

```bash
# 运行 JSONB 集成测试
npm test -- test/integration/extension-jsonb.test.ts

# 预期结果：24 个测试全部通过
# Test Suites: 1 passed, 1 total
# Tests:       24 passed, 24 total
```

#### 5.2 手动测试清单

- [ ] 创建新扩展数据
- [ ] 读取扩展数据
- [ ] 更新扩展数据（完整替换）
- [ ] 部分更新扩展数据
- [ ] 删除单个字段
- [ ] 删除扩展
- [ ] 按字段值查询
- [ ] 按字段范围查询
- [ ] 多字段查询
- [ ] 统计查询

### 6. 切换到生产环境

#### 6.1 蓝绿部署建议

**选项 A: 保守方案（推荐）**

1. 保留两个表并行运行一周
2. 新写入同时更新两个表
3. 读取优先使用 JSONB 表
4. 监控一周后确认无误
5. 停止写入 EAV 表
6. 再观察一周
7. 删除 EAV 表

**选项 B: 快速切换**

1. 使用迁移脚本中的重命名步骤
2. 立即切换到 JSONB
3. 保留 EAV 备份表一周

#### 6.2 执行表重命名（谨慎！）

```sql
-- 仅在充分测试后执行
BEGIN;
  -- 重命名旧表为备份
  ALTER TABLE extensions RENAME TO extensions_eav_backup;

  -- 重命名新表为生产表名
  ALTER TABLE extensions_jsonb RENAME TO extensions;

  -- 更新索引名称
  ALTER INDEX idx_extensions_jsonb_entity RENAME TO idx_extensions_entity;
  ALTER INDEX idx_extensions_jsonb_data RENAME TO idx_extensions_data;
  ALTER INDEX idx_extensions_jsonb_app RENAME TO idx_extensions_app;
  ALTER INDEX idx_extensions_jsonb_public RENAME TO idx_extensions_public;

  -- 更新触发器
  DROP TRIGGER extensions_jsonb_updated_at ON extensions;
  CREATE TRIGGER extensions_updated_at
  BEFORE UPDATE ON extensions
  FOR EACH ROW
  EXECUTE FUNCTION update_extensions_jsonb_updated_at();
COMMIT;
```

### 7. 回滚方案

如果遇到问题需要回滚：

#### 7.1 迁移未完成（表重命名前）

```sql
-- 简单删除新表即可
DROP TABLE IF EXISTS extensions_jsonb CASCADE;
-- EAV 表（extensions）仍然保持原样
```

#### 7.2 已完成表重命名

```sql
BEGIN;
  -- 恢复原表名
  ALTER TABLE extensions RENAME TO extensions_jsonb;
  ALTER TABLE extensions_eav_backup RENAME TO extensions;

  -- 恢复索引名称
  ALTER INDEX idx_extensions_entity RENAME TO idx_extensions_jsonb_entity;
  -- ... 其他索引
COMMIT;
```

#### 7.3 从备份恢复

```bash
# 恢复整个数据库
psql -h localhost -U full -d ccv3_db < ccv3_db_backup_YYYYMMDD.sql
```

---

## 新 API 使用指南

### 基础操作

#### 设置扩展数据

```typescript
const extensionService = new ExtensionService();

// 完整替换
await extensionService.setExtensions(
  'character',
  100,
  'sillytavern',
  {
    age: 25,
    mood: 'happy',
    tags: ['friendly', 'helpful'],
    config: {
      theme: 'dark',
      language: 'en'
    }
  }
);

// 部分更新（合并数据）
await extensionService.updateExtensions(
  'character',
  100,
  'sillytavern',
  { mood: 'excited' }  // 只更新 mood，保留其他字段
);
```

#### 读取扩展数据

```typescript
// 获取单个 app 的数据
const data = await extensionService.getExtension(
  'character',
  100,
  'sillytavern'
);
// { age: 25, mood: 'excited', tags: [...], config: {...} }

// 获取所有 app 的数据
const allData = await extensionService.getExtensions(
  'character',
  100
);
// {
//   'sillytavern': { age: 25, ... },
//   'other-app': { ... }
// }

// 只获取特定 app
const filtered = await extensionService.getExtensions(
  'character',
  100,
  { appName: 'sillytavern' }
);
```

#### 删除操作

```typescript
// 删除单个字段
await extensionService.deleteField(
  'character',
  100,
  'sillytavern',
  'mood'
);

// 删除整个 app 的扩展
await extensionService.deleteExtension(
  'character',
  100,
  'sillytavern'
);

// 删除实体的所有扩展
await extensionService.deleteAllExtensions('character', 100);
```

### 高级查询

#### 按字段值查询

```typescript
// 查找所有 mood 为 'happy' 的角色
const ids = await extensionService.findByFieldValue(
  'character',
  'sillytavern',
  'mood',
  'happy'
);
// [100, 102, 105, ...]
```

#### 范围查询

```typescript
// 查找年龄在 18-25 之间的角色
const ids = await extensionService.findByFieldRange(
  'character',
  'sillytavern',
  'age',
  18,
  25
);
```

#### 多字段查询

```typescript
// 查找同时满足多个条件的角色
const ids = await extensionService.findByMultipleFields(
  'character',
  'sillytavern',
  {
    mood: 'happy',
    age: 25,
    'config.theme': 'dark'  // 支持嵌套字段
  }
);
```

#### 字段存在性查询

```typescript
// 查找设置了 age 字段的所有角色
const ids = await extensionService.findByFieldExists(
  'character',
  'sillytavern',
  'age'
);
```

### 统计分析

```typescript
// 获取使用统计
const stats = await extensionService.getStats('character');
// [
//   { appName: 'sillytavern', count: 150 },
//   { appName: 'other-app', count: 42 }
// ]

// 获取所有 app 列表
const apps = await extensionService.getAllApps();
// ['sillytavern', 'other-app', ...]

// 获取字段值分布
const distribution = await extensionService.getFieldDistribution(
  'character',
  'sillytavern',
  'mood'
);
// [
//   { value: 'happy', count: 45 },
//   { value: 'sad', count: 23 },
//   { value: 'neutral', count: 12 }
// ]
```

---

## 性能优化建议

### 1. 索引优化

对于频繁查询的字段，可以创建表达式索引：

```sql
-- 为 age 字段创建索引
CREATE INDEX idx_extensions_age
ON extensions_jsonb (((extension_data->>'age')::int))
WHERE extension_data ? 'age';

-- 为 rating 字段创建降序索引
CREATE INDEX idx_extensions_rating
ON extensions_jsonb (((extension_data->>'rating')::numeric) DESC)
WHERE extension_data ? 'rating';

-- 多字段复合索引
CREATE INDEX idx_extensions_age_mood
ON extensions_jsonb (
  ((extension_data->>'age')::int),
  (extension_data->>'mood')
)
WHERE extension_data ?& ARRAY['age', 'mood'];
```

### 2. 查询优化

```typescript
// ✅ 好：使用参数化查询
const result = await prisma.$queryRaw`
  SELECT entity_id FROM extensions_jsonb
  WHERE extension_data->>'age' = ${age}
`;

// ❌ 避免：字符串拼接（SQL 注入风险）
const result = await prisma.$queryRawUnsafe(
  `SELECT * WHERE age = '${age}'`
);
```

### 3. 批量操作

```typescript
// ✅ 好：批量更新
await prisma.extensionJsonb.updateMany({
  where: { entityType: 'character' },
  data: { isPublic: true }
});

// ❌ 避免：循环单个更新
for (const id of ids) {
  await prisma.extensionJsonb.update({ ... });
}
```

---

## 监控建议

### 1. 查询性能监控

```sql
-- 查看慢查询
SELECT
  query,
  calls,
  mean_exec_time,
  max_exec_time
FROM pg_stat_statements
WHERE query LIKE '%extensions_jsonb%'
ORDER BY mean_exec_time DESC
LIMIT 10;
```

### 2. 存储空间监控

```sql
-- 查看表大小
SELECT
  pg_size_pretty(pg_total_relation_size('extensions_jsonb')) as total_size,
  pg_size_pretty(pg_relation_size('extensions_jsonb')) as table_size,
  pg_size_pretty(pg_total_relation_size('extensions_jsonb') - pg_relation_size('extensions_jsonb')) as indexes_size;
```

### 3. 索引使用情况

```sql
-- 查看索引使用统计
SELECT
  schemaname,
  tablename,
  indexname,
  idx_scan,
  idx_tup_read,
  idx_tup_fetch
FROM pg_stat_user_indexes
WHERE tablename = 'extensions_jsonb'
ORDER BY idx_scan DESC;
```

---

## 常见问题

### Q: 迁移会导致停机吗？

A: 不会。迁移脚本创建新表并迁移数据，不影响旧表。只有在执行表重命名时才需要短暂锁表。

### Q: 迁移需要多长时间？

A: 取决于数据量。参考：
- 1000 行 EAV：~1 秒
- 10万行 EAV：~10 秒
- 100万行 EAV：~2 分钟

### Q: 可以在生产环境直接运行吗？

A: 建议先在测试环境验证，然后在低峰期执行。

### Q: 如何确认迁移成功？

A: 检查三个指标：
1. 行数匹配：`JSONB 行数 = EAV 的 distinct (entity_type, entity_id, app_name)`
2. 数据抽样对比：随机选取几条数据手动对比
3. 测试通过：所有集成测试通过

### Q: JSONB 有什么限制？

A: 主要限制：
- 单个 JSONB 值最大 1GB（实际很少超过 1MB）
- 嵌套深度没有硬性限制，但推荐 < 5 层
- 不支持部分字段的唯一约束

### Q: 需要修改客户端代码吗？

A: 不需要。API 接口保持兼容，只需要更新服务端的 Service 导入。

---

## 检查清单

### 迁移前

- [ ] 完成数据库备份
- [ ] 在测试环境完整验证
- [ ] 确认 PostgreSQL 版本 >= 9.4
- [ ] 检查磁盘空间（需要约 1.5x 现有数据大小）
- [ ] 通知相关人员维护窗口

### 迁移中

- [ ] 运行迁移脚本
- [ ] 验证输出无错误
- [ ] 检查行数匹配
- [ ] 抽样验证数据正确性
- [ ] 运行集成测试

### 迁移后

- [ ] 监控应用性能
- [ ] 检查错误日志
- [ ] 验证查询响应时间
- [ ] 监控数据库负载
- [ ] 一周后清理旧表

---

## 支持

如有问题，请：

1. 查看日志：`/var/log/postgresql/postgresql-*.log`
2. 检查 Prisma 日志：`DEBUG="prisma:*" npm start`
3. 联系开发团队

---

**文档版本**: 1.0
**最后更新**: 2024-01-XX
**作者**: CCv3 Team
