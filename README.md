# AlgoChat — Smart Messaging System Using Data Structures and Algorithms

AlgoChat is a university-level Data Structures and Algorithms (DSA) semester project combining a working real-time private messaging web application with from-scratch TypeScript DSA implementations and an interactive **DSA Lab**.

## Overview

- **Real-Time Private Messaging**: Register or sign in, search for other real registered users by username, full name, or exact email, send text/emoji/image/file messages over WebSockets, reply to messages, delete your own messages, view read receipts and typing indicators, inspect shared media, and block/unblock accounts.
- **Custom DSA Modules (Zero External DSA Libraries)**: Hash Map (separate chaining), Trie (prefix tree), Graph (adjacency list with BFS, DFS, shortest path, and mutual connections), Queue (linked list — no `Array.shift()`), Stack (linked list), and five Sorting algorithms (Bubble, Selection, Insertion, Merge, Quick — no `Array.prototype.sort()`).
- **Interactive DSA Lab**: Six dedicated visualization screens with step-by-step playback, complexity analysis, and a toggle between isolated lab sample datasets and your live AlgoChat records.
- **Zero Fake Users**: No fake accounts or synthetic chat conversations are seeded into the database; sample data exists strictly inside the DSA Lab.

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui (Radix UI primitives), Lucide React, Sonner
- **Backend & Realtime**: Node.js, Express, WebSockets (`ws`) with single-use 30-second auth tickets, Zod, Multer
- **Database**: Cloud SQL for PostgreSQL + Drizzle ORM
- **Authentication**: Firebase Authentication (Google Sign-In & optional Email/Password with email verification and password reset) plus server-side salted `scrypt` password hashing and SHA-256 hashed `HttpOnly` session cookies

> **Workspace Stack Note**: Because this workspace runs React + Vite + Express with Cloud SQL for PostgreSQL and Firebase Authentication (rather than hosted Next.js + Supabase), AlgoChat implements the complete relational PostgreSQL schema, real-time WebSocket delivery, membership-gated attachment storage, and authentication natively on that stack.

## Project Structure

```text
/
├── server.ts                  # Standalone Node server (Express API + WebSockets + Vite)
├── netlify.toml               # Netlify build, Functions, API rewrite, and SPA routing config
├── netlify/functions/api.ts   # Serverless Express handler for Netlify Functions
├── schema.sql                 # Idempotent PostgreSQL schema for Neon/Supabase/Netlify DB
├── src/
│   ├── server/createApp.ts    # Shared Express REST API factory (WS + polling sync endpoints)
│   ├── dsa/                   # Pure TypeScript DSA implementations (no external libs)
│   │   ├── hashmap.ts         # Custom HashMap with separate chaining & hash trace
│   │   ├── trie.ts            # Custom Trie with insert/search/startsWith/autocomplete/delete
│   │   ├── graph.ts           # Adjacency list graph with BFS, DFS, shortest path, mutuals
│   │   ├── queue.ts           # O(1) linked-list FIFO Queue (no Array.shift())
│   │   ├── stack.ts           # O(1) linked-list LIFO Stack
│   │   ├── sorting.ts         # Bubble, Selection, Insertion, Merge, Quick Sort + benchmark
│   │   └── sampleData.ts      # Isolated sample datasets used ONLY inside DSA Lab
│   ├── db/
│   │   ├── schema.ts          # Drizzle PostgreSQL schema (7 tables + FKs + indexes)
│   │   ├── drizzle.config.ts  # Drizzle Kit configuration
│   │   ├── index.ts           # Lazy pg.Pool using structured SQL_* variables
│   │   └── queries.ts         # Parameterized Drizzle CRUD & membership checks
│   ├── middleware/auth.ts     # Firebase ID token & session cookie verification, scrypt, CSRF
│   ├── lib/                   # Firebase client/admin init, API client, utilities
│   ├── hooks/                 # useAuth, useTheme, useRealtime, useMessagingDsa
│   ├── types/                 # Shared TypeScript interfaces
│   └── components/            # Auth, chat, layout, search, settings, project info, DSA Lab, ui
└── .env.example               # Required environment variable names (no secrets)
```

## Database Schema (PostgreSQL)

- `profiles`: `id` (UUID), `firebase_uid` (unique), `username` (unique), `full_name`, `email` (unique), `password_hash`, `email_verified`, `avatar_url`, `bio`, `last_seen`, `created_at`
- `user_sessions`: `id`, `profile_id` (FK), `token_hash` (unique SHA-256), `expires_at`, `created_at`
- `conversations`: `id`, `direct_key` (unique sorted UUID pair), `created_at`, `updated_at`
- `conversation_members`: `id`, `conversation_id` (FK), `user_id` (FK), `joined_at` (unique `(conversation_id, user_id)`)
- `messages`: `id`, `conversation_id` (FK), `sender_id` (FK), `content`, `message_type`, `attachment_url`, `attachment_name`, `attachment_mime`, `attachment_size`, `created_at`, `read_at`, `reply_to_message_id` (self-FK)
- `attachments`: `id`, `uploader_id` (FK), `conversation_id` (nullable FK for avatars), `file_name`, `mime_type`, `size_bytes`, `data_base64`, `created_at`
- `blocked_users`: `id`, `blocker_id` (FK), `blocked_id` (FK), `created_at` (unique `(blocker_id, blocked_id)`)

Every protected API route verifies authentication and conversation membership before reading or modifying data, and attachment downloads verify that the requester belongs to the target conversation.

## Algorithm Complexities

| Data Structure / Algorithm | Average Time | Worst Time | Space |
| --- | --- | --- | --- |
| Hash Map (`set`/`get`/`delete`) | `O(1)` | `O(n)` | `O(n + m)` |
| Trie (`insert`/`search`/`startsWith`) | `O(L)` | `O(L)` | `O(N × L)` |
| Graph (`BFS` / `DFS`) | `O(V + E)` | `O(V + E)` | `O(V + E)` |
| Queue (`enqueue`/`dequeue`/`peek`) | `O(1)` | `O(1)` | `O(n)` |
| Stack (`push`/`pop`/`peek`) | `O(1)` | `O(1)` | `O(n)` |
| Bubble Sort | `O(n²)` | `O(n²)` | `O(1)` |
| Selection Sort | `O(n²)` | `O(n²)` | `O(1)` |
| Insertion Sort | `O(n²)` | `O(n²)` | `O(1)` |
| Merge Sort | `O(n log n)` | `O(n log n)` | `O(n)` |
| Quick Sort | `O(n log n)` | `O(n²)` | `O(log n)` |

## Environment Variables & Setup

1. Copy `.env.example` to `.env` (in AI Studio, `SQL_*` and `APP_URL` are injected automatically after provisioning Cloud SQL).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Push the Drizzle schema to PostgreSQL:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
4. Start the development server (port `3000`):
   ```bash
   npm run dev
   ```
5. Build for production:
   ```bash
   npm run build && npm start
   ```

To send automated Firebase verification and password-reset emails for Email/Password accounts, enable the **Email/Password** provider in your Firebase Console under **Authentication → Sign-in method**. Google Sign-In works immediately out of the box.

## Deploying to Netlify (Free)

AlgoChat includes `netlify.toml`, `netlify/functions/api.ts`, and `schema.sql` so both the React frontend and Express API run on Netlify. Because Netlify Functions do not keep persistent WebSocket connections open, the app automatically switches to visibility-aware HTTP polling (`/api/sync` every 3 seconds) on Netlify while keeping WebSockets on Node servers.

1. **Import your GitHub repository in Netlify** (build settings are read automatically from `netlify.toml`: command `npm run build:netlify`, publish `dist`, Node `22`).
2. **Attach a free PostgreSQL database** — either enable **Netlify DB** directly inside your Netlify site (sets `NETLIFY_DATABASE_URL` automatically), or create a free **Neon** / **Supabase** database and add its connection string as `DATABASE_URL` under **Site configuration → Environment variables** *(for Supabase pooler URLs, add `SQL_SSL=no-verify` if a TLS certificate error occurs)*.
3. **Redeploy** the site — all 7 PostgreSQL tables are created automatically during the Netlify build via `scripts/netlify-init-db.mjs` and `schema.sql` (no manual SQL step required; `npm run db:push` and `schema.sql` remain available if you prefer manual setup).
4. *(Optional — for Google Sign-In)* Add your Netlify domain (e.g. `your-site.netlify.app`) under **Firebase Console → Authentication → Settings → Authorized domains**. Email/username and password sign-up works right away even without this step.

