# CCv3 System

Character Card V3 (CCv3) implementation with PostgreSQL database and REST API.

## Features

- ✅ Complete CCv3 specification support
- ✅ Dual-table model (raw JSON + structured data)
- ✅ PostgreSQL with JSONB support
- ✅ **Prisma ORM** with full type safety
- ✅ TypeScript implementation
- ✅ Extension system
- 🚧 REST API (coming soon)
- 🚧 RAG with pgvector (optional, coming soon)

## Quick Start

### 1. Prerequisites

- Node.js 18+ and npm/yarn/pnpm
- PostgreSQL 14+
- Git

### 2. Installation

```bash
# Clone the repository
git clone <repository-url>
cd ccv3-system

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your database credentials
nano .env
```

### 3. Database Setup

```bash
# Make sure PostgreSQL is running
pg_isready

# Create database and user (run in psql)
psql -U postgres
CREATE DATABASE ccv3_db;
CREATE USER ccv3_user WITH ENCRYPTED PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE ccv3_db TO ccv3_user;
\q

# Run migration
npm run db:setup
```

### 4. Development

```bash
# Generate Prisma Client (after schema changes)
npm run prisma:generate

# Open Prisma Studio (visual database editor)
npm run prisma:studio

# Test Prisma integration
npm run test:prisma

# Start development server
npm run dev

# Run tests
npm test

# Build for production
npm run build

# Start production server
npm start
```

## Project Structure

```
ccv3-system/
├── src/
│   ├── data-access/          # Database layer
│   │   ├── connection.ts     # DB connection
│   │   └── repositories/     # Data repositories
│   ├── core/                 # Core engines (pure logic)
│   │   ├── cbs-parser/       # Macro parser
│   │   ├── lorebook-matcher/ # Lorebook matching
│   │   ├── decorator-engine/ # Decorator logic
│   │   ├── prompt-builder/   # Prompt construction
│   │   └── token-counter/    # Token counting
│   ├── services/             # Business logic
│   ├── api/                  # REST API
│   │   ├── routes/           # API routes
│   │   └── middleware/       # Middleware
│   ├── types/                # TypeScript types
│   ├── utils/                # Utilities
│   └── config/               # Configuration
├── test/                     # Tests
│   ├── unit/                 # Unit tests
│   ├── integration/          # Integration tests
│   └── fixtures/             # Test data
├── migrations/               # Database migrations
└── scripts/                  # Utility scripts
```

## API Endpoints

### Characters

- `POST /api/characters` - Import character
- `GET /api/characters/:id` - Get character
- `PUT /api/characters/:id` - Update character
- `DELETE /api/characters/:id` - Delete character
- `GET /api/characters` - List characters

### Lorebooks

- `POST /api/lorebooks` - Create lorebook
- `GET /api/lorebooks/:id` - Get lorebook
- `PUT /api/lorebooks/:id` - Update lorebook
- `DELETE /api/lorebooks/:id` - Delete lorebook

### Extensions

- `GET /api/extensions/:entityType/:entityId` - Get extensions
- `PUT /api/extensions/:entityType/:entityId` - Set extensions
- `DELETE /api/extensions/:entityType/:entityId/:appName` - Delete extensions

### Prompts

- `POST /api/prompts/generate` - Generate prompt

## Environment Variables

See `.env.example` for all available environment variables.

Key variables:
- `DATABASE_HOST` - Database host
- `DATABASE_PORT` - Database port
- `DATABASE_NAME` - Database name
- `DATABASE_USER` - Database user
- `DATABASE_PASSWORD` - Database password
- `PORT` - API server port

## Development Status

- [x] **Phase 1: Database setup** - PostgreSQL with 7 tables
- [x] **Phase 2: Data access layer** - Prisma ORM integrated
- [ ] Phase 3: Core engines (CBSParser, LorebookMatcher, etc.)
- [ ] Phase 4: Services
- [ ] Phase 5: API
- [ ] Phase 6: Testing
- [ ] Phase 7: Deployment
- [ ] Phase 8: RAG (optional)

## Documentation

See the `design/` directory for complete design documentation:

- Architecture overview
- Database design
- API specifications
- Implementation guide
- RAG design (optional feature)

## License

MIT

## Contributing

Contributions are welcome! Please read the contributing guidelines first.
