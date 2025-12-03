import { CharacterRepository } from '../data-access/repositories/CharacterRepository.prisma.js';
import { CBSParser } from '../core/cbs-parser/CBSParser.js';
import type { CharacterCardV3 } from '../types/ccv3.js';
import type {
  CharacterWithRelations,
  LorebookWithEntries,
} from '../types/ccv3.js';

/**
 * Create character input
 */
export interface CreateCharacterInput {
  /** Character card data */
  card: CharacterCardV3;

  /** Import format */
  format?: 'json' | 'png';
}

/**
 * Update character input
 */
export interface UpdateCharacterInput {
  /** Character name */
  name?: string;

  /** Description */
  description?: string;

  /** Personality */
  personality?: string;

  /** Scenario */
  scenario?: string;

  /** First message */
  first_mes?: string;

  /** Example messages */
  mes_example?: string;

  /** Alternate greetings */
  alternate_greetings?: string[];

  /** System prompt */
  system_prompt?: string;

  /** Post-history instructions */
  post_history_instructions?: string;

  /** Tags */
  tags?: string[];
}

/**
 * Character list options
 */
export interface CharacterListOptions {
  /** Page number (1-indexed) */
  page?: number;

  /** Items per page */
  limit?: number;

  /** Filter by creator */
  creator?: string;

  /** Filter by tags */
  tags?: string[];

  /** Sort field */
  sortBy?: 'name' | 'created_at' | 'updated_at';

  /** Sort order */
  sortOrder?: 'asc' | 'desc';
}

/**
 * Character list result
 */
export interface CharacterListResult {
  /** Characters */
  characters: CharacterWithRelations[];

  /** Total count */
  total: number;

  /** Current page */
  page: number;

  /** Total pages */
  totalPages: number;

  /** Has next page */
  hasNext: boolean;

  /** Has previous page */
  hasPrev: boolean;
}

/**
 * Character search options
 */
export interface CharacterSearchOptions {
  /** Search query */
  query: string;

  /** Maximum results */
  limit?: number;
}

/**
 * Character Service
 * Business logic for character management
 */
export class CharacterService {
  private repository: CharacterRepository;
  private cbsParser: CBSParser;

  constructor() {
    this.repository = new CharacterRepository();
    this.cbsParser = new CBSParser();
  }

  /**
   * Create a new character
   */
  async create(input: CreateCharacterInput): Promise<CharacterWithRelations> {
    // Import character card
    const cardId = await this.repository.importCharacterCard(
      input.card,
      input.format || 'json'
    );

    // Get character by card ID
    const character = await this.repository.getCharacterByCardId(cardId);

    if (!character) {
      throw new Error('Failed to create character');
    }

    // Get full character with relations
    const fullCharacter = await this.repository.getCharacterById(character.id);

    if (!fullCharacter) {
      throw new Error('Failed to retrieve created character');
    }

    return fullCharacter;
  }

  /**
   * Get character by ID
   */
  async getById(id: number): Promise<CharacterWithRelations | null> {
    return this.repository.getCharacterById(id);
  }

  /**
   * Get character by card ID
   */
  async getByCardId(cardId: number): Promise<CharacterWithRelations | null> {
    const character = await this.repository.getCharacterByCardId(cardId);
    if (!character) {
      return null;
    }
    const fullCharacter = await this.repository.getCharacterById(character.id);
    return fullCharacter;
  }

  /**
   * Update character
   */
  async update(
    id: number,
    _input: UpdateCharacterInput
  ): Promise<CharacterWithRelations> {
    const character = await this.repository.getCharacterById(id);
    if (!character) {
      throw new Error('Character not found');
    }

    // Update character using raw update
    // Note: In production, you'd want to implement proper update method in repository
    throw new Error('Update not yet implemented in repository');
  }

  /**
   * Delete character
   */
  async delete(id: number): Promise<void> {
    await this.repository.deleteCharacter(id);
  }

  /**
   * List characters with pagination
   */
  async list(options: CharacterListOptions = {}): Promise<CharacterListResult> {
    const page = options.page || 1;
    const limit = options.limit || 20;
    const offset = (page - 1) * limit;

    const result = await this.repository.listCharacters({
      limit,
      offset,
    });

    // Get full character data with relations
    const charactersWithRelations = await Promise.all(
      result.characters.map((c) => this.repository.getCharacterById(c.id))
    );

    const characters = charactersWithRelations.filter(
      (c): c is CharacterWithRelations => c !== null
    );

    const totalPages = Math.ceil(result.total / limit);

    return {
      characters,
      total: result.total,
      page,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  }

  /**
   * Search characters
   */
  async search(
    options: CharacterSearchOptions
  ): Promise<CharacterWithRelations[]> {
    const results = await this.repository.searchCharacters(options.query);

    // Get full character data with relations
    const limit = options.limit || 10;
    const limitedResults = results.slice(0, limit);

    const charactersWithRelations = await Promise.all(
      limitedResults.map((c) => this.repository.getCharacterById(c.id))
    );

    return charactersWithRelations.filter(
      (c): c is CharacterWithRelations => c !== null
    );
  }

  /**
   * Get character's lorebook
   */
  async getLorebook(characterId: number): Promise<LorebookWithEntries | null> {
    const character = await this.repository.getCharacterById(characterId);
    return character?.lorebook || null;
  }

  /**
   * Get character's alternate greetings
   */
  async getAlternateGreetings(characterId: number): Promise<string[]> {
    const character = await this.repository.getCharacterById(characterId);
    if (!character || !character.alternate_greetings) {
      return [];
    }

    // alternate_greetings is JSONB, should be an array
    if (Array.isArray(character.alternate_greetings)) {
      return character.alternate_greetings;
    }

    return [];
  }

  /**
   * Get random alternate greeting
   */
  async getRandomGreeting(characterId: number): Promise<string | null> {
    const greetings = await this.getAlternateGreetings(characterId);

    if (greetings.length === 0) {
      const character = await this.repository.getCharacterById(characterId);
      return character?.first_mes || null;
    }

    const randomIndex = Math.floor(Math.random() * greetings.length);
    return greetings[randomIndex];
  }

  /**
   * Apply CBS macros to text
   */
  applyCBS(
    text: string,
    context: { char: string; user: string; [key: string]: string }
  ): string {
    return this.cbsParser.parse(text, context);
  }

  /**
   * Get character statistics
   */
  async getStats(): Promise<{
    total: number;
    withLorebook: number;
    withAssets: number;
  }> {
    // Note: This would require additional repository methods
    const result = await this.repository.listCharacters({ limit: 1000 });

    // Get full character data to check relations
    const charactersWithRelations = await Promise.all(
      result.characters.map((c) => this.repository.getCharacterById(c.id))
    );

    const validCharacters = charactersWithRelations.filter(
      (c): c is CharacterWithRelations => c !== null
    );

    const withLorebook = validCharacters.filter((c) => c.lorebook).length;
    const withAssets = validCharacters.filter(
      (c) => c.assets && c.assets.length > 0
    ).length;

    return {
      total: result.total,
      withLorebook,
      withAssets,
    };
  }

  /**
   * Validate character card
   */
  validateCard(card: CharacterCardV3): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    // Check required fields
    if (!card.spec || card.spec !== 'chara_card_v3') {
      errors.push('Invalid spec: must be "chara_card_v3"');
    }

    if (!card.spec_version) {
      errors.push('Missing spec_version');
    }

    if (!card.data) {
      errors.push('Missing data object');
      return { valid: false, errors };
    }

    if (!card.data.name || card.data.name.trim() === '') {
      errors.push('Missing or empty character name');
    }

    // Validate lorebook if present
    if (card.data.character_book) {
      const book = card.data.character_book;
      if (book.entries && Array.isArray(book.entries)) {
        book.entries.forEach((entry, index) => {
          // Keys are only required for non-constant entries
          if (!entry.constant && (!entry.keys || entry.keys.length === 0)) {
            // This is a warning, not an error - many cards have empty keys
            // errors.push(`Lorebook entry ${index}: missing keys`);
          }
          if (!entry.content || entry.content.trim() === '') {
            errors.push(`Lorebook entry ${index}: missing content`);
          }
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}
