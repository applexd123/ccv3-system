import { testConnection, closePool } from '../src/data-access/connection.js';
import { CharacterRepository } from '../src/data-access/repositories/CharacterRepository.js';
import { CharacterCardV3 } from '../src/types/ccv3.js';

async function testImport() {
  console.log('🧪 Testing CCv3 System\n');

  // Test database connection
  console.log('1️⃣ Testing database connection...');
  const connected = await testConnection();
  if (!connected) {
    console.error('❌ Failed to connect to database');
    process.exit(1);
  }
  console.log('✅ Database connection successful\n');

  // Create a test character card
  console.log('2️⃣ Creating test character card...');
  const testCard: CharacterCardV3 = {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data: {
      name: 'Alice',
      description: 'A friendly AI assistant who loves to help people.',
      personality: 'Cheerful, helpful, and curious about the world.',
      scenario: 'Alice is ready to assist you with any questions or tasks you might have.',
      first_mes: 'Hello! I\'m Alice. How can I help you today?',
      mes_example: '<START>\n{{user}}: Hi Alice!\n{{char}}: Hello! It\'s great to meet you!',
      creator: 'CCv3 Test',
      character_version: '1.0.0',
      tags: ['assistant', 'friendly', 'helpful'],
      alternate_greetings: [
        'Hi there! What can I do for you?',
        'Greetings! Ready to help!'
      ],
      creator_notes: 'This is a test character for the CCv3 system.',
      system_prompt: 'You are Alice, a helpful AI assistant.',
      post_history_instructions: 'Always be polite and friendly.',
      creation_date: Date.now(),
      modification_date: Date.now(),
    },
  };
  console.log('✅ Test card created\n');

  // Import the character
  console.log('3️⃣ Importing character to database...');
  const repo = new CharacterRepository();

  try {
    const cardId = await repo.importCharacterCard(testCard);
    console.log(`✅ Character imported with card ID: ${cardId}\n`);

    // Retrieve the character
    console.log('4️⃣ Retrieving character from database...');
    const character = await repo.getCharacterByCardId(cardId);

    if (character) {
      console.log('✅ Character retrieved successfully:');
      console.log(`   Name: ${character.name}`);
      console.log(`   Creator: ${character.creator}`);
      console.log(`   Tags: ${JSON.stringify(character.tags)}`);
      console.log(`   Alternate greetings: ${character.alternate_greetings.length}`);
      console.log('\n');
    } else {
      console.error('❌ Failed to retrieve character');
    }

    // Get full character with relations
    console.log('5️⃣ Retrieving full character data...');
    const fullCharacter = await repo.getCharacterById(character!.id);

    if (fullCharacter) {
      console.log('✅ Full character data retrieved:');
      console.log(`   Assets: ${fullCharacter.assets.length}`);
      console.log(`   Lorebook: ${fullCharacter.lorebook ? 'Yes' : 'No'}`);
      console.log('\n');
    }

    // List characters
    console.log('6️⃣ Listing all characters...');
    const { characters, total } = await repo.listCharacters({ limit: 10 });
    console.log(`✅ Found ${total} characters:`);
    characters.forEach((char, index) => {
      console.log(`   ${index + 1}. ${char.name} (by ${char.creator})`);
    });
    console.log('\n');

    // Search test
    console.log('7️⃣ Testing character search...');
    const searchResults = await repo.searchCharacters('Alice');
    console.log(`✅ Search for "Alice" found ${searchResults.length} results\n`);

    console.log('🎉 All tests passed!');

  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  } finally {
    await closePool();
  }
}

// Run tests
testImport();
