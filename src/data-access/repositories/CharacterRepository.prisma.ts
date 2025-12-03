import { createHash } from 'crypto';
import { prisma } from '../prisma.js';
import {
  CharacterCardV3,
  ImportFormat,
  CharacterRow,
  CharacterWithRelations,
} from '../../types/ccv3.js';

/**
 * Character Repository using Prisma ORM
 * Handles all database operations for characters
 */
export class CharacterRepository {
  /**
   * Import a CCv3 character card
   */
  async importCharacterCard(
    card: CharacterCardV3,
    format: ImportFormat = 'json'
  ): Promise<number> {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Insert raw character card
      const cardJson = JSON.stringify(card);
      const dataHash = await this.hashData(cardJson);

      const characterCard = await tx.characterCard.create({
        data: {
          rawData: card as any,
          importFormat: format,
          isParsed: false,
          dataHash,
        },
      });

      // 2. Parse and insert structured data
      const data = card.data;

      const character = await tx.character.create({
        data: {
          characterCardId: characterCard.id,
          name: data.name,
          description: data.description || '',
          nickname: data.nickname || null,
          creator: data.creator || '',
          characterVersion: data.character_version || '',
          tags: data.tags || [],
          source: data.source || [],
          firstMes: data.first_mes || '',
          alternateGreetings: data.alternate_greetings || [],
          groupOnlyGreetings: data.group_only_greetings || [],
          creatorNotes: data.creator_notes || '',
          creatorNotesMultilingual: data.creator_notes_multilingual || {},
          systemPrompt: data.system_prompt || '',
          postHistoryInstructions: data.post_history_instructions || '',
          personality: data.personality || '',
          scenario: data.scenario || '',
          mesExample: data.mes_example || '',
          creationDate: data.creation_date ? BigInt(data.creation_date) : null,
          modificationDate: data.modification_date ? BigInt(data.modification_date) : null,
        },
      });

      // 3. Insert assets
      if (data.assets && data.assets.length > 0) {
        await tx.characterAsset.createMany({
          data: data.assets.map((asset, index) => ({
            characterId: character.id,
            assetType: asset.type,
            uri: asset.uri,
            name: asset.name || '',
            ext: asset.ext || '',
            orderIndex: index,
          })),
        });
      }

      // 4. Insert lorebook
      if (data.character_book) {
        const lorebook = await tx.lorebook.create({
          data: {
            characterId: character.id,
            name: data.character_book.name || null,
            description: data.character_book.description || null,
            scanDepth: data.character_book.scan_depth || null,
            tokenBudget: data.character_book.token_budget || null,
            recursiveScanning: data.character_book.recursive_scanning || null,
          },
        });

        // Insert entries and their extensions
        if (data.character_book.entries && data.character_book.entries.length > 0) {
          for (const entry of data.character_book.entries) {
            const lorebookEntry = await tx.lorebookEntry.create({
              data: {
                lorebookId: lorebook.id,
                entryId: entry.id?.toString() || undefined,
                name: entry.name || undefined,
                comment: entry.comment || undefined,
                keys: entry.keys || [],
                secondaryKeys: entry.secondary_keys || undefined,
                content: entry.content,
                enabled: entry.enabled ?? true,
                useRegex: entry.use_regex ?? false,
                caseSensitive: entry.case_sensitive || undefined,
                constant: entry.constant || undefined,
                selective: entry.selective || undefined,
                insertionOrder: entry.insertion_order,
                priority: entry.priority || undefined,
                position: entry.position || undefined,
                decorators: (entry.decorators as any) || [],
              },
            });

            // Insert extensions for this entry (EAV pattern)
            if (entry.extensions && typeof entry.extensions === 'object' && Object.keys(entry.extensions).length > 0) {
              await this.importExtensions(tx, 'lorebook_entry', lorebookEntry.id, entry.extensions);
            }
          }
        }
      }

      // 5. Insert character-level extensions (EAV pattern)
      if (data.extensions && typeof data.extensions === 'object' && Object.keys(data.extensions).length > 0) {
        await this.importExtensions(tx, 'character', character.id, data.extensions);
      }

      // 6. Mark as parsed
      await tx.characterCard.update({
        where: { id: characterCard.id },
        data: {
          isParsed: true,
          parsedAt: new Date(),
        },
      });

      return Number(characterCard.id);
    });

    return result;
  }

  /**
   * Get character by ID with all relations
   */
  async getCharacterById(id: number): Promise<CharacterWithRelations | null> {
    const character = await prisma.character.findUnique({
      where: { id: BigInt(id) },
      include: {
        assets: {
          orderBy: { orderIndex: 'asc' },
        },
        lorebook: {
          include: {
            entries: {
              orderBy: { insertionOrder: 'asc' },
            },
          },
        },
      },
    });

    if (!character) {
      return null;
    }

    // Convert BigInt to number for JSON serialization
    return this.convertBigIntToNumber(character) as CharacterWithRelations;
  }

  /**
   * Get character by card ID
   */
  async getCharacterByCardId(cardId: number): Promise<CharacterRow | null> {
    const character = await prisma.character.findUnique({
      where: { characterCardId: BigInt(cardId) },
    });

    if (!character) {
      return null;
    }

    return this.convertBigIntToNumber(character) as CharacterRow;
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

    const [characters, total] = await Promise.all([
      prisma.character.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.character.count(),
    ]);

    return {
      characters: characters.map((c) => this.convertBigIntToNumber(c)) as CharacterRow[],
      total,
    };
  }

  /**
   * Delete character by ID (soft delete)
   */
  async deleteCharacter(id: number): Promise<boolean> {
    try {
      await prisma.characterCard.update({
        where: {
          id: BigInt(id),
        },
        data: {
          deletedAt: new Date(),
        },
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Search characters by name
   */
  async searchCharacters(searchTerm: string): Promise<CharacterRow[]> {
    const characters = await prisma.character.findMany({
      where: {
        OR: [
          { name: { contains: searchTerm, mode: 'insensitive' } },
          { description: { contains: searchTerm, mode: 'insensitive' } },
        ],
      },
      orderBy: { name: 'asc' },
      take: 20,
    });

    return characters.map((c) => this.convertBigIntToNumber(c)) as CharacterRow[];
  }

  /**
   * Helper: Generate hash for data deduplication
   */
  private async hashData(data: string): Promise<string> {
    return createHash('sha256').update(data).digest('hex');
  }

  /**
   * Helper: Convert BigInt fields to number for JSON serialization
   */
  private convertBigIntToNumber(obj: any): any {
    if (obj === null || obj === undefined) {
      return obj;
    }

    if (typeof obj === 'bigint') {
      return Number(obj);
    }

    if (Array.isArray(obj)) {
      return obj.map((item) => this.convertBigIntToNumber(item));
    }

    if (typeof obj === 'object') {
      const result: any = {};
      for (const key in obj) {
        result[key] = this.convertBigIntToNumber(obj[key]);
      }
      return result;
    }

    return obj;
  }

  /**
   * Import extensions in EAV pattern
   * Converts nested extension object to individual records
   */
  private async importExtensions(
    tx: any,
    entityType: 'character' | 'lorebook_entry',
    entityId: bigint,
    extensions: any
  ): Promise<void> {
    // extensions format: { appName: { key: value, ... }, ... }
    for (const [appName, appData] of Object.entries(extensions)) {
      if (!appData || typeof appData !== 'object') {
        continue;
      }

      // For each key-value pair in the app
      for (const [key, value] of Object.entries(appData as Record<string, any>)) {
        // Determine value type
        const valueType = this.determineValueType(value);

        // Serialize value to appropriate column
        const serialized = this.serializeExtensionValue(value, valueType);

        // Insert extension record
        await tx.extension.create({
          data: {
            entityType,
            entityId,
            appName,
            extensionKey: key,
            valueType,
            ...serialized,
            isPublic: true,
          },
        });
      }
    }
  }

  /**
   * Determine value type for extension
   */
  private determineValueType(value: any): string {
    if (typeof value === 'string') {
      return value.length > 1000 ? 'text' : 'string';
    }
    if (typeof value === 'number') {
      return 'number';
    }
    if (typeof value === 'boolean') {
      return 'boolean';
    }
    return 'json';
  }

  /**
   * Serialize extension value to appropriate column(s)
   */
  private serializeExtensionValue(value: any, valueType: string): any {
    const result: any = {
      valueString: null,
      valueText: null,
      valueNumber: null,
      valueBoolean: null,
      valueJson: null,
    };

    switch (valueType) {
      case 'string':
        result.valueString = String(value);
        break;
      case 'text':
        result.valueText = String(value);
        break;
      case 'number':
        result.valueNumber = Number(value);
        break;
      case 'boolean':
        result.valueBoolean = Boolean(value);
        break;
      case 'json':
        result.valueJson = value;
        break;
    }

    return result;
  }
}
