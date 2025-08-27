# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Core Commands
- `pnpm install` - Install dependencies
- `pnpm build` - Build for production
- `pnpm start` - Start production server

**Note:** The development server (`pnpm dev`) is assumed to be running during development.

### Development Tools
- `pnpm check` - Run linting and TypeScript checks
- `pnpm lint` - Run ESLint
- `pnpm typecheck` - Run TypeScript compiler checks
- `pnpm format:write` - Format code with Prettier
- `pnpm format:check` - Check code formatting

### Evaluation Commands
- `pnpm evalite` - Run evaluations once (non-watch mode)
- `pnpm run evals` - Run evaluations in watch mode (for development)

### Database Commands
- `pnpm db:generate` - Generate database migrations
- `pnpm db:migrate` - Run database migrations
- `pnpm db:push` - Push schema changes to database
- `pnpm db:studio` - Open Drizzle Studio

### Infrastructure Setup
- `./start-database.sh` - Start PostgreSQL database (requires Docker)
- `./start-redis.sh` - Start Redis server (requires Docker)

## Architecture

### Technology Stack
- **Framework**: Next.js 15 with App Router
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: NextAuth.js with Discord provider
- **Caching**: Redis via ioredis
- **Styling**: TailwindCSS with custom scrollbar
- **Package Manager**: pnpm

### Key Directories
- `src/app/` - Next.js App Router pages and API routes
- `src/components/` - React components
- `src/server/` - Server-side code (auth, database, Redis)
- `drizzle/` - Database migrations and schema snapshots

### Database Schema
Uses Drizzle ORM with multi-project schema prefix `ai-app-template_`. Core tables:
- `users` - User accounts with admin flag
- `accounts` - OAuth provider accounts
- `sessions` - User sessions
- `verification_tokens` - Email verification tokens

### Authentication Flow
- NextAuth.js with Discord provider
- Drizzle adapter for database persistence
- Session management with database sessions
- User roles via `isAdmin` flag

### External APIs
- **Serper API**: Google search integration (requires `SERPER_API_KEY`)
- Redis caching wrapper for API responses

## Code Conventions

### File Naming
- Use dash-case for component files: `auth-button.tsx`
- TypeScript files preferred over JavaScript

### Import Style
- Use `type` on entire import: `import type { Message } from "ai"`
- Path aliases: `~/*` maps to `./src/*`

### UI Components
- Use lucide-react for icons
- Use `size-*` instead of `h-* w-*` for square dimensions
- Use sonner for toast notifications
- Prefer non-optional properties where possible

### Dependencies
- `autoevals` and `evalite` for evaluation/testing
- `geist` font family
- `react-markdown` for markdown rendering
- `robots-parser` for crawling compliance