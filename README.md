<div align="center">
  <img src="./public/images/sunodocs-logo-full.png" alt="SunoDocs Logo" width="160" />

  <h1>SunoDocs</h1>
  <p><strong>Read Smarter. Understand Deeper. Learn in Your Language.</strong></p>

  <p>
    <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16.5.3-000000?style=flat-square&logo=next.js&logoColor=white" />
    <img alt="React" src="https://img.shields.io/badge/React-19.3.1-149ECA?style=flat-square&logo=react&logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" />
    <img alt="Prisma" src="https://img.shields.io/badge/Prisma-6.19.3-2D3748?style=flat-square&logo=prisma&logoColor=white" />
    <img alt="PostgreSQL" src="https://img.shields.io/badge/Neon_PostgreSQL-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
    <img alt="Cloudinary" src="https://img.shields.io/badge/Cloudinary-Private_Storage-3448C5?style=flat-square&logo=cloudinary&logoColor=white" />
  </p>
</div>

---

## 1. Description

**SunoDocs** is a full-stack, multilingual AI document learning and exam-preparation SaaS built for students. Upload textbooks, lecture notes, or research PDFs and turn them into **page-cited AI Q&A**, **chapter summaries**, **spoken MP3 explanations**, **voice Q&A**, **quizzes**, **SM-2 flashcards**, **timed Written & Audio/Viva mock exams**, **live web research compared against your own PDFs**, and **360° learning analytics**—all in **English (`en-IN`)**, **Bengali (`bn-IN` · বাংলা)**, and **Hindi (`hi-IN` · हिन्दी)**.

---

## 2. Problem It Solves & How SunoDocs Helps

| Student Problem | How SunoDocs Solves It |
| --- | --- |
| **Dense, lengthy PDFs are hard to revise quickly** | Splits PDFs into page-aware chunks using Sarvam Document AI and answers questions instantly with summaries, definitions, and exam notes. |
| **Generic AI tools hallucinate answers & fake page numbers** | Uses a **Hybrid RAG pipeline** (`pgvector` + PostgreSQL FTS with RRF) and verifies every citation server-side against retrieved chunk IDs. |
| **Language barriers hurt comprehension** | Generates answers, summaries, quizzes, flashcards, exams, and audio in **English, বাংলা, and हिन्दी** while preserving formulas, code syntax, and technical terms. |
| **Reading fatigue from screens** | Converts answers and summaries into compressed **MP3** speech (Sarvam Bulbul v4-flash) with instant inline playback and private Cloudinary caching. |
| **No realistic way to practice oral/viva exams** | Offers **AI Mock Exam & Viva Studio** with spoken questions, microphone transcription (Sarvam Saaras v4), rubric grading, and weak-topic follow-up tests. |
| **Notes go out of date or miss external context** | **Web Research Assistant** queries live docs (Tavily) and compares them side-by-side against your uploaded PDFs—clearly labeling *My Document* vs *Web Source*. |
| **No unified visibility into weak areas** | **360° Analytics** aggregates reading, chat, summaries, audio, quizzes, flashcards, mock exams, research, and language usage from real database data. |

---

## 3. Architecture Diagram

The multimodal visual-evidence pipeline and setup are documented in [Multimodal RAG](./docs/MULTIMODAL_RAG.md).
Performance changes and measured timings are documented in [Performance](./docs/PERFORMANCE.md).

![SunoDocs Architecture with Multimodal RAG](./sunodocs-multimodal-architecture.png)

### How the RAG & Server Pipeline Works
1. **PDF Upload & Storage:** Validated (`%PDF-` signature, `20 MB` cap with compression links for oversized files) and uploaded privately to **Cloudinary** (`authenticated` `raw` asset).
2. **Async Extraction:** **Sarvam Document AI** extracts text per page in batches (`DOC_AI_PAGES_PER_BATCH=20`), tracking durable states (`UPLOADED` → `QUEUED` → `PROCESSING` → `COMPLETED` / `FAILED`) in **Neon PostgreSQL**.
3. **Chunking & Embeddings:** Pages are chunked without crossing page boundaries and embedded into **768-dim vectors** via **Sarvam `embeddinggemma-2`**.
4. **Hybrid Retrieval:** Queries combine `pgvector` cosine similarity (`>= 0.65`) and PostgreSQL full-text search using **Reciprocal Rank Fusion (`RRF k=60`)**, strictly isolated per `userId`.
5. **Grounded Synthesis & Verification:** **Sarvam `sarvam-105b`** returns structured JSON (`reasoning_effort: "none"`); the server resolves `citedChunkIds` strictly against retrieved chunks before persisting and returning clickable page badges.
6. **Fast Audio & Research Failover:** **Bulbul v4-flash** returns compact MP3 (`22.05 kHz`) for instant inline playback with deferred `after()` Cloudinary persistence in Voice Q&A. **Web Research** uses **Tavily** + **Sarvam 105B** with automatic failover to a **5-model Gemini Flash-Lite chain** (`429`/`503`/`500`/`502`/`504`/`404`).

---

## 4. Feature Details

| Feature | Route | What It Does |
| --- | --- | --- |
| **PDF Library** | `/dashboard/library` | Drag-and-drop PDF upload, `%PDF-` validation, `20 MB` cap with iLovePDF/Smallpdf/Adobe compression suggestions, search, status filter, rename, delete (cleans up Cloudinary). |
| **3-Pane PDF Reader + AI Chat** | `/dashboard/reader/[documentId]` | Real PDF.js canvas viewer (zoom, fit-width, fullscreen, bookmarks, dwell-based progress), grounded AI chat, clickable page citations, and extracted text view. |
| **Visual Evidence in Chat** | Inside Reader and Study Chat | Detects likely diagrams, tables, graphs and equations; Gemini describes selected PDF pages, while verified visual citations show authenticated PDF crops and page links. Requires `GEMINI_API_KEY` and the multimodal migration. |
| **Chapter Summaries** | Inside Reader *(Summary tab)* | Generates cached summaries in 5 modes (*Short, Detailed, Beginner-friendly, Important Points, Exam Notes*) with concepts, takeaways, definitions, and one-click audio. |
| **Dedicated AI Study Chat** | `/dashboard/chat` | Full-screen multilingual RAG chat across any indexed PDF with conversation history, save answers, copy, regenerate, and inline audio playback. |
| **Audio Learning** | `/dashboard/audio` | Sarvam Bulbul v4-flash MP3 TTS (`en-IN`, `bn-IN`, `hi-IN`), waveform player, seek, `0.75×–2×` speed, download, one-click cross-language switching, and Cloudinary caching. |
| **Voice Questions** | `/dashboard/voice` | Browser mic recording → Sarvam Saaras v4 STT (`auto`-detects English/বাংলা/हिन्दी) → Hybrid RAG answer → instant inline Bulbul MP3 reply with deferred `after()` persistence. |
| **Quizzes** | `/dashboard/quizzes` | Generates Zod-validated MCQs, True/False, and conceptual questions by document/difficulty/language with server-side grading, explanations, and source pages. |
| **Flashcards (SM-2)** | `/dashboard/flashcards` | 3D flip card decks generated from PDFs with shuffle, *Known / Revision* review tracking, and SM-2 spaced-repetition intervals. |
| **AI Mock Exam & Viva Studio** | `/dashboard/exams` | **Written**, **Audio/Viva**, and **Mixed** modes across 8 question types, drift-free countdown timer, auto-save, mark-for-review, negative marking, rubric grading, history, and weak-topic practice exams. |
| **AI Web Research Assistant** | `/dashboard/research` | 5 modes (*Quick, Deep, Compare Sources, Explain Simply, With My Documents*), Tavily live search, side-by-side PDF vs web citations, follow-up Q&A, save, and Markdown export. |
| **Bookmarks** | `/dashboard/bookmarks` | Saved PDF page bookmarks and bookmarked AI answers with instant jump-back links. |
| **360° Learning Analytics** | `/dashboard/analytics` | Real DB KPIs across Reading, Chat, Summaries, Audio, Quizzes, Flashcards, Mock Exams, Web Research, language distribution, weak topics, and per-document progress (`7D / 30D / 3M / 1Y`). |
| **Settings & Multilingual UI** | `/dashboard/settings` | Profile management and persistent preferred language (`en-IN`, `bn-IN`, `hi-IN`) updating UI copy, AI responses, summaries, exams, and voices. |
| **Mobile & PWA Support** | All routes | Responsive layouts, mobile bottom navigation bar, safe-area support, `manifest.webmanifest` (*Add to Home Screen*), and Wi-Fi LAN access (`-H 0.0.0.0`). |

---

## 5. Frontend Details

| Area / Route | Layout & UI Details | Key Components / Libraries |
| --- | --- | --- |
| **Public Marketing** (`/`, `/features`, `/how-it-works`) | Pastel indigo/orange editorial design (`Instrument Serif` + `Inter` + Noto Bengali/Devanagari), scroll-driven **9-slide interactive showcase**, spotlight cards, privacy wave, FAQ accordion, and social footer. | `HeroPreview`, `FaqAccordion`, `MarketingHeader`, `MarketingFooter`, Framer Motion |
| **Authentication** (`/login`, `/register`) | Split calm brand panel with email/password forms, client + server Zod validation, and Better Auth session cookies. | `React Hook Form`, `Zod`, `better-auth/react` |
| **Dashboard Shell** (`/dashboard/*`) | Collapsible sidebar on desktop, slide-over drawer + **fixed 5-tab mobile bottom nav** on phones, global `⌘K` search, compact language switcher, notifications, and profile menu. | `DashboardShell`, `LanguageSelector`, `BrandLogo`, `Dropdown` |
| **Reader Workspace** (`/dashboard/reader/[documentId]`) | 3-pane split on desktop (**PDF** · **AI Chat** · **Citations / Summary / Page Text**), tabbed view with `100dvh` height on mobile, lazy-loaded PDF.js worker. | `PdfViewer`, `StudyChatPanel`, `SummaryPanel` |
| **Audio & Voice UI** (`/dashboard/audio`, `/dashboard/voice`) | Animated waveform player with range seeking, playback speed toggle, inline `data:audio/mpeg` instant playback, and mic recording indicator with detected-language badge. | `AudioPlayer`, Web `MediaRecorder` API |
| **Exam & Viva UI** (`/dashboard/exams/**`) | Mode picker, question navigator palette (*Answered / Marked / Not Visited*), live countdown timer, auto-submit, viva audio replay cache, and detailed results breakdown. | `useMemo` state overrides, `ConfirmationDialog` |
| **Design System & i18n** | Palette: Background `#F5F7FB`, Surface `#FFFFFF`, Primary Indigo `#4656C8`, Teal `#178F78`, Warm Accent `#E9864A`, Text `#17243A`. Custom dictionary for `en-IN`, `bn-IN`, `hi-IN`. | Tailwind CSS v4 tokens (`globals.css`), `src/lib/i18n/messages.ts`, Sonner toasts |
| **State & Performance** | Server Components by default, Client Components only for interactive panels, TanStack Query (`staleTime: 60s`, `gcTime: 5m`), `optimizePackageImports`, AVIF/WebP image formats, `compress: true`. | `Providers` (`QueryClientProvider`), `next.config.ts` |

---

## 6. Tech Stack Details

### Frontend Stack
| Category | Technology | Purpose |
| --- | --- | --- |
| Framework | **Next.js `16.5.3`** (App Router, Turbopack) | SSR, routing, partial prefetching, cache components, PWA manifest |
| UI Library | **React `19.3.1`** & **TypeScript** (strict) | Component architecture and type safety |
| Styling & Icons | **Tailwind CSS `v4`**, **Lucide React**, **CVA**, `clsx`, `tailwind-merge` | Design tokens, responsive grid/flex layouts, crisp iconography |
| Animations & Toasts | **Framer Motion `v15`**, **Sonner `v2`** | Scroll-driven showcase, accordions, subtle transitions, notifications |
| Server State & Forms | **TanStack Query `v5`**, **React Hook Form**, **Zod `v4`** | Cached client fetching, form validation, schema safety |
| PDF Rendering | **PDF.js (`pdfjs-dist` `6.5.438`)** | Client-side HiDPI canvas PDF rendering with local worker |

### Backend, AI, Data & Storage Stack
| Category | Technology | Purpose |
| --- | --- | --- |
| Backend API | **Next.js Route Handlers** (`src/app/api/**`) | REST endpoints, `next/server` `after()` deferred jobs, service/repository layering |
| Authentication | **Better Auth `1.7.32`** | Email/password signup/login, 7-day DB sessions, CSRF origin guards (with local LAN dev support) |
| Database & Search | **Neon PostgreSQL** + **`pgvector`** + **Prisma `6.19.3`** | Relational storage (31+ models), `768`-dim HNSW vector search, GIN FTS, modern pooled connections and bounded per-process pools |
| Object Storage | **Cloudinary `2.12.1`** | Private `authenticated` storage for original PDFs (`raw`) and MP3/WAV audio (`video`) with Range streaming |
| Primary AI Suite | **Sarvam AI** (`sarvam-105b`, Document AI, `embeddinggemma-2`, `bulbul:v4-flash`, `saaras:v4`, `mayura:v1`) | PDF extraction, embeddings, grounded chat/JSON, MP3 TTS, auto-detect STT, translation |
| Web Search | **Tavily Search API** *(Brave Search supported)* | Live external web retrieval for Web Research & PDF comparison |
| Fallback LLM | **Google Gemini Flash-Lite Chain** | Automatic rotation across `3.1-flash-lite` → `3.5-flash-lite` → `flash-lite-latest` → `3-flash-preview` → `3.5-flash` |
| Visual Understanding | **Configurable Gemini vision model** | Analyzes selected single-page PDF slices with structured evidence; defaults to `gemini-3.5-flash-lite` with `gemini-3.8-flash` fallback |
| Security & Testing | **Rate Limiter**, `%PDF-` magic-byte guard, **Node Test Runner** | Per-user endpoint throttling, strict ownership checks, 57 unit tests (`npm test`) |

---

## 7. Folder Structure

```text
SunoDocs/
├── prisma/
│   ├── schema.prisma                 # 31+ models (Users, Docs, Chunks, Exams, Research…)
│   ├── migrations/                   # SQL migrations (0001–0004)
│   └── sql/                          # pgvector extension & HNSW/GIN setup SQL
├── public/
│   ├── images/                       # SunoDocs logo marks & brand assets
│   └── pdf.worker.min.mjs            # Local PDF.js worker
├── src/
│   ├── app/
│   │   ├── (marketing)/              # /, /features, /how-it-works
│   │   ├── (auth)/                   # /login, /register
│   │   ├── (dashboard)/dashboard/    # Overview, library, reader, chat, audio, voice,
│   │   │                             # quizzes, flashcards, exams, research, bookmarks,
│   │   │                             # analytics, settings
│   │   ├── api/                      # Next.js Route Handlers (documents, chat, audio,
│   │   │                             # voice, summaries, quizzes, flashcards, exams,
│   │   │                             # research, analytics, bookmarks, auth, user)
│   │   ├── globals.css               # Design tokens & utility animations
│   │   ├── layout.tsx                # Fonts, Viewport, Metadata & Providers
│   │   └── manifest.ts               # PWA manifest for mobile Add to Home Screen
│   ├── components/
│   │   ├── audio/                    # AudioPlayer (MP3/WAV, speed, seek, download)
│   │   ├── chat/                     # StudyChatPanel (RAG chat, history, listen)
│   │   ├── dashboard/                # DashboardOverviewClient
│   │   ├── layout/                   # DashboardShell, bottom nav, MarketingHeader/Footer
│   │   ├── marketing/                # HeroPreview (9-slide scroll showcase), FaqAccordion
│   │   ├── reader/                   # PdfViewer (PDF.js), SummaryPanel
│   │   └── ui/                       # Reusable primitives (Button, Input, Select, Dialog…)
│   ├── constants/                    # Limits, language metadata, system prompts
│   ├── lib/
│   │   ├── auth/                     # Better Auth server/client & session guards
│   │   ├── db/                       # Singleton Prisma client (Neon pooler tuning)
│   │   ├── errors/                   # Typed AppError & API response helpers
│   │   ├── gemini/                   # Gemini Flash-Lite fallback chain client
│   │   ├── i18n/                     # English, Bengali & Hindi UI message dictionary
│   │   ├── rag/                      # Page-aware chunker & RRF hybrid retrieval
│   │   ├── rate-limit/               # Configurable per-user sliding rate limiter
│   │   ├── research/                 # Tavily / Brave / Gemini search & LLM providers
│   │   ├── sarvam/                   # Typed clients: chat, doc-ai, embeddings, tts, stt, translate
│   │   ├── storage/                  # Centralized Cloudinary upload/stream/delete layer
│   │   ├── utils/                    # Formatting & class-name helpers
│   │   └── validation/               # Zod request/AI output schemas
│   ├── repositories/                 # Prisma & raw pgvector/FTS SQL repositories
│   ├── services/                     # Business logic (document, chat, summary, audio,
│   │                                 # voice, quiz, flashcard, exam, research)
│   ├── types/                        # Shared TypeScript interfaces
│   └── proxy.ts                      # Next.js 16 optimistic auth redirect guard
├── tests/
│   ├── unit/core.test.mjs            # Core tests (citations, SM-2, scoring, guards…)
│   └── unit/visual.test.mjs          # Visual detection, PDF slicing, RRF, citations
├── .env.example                      # Environment variable template
├── next.config.ts                    # Compression, image formats, LAN dev origins
├── package.json                      # Scripts (-H 0.0.0.0 dev/start, prisma generate)
└── sunodocs-multimodal-architecture.png # Updated multimodal RAG architecture diagram
```

---

## 8. Author

**Suvamoy Samanta**

- **X (Twitter):** [@SuvamoyBuilds](https://x.com/SuvamoyBuilds)
- **GitHub:** [@samnatasuvamoy99](https://github.com/samnatasuvamoy99)

---

## 9. How to Run Locally

### Prerequisites
- **Node.js 20+** and **npm** (or **pnpm 10+**)
- A **Neon PostgreSQL** database (with `pgvector` enabled)
- A **Cloudinary** account (API key/secret)
- A **Sarvam AI** API key
- *(Optional)* **Tavily API key** (live web search) and **Gemini API key** (free-tier fallback LLM)

### Step 1: Clone & Install Dependencies
```bash
git clone https://github.com/samnatasuvamoy99/SunoDocs.git
cd SunoDocs
pnpm install
# or: npm install
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env` and fill in your server-side credentials (**never** prefix secret keys with `NEXT_PUBLIC_`):

```bash
cp .env.example .env
```

Key variables required:
```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST-pooler/DATABASE?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
AUTH_SECRET="your-32-plus-char-random-secret"
APP_URL="http://localhost:3000"

SARVAM_API_KEY="your-sarvam-key"
CLOUDINARY_CLOUD_NAME="your-cloud-name"
CLOUDINARY_API_KEY="your-api-key"
CLOUDINARY_API_SECRET="your-api-secret"

# Optional Web Research & Fallback
WEB_SEARCH_PROVIDER="tavily"
TAVILY_API_KEY="your-tavily-key"
GEMINI_API_KEY="your-gemini-key"
```

### Step 3: Set Up the Database (`Neon` + `pgvector`)
```bash
npx prisma generate
npx prisma db push
```
Then run `prisma/sql/pgvector_setup.sql` once in your Neon SQL Editor to enable the `vector` extension and HNSW/GIN indexes.

### Step 4: Start the Development Server
```bash
npm run dev
```
Open **`http://localhost:3000`** on your computer.

### Opening on Your Phone (Same Wi-Fi)
`dev` and `start` bind to `-H 0.0.0.0` and automatically allow local LAN origins (`192.168.*.*`, `10.*.*.*`, `172.*.*.*`). Check the **`Network:`** URL printed in your terminal (e.g., `http://192.168.x.x:3000`) and open it on your phone.  
*(Note: mobile browsers require HTTPS for microphone recording in Voice Questions & Audio Viva; all other features work over local HTTP Wi-Fi.)*

### Production Build & Verification
```bash
npm test          # Runs 57 unit tests
npm run lint      # Runs ESLint
npm run build     # Runs prisma generate && next build
npm run start     # Serves the production build on http://0.0.0.0:3000
```

> **Windows tip:** Stop any running dev/start server (`Ctrl + C`) before running `npm run build` so `prisma generate` isn't blocked by a locked query-engine DLL.

> **VS Code Prisma warning:** This project uses Prisma 6.19.3. Workspace settings pin the Prisma extension to its Prisma 6 language server. If the editor reports that datasource `url` is unsupported, run **Prisma: Restart Language Server** from the Command Palette. Verify the project schema with `pnpm exec prisma validate`; Prisma 7 datasource migration instructions do not apply to this version.
