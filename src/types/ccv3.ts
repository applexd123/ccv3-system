/**
 * Character Card V3 Type Definitions
 * Based on the official CCv3 specification
 */

// =============================================================================
// Core CCv3 Types
// =============================================================================

/**
 * Main Character Card V3 structure
 */
export interface CharacterCardV3 {
  spec: 'chara_card_v3';
  spec_version: '3.0';
  data: CharacterData;
}

/**
 * Character data
 */
export interface CharacterData {
  // Basic information
  name: string;
  description: string;
  personality: string;
  scenario: string;
  first_mes: string;
  mes_example: string;

  // Optional fields
  nickname?: string;
  creator?: string;
  character_version?: string;

  // Arrays
  tags?: string[];
  source?: string[];
  alternate_greetings?: string[];
  group_only_greetings?: string[];

  // Multilingual support
  creator_notes?: string;
  creator_notes_multilingual?: Record<string, string>;

  // Advanced fields
  system_prompt?: string;
  post_history_instructions?: string;

  // Timestamps
  creation_date?: number;
  modification_date?: number;

  // Related content
  character_book?: Lorebook;
  assets?: Asset[];

  // Extensions
  extensions?: Record<string, Record<string, unknown>>;
}

/**
 * Lorebook (character_book)
 */
export interface Lorebook {
  name?: string;
  description?: string;
  scan_depth?: number;
  token_budget?: number;
  recursive_scanning?: boolean;
  extensions?: Record<string, Record<string, unknown>>;
  entries: LorebookEntry[];
}

/**
 * Lorebook Entry
 */
export interface LorebookEntry {
  // Matching keys
  keys: string[];
  secondary_keys?: string[];

  // Content
  content: string;

  // Configuration
  enabled: boolean;
  insertion_order: number;

  // Optional fields
  case_sensitive?: boolean;
  name?: string;
  priority?: number;
  id?: number;
  comment?: string;
  selective?: boolean;
  constant?: boolean;
  position?: 'before_char' | 'after_char';
  use_regex?: boolean;

  // Decorators
  decorators?: Decorator[];

  // Extensions
  extensions?: Record<string, Record<string, unknown>>;
}

/**
 * Decorator
 */
export interface Decorator {
  name: string;
  value: string;
  fallback?: Decorator;
}

/**
 * Asset
 */
export interface Asset {
  type: 'icon' | 'image' | 'sound' | 'music' | 'background' | string;
  uri: string;
  name?: string;
  ext?: string;
}

// =============================================================================
// Database Row Types
// =============================================================================

/**
 * character_cards table row
 */
export interface CharacterCardRow {
  id: number;
  raw_data: CharacterCardV3;
  spec: string;
  spec_version: string;
  name: string;
  creator: string | null;
  import_format: 'json' | 'png' | 'apng' | 'charx';
  import_source: string | null;
  data_hash: string;
  is_parsed: boolean;
  parse_error: string | null;
  parsed_at: Date | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

/**
 * characters table row
 */
export interface CharacterRow {
  id: number;
  character_card_id: number;
  name: string;
  description: string;
  nickname: string | null;
  creator: string;
  character_version: string;
  tags: string[];
  source: string[];
  first_mes: string;
  alternate_greetings: string[];
  group_only_greetings: string[];
  creator_notes: string;
  creator_notes_multilingual: Record<string, string>;
  system_prompt: string;
  post_history_instructions: string;
  personality: string;
  scenario: string;
  mes_example: string;
  creation_date: number | null;
  modification_date: number | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * character_assets table row
 */
export interface CharacterAssetRow {
  id: number;
  character_id: number;
  asset_type: string;
  uri: string;
  name: string;
  ext: string;
  order_index: number;
  file_size: number | null;
  width: number | null;
  height: number | null;
  mime_type: string | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * lorebooks table row
 */
export interface LorebookRow {
  id: number;
  character_id: number;
  name: string | null;
  description: string | null;
  scan_depth: number | null;
  token_budget: number | null;
  recursive_scanning: boolean | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * lorebook_entries table row
 */
export interface LorebookEntryRow {
  id: number;
  lorebook_id: number;
  entry_id: string | null;
  name: string | null;
  comment: string | null;
  keys: string[];
  secondary_keys: string[] | null;
  content: string;
  enabled: boolean;
  use_regex: boolean;
  case_sensitive: boolean | null;
  constant: boolean | null;
  selective: boolean | null;
  insertion_order: number;
  priority: number | null;
  position: 'before_char' | 'after_char' | null;
  decorators: Decorator[];
  created_at: Date;
  updated_at: Date;
}

/**
 * extensions table row
 */
export interface ExtensionRow {
  id: number;
  entity_type: 'character' | 'lorebook' | 'lorebook_entry';
  entity_id: number;
  app_name: string;
  extension_key: string;
  value_type: 'string' | 'number' | 'boolean' | 'json' | 'text';
  value_string: string | null;
  value_text: string | null;
  value_number: number | null;
  value_boolean: boolean | null;
  value_json: unknown | null;
  description: string | null;
  is_public: boolean;
  schema_version: string | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * extension_schemas table row
 */
export interface ExtensionSchemaRow {
  id: number;
  app_name: string;
  app_version: string;
  entity_type: 'character' | 'lorebook' | 'lorebook_entry';
  extension_key: string;
  value_type: 'string' | 'number' | 'boolean' | 'json' | 'text';
  is_required: boolean;
  default_value: string | null;
  validation_rules: unknown | null;
  label: string | null;
  description: string | null;
  examples: unknown | null;
  created_at: Date;
  updated_at: Date;
}

// =============================================================================
// Helper Types
// =============================================================================

/**
 * Character with all related data
 */
export interface CharacterWithRelations extends CharacterRow {
  assets: CharacterAssetRow[];
  lorebook: LorebookWithEntries | null;
}

/**
 * Lorebook with entries
 */
export interface LorebookWithEntries extends LorebookRow {
  entries: LorebookEntryRow[];
}

/**
 * Extension data grouped by app
 */
export interface ExtensionData {
  [appName: string]: {
    [key: string]: unknown;
  };
}

/**
 * Entity type for extensions
 */
export type EntityType = 'character' | 'lorebook' | 'lorebook_entry';

/**
 * Import format
 */
export type ImportFormat = 'json' | 'png' | 'apng' | 'charx';
