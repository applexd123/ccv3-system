import { prisma } from '../src/data-access/prisma.js';
import { CharacterRepository } from '../src/data-access/repositories/CharacterRepository.prisma.js';
import { CharacterCardV3 } from '../src/types/ccv3.js';

async function testPrisma() {
  console.log('🧪 Testing Prisma Integration\n');

  try {
    // Test database connection
    console.log('1️⃣ Testing Prisma connection...');
    await prisma.$connect();
    const result = await prisma.$queryRaw`SELECT NOW() as now`;
    console.log('✅ Prisma connected successfully');
    console.log(`   Current time: ${JSON.stringify(result)}\n`);

    // Create test character
    console.log('2️⃣ Creating test character card...');
    const testCard: CharacterCardV3 = {
      spec: 'chara_card_v3',
      spec_version: '3.0',
      data: {
        name: 'Bob (Prisma Test)',
        description: 'A test character created using Prisma ORM.',
        personality: 'Friendly and helpful.',
        scenario: 'Testing Prisma integration.',
        first_mes: 'Hello! I\'m Bob, created with Prisma!',
        mes_example: '<START>\n{{user}}: Hi!\n{{char}}: Hello there!',
        creator: 'Prisma Test Suite',
        character_version: '1.0.0',
        tags: ['test', 'prisma', 'orm'],
        alternate_greetings: [
          'Hey! Prisma is working!',
          'Greetings from Prisma!'
        ],
        system_prompt: 'You are Bob, a test character.',
        creation_date: Date.now(),
        modification_date: Date.now(),
        character_book: {
          name: 'Test Lorebook',
          description: 'A test lorebook',
          scan_depth: 10,
          token_budget: 500,
          entries: [
            {
              keys: ['test', 'prisma'],
              content: 'This is a test entry for Prisma.',
              enabled: true,
              insertion_order: 100,
            },
            {
              keys: ['orm'],
              content: 'ORM stands for Object-Relational Mapping.',
              enabled: true,
              insertion_order: 200,
            },
          ],
        },
      },
    };
    console.log('✅ Test card created\n');

    // Import character
    console.log('3️⃣ Importing character with Prisma...');
    const repo = new CharacterRepository();
    const cardId = await repo.importCharacterCard(testCard);
    console.log(`✅ Character imported successfully!`);
    console.log(`   Card ID: ${cardId}\n`);

    // Retrieve by card ID
    console.log('4️⃣ Retrieving character by card ID...');
    const character = await repo.getCharacterByCardId(cardId);
    if (character) {
      console.log('✅ Character retrieved:');
      console.log(`   ID: ${character.id}`);
      console.log(`   Name: ${character.name}`);
      console.log(`   Creator: ${character.creator}`);
      console.log(`   Tags: ${JSON.stringify(character.tags)}`);
      console.log(`   Alternate greetings: ${(character.alternateGreetings as any[]).length}\n`);
    }

    // Get full character with relations
    console.log('5️⃣ Retrieving full character data...');
    const fullCharacter = await repo.getCharacterById(character!.id);
    if (fullCharacter) {
      console.log('✅ Full character data retrieved:');
      console.log(`   Assets: ${fullCharacter.assets.length}`);
      console.log(`   Has lorebook: ${fullCharacter.lorebook ? 'Yes' : 'No'}`);
      if (fullCharacter.lorebook) {
        console.log(`   Lorebook entries: ${fullCharacter.lorebook.entries.length}`);
        fullCharacter.lorebook.entries.forEach((entry, index) => {
          console.log(`     ${index + 1}. ${entry.name || 'Unnamed'}: ${(entry.keys as any[]).join(', ')}`);
        });
      }
      console.log('\n');
    }

    // List all characters
    console.log('6️⃣ Listing all characters...');
    const { characters, total } = await repo.listCharacters({ limit: 10 });
    console.log(`✅ Found ${total} characters in database:`);
    characters.forEach((char, index) => {
      console.log(`   ${index + 1}. ${char.name} (by ${char.creator})`);
    });
    console.log('\n');

    // Search test
    console.log('7️⃣ Testing search functionality...');
    const searchResults = await repo.searchCharacters('Prisma');
    console.log(`✅ Search for "Prisma" found ${searchResults.length} results:`);
    searchResults.forEach((char, index) => {
      console.log(`   ${index + 1}. ${char.name}`);
    });
    console.log('\n');

    console.log('🎉 All Prisma tests passed!\n');

    // Show stats
    console.log('📊 Database Statistics:');
    const stats = await Promise.all([
      prisma.characterCard.count(),
      prisma.character.count(),
      prisma.characterAsset.count(),
      prisma.lorebook.count(),
      prisma.lorebookEntry.count(),
    ]);
    console.log(`   Character Cards: ${stats[0]}`);
    console.log(`   Characters: ${stats[1]}`);
    console.log(`   Assets: ${stats[2]}`);
    console.log(`   Lorebooks: ${stats[3]}`);
    console.log(`   Lorebook Entries: ${stats[4]}`);

  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
    console.log('\n👋 Prisma disconnected');
  }
}

// Run tests
testPrisma();
