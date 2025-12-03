import { getClient, pool } from '../connection.js';
import {
  CharacterCardV3,
  CharacterCardRow,
  CharacterRow,
  CharacterWithRelations,
  ImportFormat,
} from '../../types/ccv3.js';

/**
 * Character Repository
 * Handles all database operations for characters
 */
export class CharacterRepository {
  /**
   * Import a CCv3 character card
   * This will insert both the raw JSON and parsed structured data
   */
  async importCharacterCard(
    card: CharacterCardV3,
    format: ImportFormat = 'json'
  ): Promise<number> {
    const client = await getClient();

    try {
      await client.query('BEGIN');

      // 1. Insert raw character card
      const cardResult = await client.query<{ id: number }>(
        `INSERT INTO character_cards (raw_data, import_format, is_parsed)
         VALUES ($1, $2, false)
         RETURNING id`,
        [JSON.stringify(card), format]
      );

      const cardId = cardResult.rows[0].id;

      // 2. Parse and insert structured data
      await this.parseCharacterCard(client, cardId, card);

      // 3. Mark as parsed
      await client.query(
        `UPDATE character_cards
         SET is_parsed = true, parsed_at = NOW()
         WHERE id = $1`,
        [cardId]
      );

      await client.query('COMMIT');
      return cardId;
    } catch (error) {
      await client.query('ROLLBACK');

      // Log parse error
      console.error('Failed to import character card:', error);

      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Parse CCv3 JSON into structured tables
   * @private
   */
  private async parseCharacterCard(
    client: any,
    cardId: number,
    card: CharacterCardV3
  ): Promise<void> {
    const data = card.data;

    // Insert into characters table
    const charResult = await client.query<{ id: number }>(
      `INSERT INTO characters (
        character_card_id, name, description, nickname, creator, character_version,
        tags, source,
        first_mes, alternate_greetings, group_only_greetings,
        creator_notes, creator_notes_multilingual,
        system_prompt, post_history_instructions, personality, scenario, mes_example,
        creation_date, modification_date
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
      RETURNING id`,
      [
        cardId,
        data.name,
        data.description || '',
        data.nickname || null,
        data.creator || '',
        data.character_version || '',
        JSON.stringify(data.tags || []),
        JSON.stringify(data.source || []),
        data.first_mes || '',
        JSON.stringify(data.alternate_greetings || []),
        JSON.stringify(data.group_only_greetings || []),
        data.creator_notes || '',
        JSON.stringify(data.creator_notes_multilingual || {}),
        data.system_prompt || '',
        data.post_history_instructions || '',
        data.personality || '',
        data.scenario || '',
        data.mes_example || '',
        data.creation_date || null,
        data.modification_date || null,
      ]
    );

    const characterId = charResult.rows[0].id;

    // Insert assets
    if (data.assets && data.assets.length > 0) {
      for (let i = 0; i < data.assets.length; i++) {
        const asset = data.assets[i];
        await client.query(
          `INSERT INTO character_assets (
            character_id, asset_type, uri, name, ext, order_index
          ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            characterId,
            asset.type,
            asset.uri,
            asset.name || '',
            asset.ext || '',
            i,
          ]
        );
      }
    }

    // Insert lorebook
    if (data.character_book) {
      await this.insertLorebook(client, characterId, data.character_book);
    }

    // Insert extensions (handled separately via ExtensionRepository)
  }

  /**
   * Insert lorebook and entries
   * @private
   */
  private async insertLorebook(
    client: any,
    characterId: number,
    lorebook: any
  ): Promise<void> {
    const lorebookResult = await client.query<{ id: number }>(
      `INSERT INTO lorebooks (
        character_id, name, description, scan_depth, token_budget, recursive_scanning
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id`,
      [
        characterId,
        lorebook.name || null,
        lorebook.description || null,
        lorebook.scan_depth || null,
        lorebook.token_budget || null,
        lorebook.recursive_scanning || null,
      ]
    );

    const lorebookId = lorebookResult.rows[0].id;

    // Insert entries
    if (lorebook.entries && lorebook.entries.length > 0) {
      for (const entry of lorebook.entries) {
        await client.query(
          `INSERT INTO lorebook_entries (
            lorebook_id, entry_id, name, comment,
            keys, secondary_keys, content,
            enabled, use_regex, case_sensitive, constant, selective,
            insertion_order, priority, position,
            decorators
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
          [
            lorebookId,
            entry.id?.toString() || null,
            entry.name || null,
            entry.comment || null,
            JSON.stringify(entry.keys || []),
            JSON.stringify(entry.secondary_keys || null),
            entry.content,
            entry.enabled ?? true,
            entry.use_regex ?? false,
            entry.case_sensitive || null,
            entry.constant || null,
            entry.selective || null,
            entry.insertion_order,
            entry.priority || null,
            entry.position || null,
            JSON.stringify(entry.decorators || []),
          ]
        );
      }
    }
  }

  /**
   * Get character by ID with all relations
   */
  async getCharacterById(id: number): Promise<CharacterWithRelations | null> {
    const charResult = await pool.query<CharacterRow>(
      'SELECT * FROM characters WHERE id = $1',
      [id]
    );

    if (charResult.rows.length === 0) {
      return null;
    }

    const character = charResult.rows[0];

    // Get assets
    const assetsResult = await pool.query(
      'SELECT * FROM character_assets WHERE character_id = $1 ORDER BY order_index',
      [id]
    );

    // Get lorebook with entries
    const lorebookResult = await pool.query(
      'SELECT * FROM lorebooks WHERE character_id = $1',
      [id]
    );

    let lorebook = null;
    if (lorebookResult.rows.length > 0) {
      const lorebookRow = lorebookResult.rows[0];

      const entriesResult = await pool.query(
        'SELECT * FROM lorebook_entries WHERE lorebook_id = $1 ORDER BY insertion_order',
        [lorebookRow.id]
      );

      lorebook = {
        ...lorebookRow,
        entries: entriesResult.rows,
      };
    }

    return {
      ...character,
      assets: assetsResult.rows,
      lorebook,
    };
  }

  /**
   * Get character by card ID
   */
  async getCharacterByCardId(cardId: number): Promise<CharacterRow | null> {
    console.log('getCharacterByCardId called with:', cardId);
    console.log('pool:', typeof pool);
    console.log('pool.query:', typeof pool.query);

    try {
      const queryPromise = pool.query<CharacterRow>(
        'SELECT * FROM characters WHERE character_card_id = $1',
        [cardId]
      );

      console.log('queryPromise:', typeof queryPromise, queryPromise);

      const result = await queryPromise;

      console.log('result:', result);

      return result.rows[0] || null;
    } catch (error) {
      console.error('Error in getCharacterByCardId:', error);
      throw error;
    }
  }

  /**
   * List all characters (paginated)
   */
  async listCharacters(options: {
    limit?: number;
    offset?: number;
  } = {}): Promise<{ characters: CharacterRow[]; total: number }> {
    const limit = options.limit || 50;
    const offset = options.offset || 0;

    const [dataResult, countResult] = await Promise.all([
      pool.query<CharacterRow>(
        `SELECT * FROM characters
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      ),
      pool.query<{ count: string }>(
        'SELECT COUNT(*) as count FROM characters'
      ),
    ]);

    return {
      characters: dataResult.rows,
      total: parseInt(countResult.rows[0].count),
    };
  }

  /**
   * Delete character by ID (soft delete)
   */
  async deleteCharacter(id: number): Promise<boolean> {
    const result = await pool.query(
      `UPDATE character_cards
       SET deleted_at = NOW()
       WHERE id = (SELECT character_card_id FROM characters WHERE id = $1)
       AND deleted_at IS NULL`,
      [id]
    );

    return (result.rowCount || 0) > 0;
  }

  /**
   * Search characters by name
   */
  async searchCharacters(searchTerm: string): Promise<CharacterRow[]> {
    const result = await pool.query<CharacterRow>(
      `SELECT * FROM characters
       WHERE name ILIKE $1 OR description ILIKE $1
       ORDER BY name
       LIMIT 20`,
      [`%${searchTerm}%`]
    );

    return result.rows;
  }
}
