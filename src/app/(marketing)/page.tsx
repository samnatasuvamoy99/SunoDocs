import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  ClipboardList,
  FileSearch,
  Globe2,
  Headphones,
  HelpCircle,
  Lock,
  Mic,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { LearningScene } from "@/components/marketing/learning-scene";
import styles from "@/components/marketing/landing-depth.module.css";
import { HeroPreview } from "@/components/marketing/hero-preview";
import { FaqAccordion, type FaqItem } from "@/components/marketing/faq-accordion";

const KEY_FEATURES = [
  {
    icon: FileSearch,
    title: "Page-Cited AI Answers",
    description:
      "Every answer is grounded in retrieved chunks from your actual PDF, with clickable page references that jump straight to the passage.",
    tint: "bg-primary-soft text-primary",
  },
  {
    icon: Globe2,
    title: "Bengali, Hindi & English",
    description:
      "Learn complex topics naturally in your language while preserving formulas, code syntax, and essential technical terminology.",
    tint: "bg-peach text-orange",
  },
  {
    icon: Headphones,
    title: "Audio Explanations",
    description:
      "Convert chapter summaries and AI answers into natural spoken audio powered by Sarvam Bulbul — cached for instant replay.",
    tint: "bg-teal-soft text-teal",
  },
  {
    icon: Mic,
    title: "Voice Questions",
    description:
      "Speak your doubts directly into the app. Sarvam Saaras auto-detects your language and retrieves cited answers from your PDF.",
    tint: "bg-primary-soft text-primary",
  },
  {
    icon: HelpCircle,
    title: "Quizzes & Flashcards",
    description:
      "Generate validated MCQs, true/false checks, conceptual prompts, and SM-2 spaced-repetition flashcards from any page range.",
    tint: "bg-peach text-orange",
  },
  {
    icon: BarChart3,
    title: "360° Learning Analytics",
    description:
      "Track real performance across every section — reading, chats, audio, quizzes, flashcards, mock exams, web research, and language usage.",
    tint: "bg-teal-soft text-teal",
  },
  {
    icon: ClipboardList,
    title: "AI Mock Exam & Viva Studio",
    description:
      "Take timed Written, Audio/Viva, or Mixed exams with 8 question types, server-side grading, negative marking, and weak-topic practice.",
    tint: "bg-primary-soft text-primary",
  },
  {
    icon: Search,
    title: "AI Web Research Assistant",
    description:
      "Research live websites via Tavily & compare external docs directly against your uploaded PDFs — with Sarvam 105B and Gemini Flash-Lite failover.",
    tint: "bg-peach text-orange",
  },
  {
    icon: ShieldCheck,
    title: "Private & Verified Sources",
    description:
      "Authenticated Cloudinary storage, strict user-isolated RAG, and server-resolved citations — never fabricated URLs or page numbers.",
    tint: "bg-teal-soft text-teal",
  },
];

const NEW_SPOTLIGHT_FEATURES = [
  {
    eyebrow: "New · Priority 1",
    icon: ClipboardList,
    accent: "bg-primary-soft text-primary",
    border: "hover:border-primary/35",
    title: "AI Mock Exam & Viva Studio",
    summary:
      "Prepare like a real exam hall with both written tests and conversational voice-based viva examinations in English, বাংলা, and हिन्दी.",
    bullets: [
      "Written, Audio/Viva & Mixed modes across 8 question types",
      "Drift-free timer, auto-save, mark-for-review & auto-submit",
      "Sarvam Bulbul speaks questions; Saaras transcribes answers",
      "Rubric grading, missing concepts & weak-topic practice exams",
    ],
    href: "/dashboard/exams",
    cta: "Open Exam Studio",
  },
  {
    eyebrow: "New · Priority 2",
    icon: Search,
    accent: "bg-peach text-orange",
    border: "hover:border-orange/40",
    title: "AI Web Research Assistant",
    summary:
      "Go beyond your PDFs without leaving SunoDocs. Retrieve live web results and compare official documentation side-by-side with your notes.",
    bullets: [
      "5 modes: Quick, Deep, Compare Sources, Simple & With My PDFs",
      "Tavily live search + Sarvam 105B & Gemini Flash-Lite failover",
      "Clear My Document vs Web Source labels & source types",
      "Follow-up Q&A, save to library & export briefings as Markdown",
    ],
    href: "/dashboard/research",
    cta: "Open Web Research",
  },
  {
    eyebrow: "Upgraded · Insights",
    icon: BarChart3,
    accent: "bg-teal-soft text-teal",
    border: "hover:border-teal/40",
    title: "360° Performance Analytics",
    summary:
      "Every action you take feeds one unified, real-time performance dashboard — helping you spot weak chapters before exams.",
    bullets: [
      "Live KPIs across Reading, Chat, Summaries, Audio & Research",
      "SM-2 flashcard mastery, due reviews & quiz/exam averages",
      "Language usage breakdown across English, বাংলা & हिन्दी",
      "Auto-surfaced weak topics & personalized next-step links",
    ],
    href: "/dashboard/analytics",
    cta: "Explore Analytics",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    icon: Upload,
    tint: "bg-primary-soft text-primary",
    title: "Upload your PDF",
    description:
      "Drag in textbooks, lecture notes, or research papers. Sarvam Document AI extracts clean page-by-page text asynchronously.",
  },
  {
    step: "02",
    icon: Sparkles,
    tint: "bg-peach text-orange",
    title: "Read & ask with citations",
    description:
      "Open the 3-pane PDF reader workspace. Ask questions in plain language and click every source badge to verify the exact page.",
  },
  {
    step: "03",
    icon: Headphones,
    tint: "bg-teal-soft text-teal",
    title: "Listen, quiz & retain",
    description:
      "Switch to Bengali, Hindi, or English anytime. Generate audio summaries, practice quizzes, and flashcards for exam readiness.",
  },
];

const LANGUAGE_CARDS = [
  {
    native: "English",
    label: "Academic English",
    voice: "aparna_en_edtech",
    sample:
      "Clear, concise explanations with step-by-step examples and exact textbook page citations.",
    badge: "en-IN",
    accent: "bg-primary-soft text-primary",
    borderTint: "hover:border-primary/30",
  },
  {
    native: "বাংলা",
    label: "Bengali + Technical Terms",
    voice: "roopa_bn_conversational",
    sample:
      "সহজ ও স্বাভাবিক বাংলায় বোঝানো হয়, সাথে গুরুত্বপূর্ণ English technical term ও formula অক্ষুণ্ণ থাকে।",
    badge: "bn-IN",
    accent: "bg-peach text-orange",
    borderTint: "hover:border-orange/35",
  },
  {
    native: "हिन्दी",
    label: "Hindi + Technical Terms",
    voice: "kavya_hi_conversational",
    sample:
      "सरल और स्पष्ट हिंदी में समझाया जाता है, जबकि आवश्यक तकनीकी शब्द, सूत्र और कोड वैसे ही सुरक्षित रहते हैं।",
    badge: "hi-IN",
    accent: "bg-teal-soft text-teal",
    borderTint: "hover:border-teal/35",
  },
];

const WORKFLOW_STEPS = [
  "Upload PDF",
  "Read & Cite",
  "Switch Language",
  "Listen Audio",
  "Web Research",
  "Quizzes & Cards",
  "Mock Exam / Viva",
  "360° Analytics",
];

const PRIVACY_PILLARS = [
  {
    icon: ShieldCheck,
    tint: "bg-primary-soft text-primary border-primary/15",
    title: "Private user library",
    desc: "Every PDF, extracted page, and chat stays isolated strictly to your own account.",
  },
  {
    icon: FileSearch,
    tint: "bg-peach text-orange border-orange/20",
    title: "Verified page citations",
    desc: "Answers resolve strictly against indexed chunk IDs so pages are never invented.",
  },
  {
    icon: Lock,
    tint: "bg-primary-soft text-primary border-primary/15",
    title: "No public file URLs",
    desc: "Uploaded books and audio sit behind authenticated Cloudinary delivery and signed checks.",
  },
  {
    icon: Trash2,
    tint: "bg-peach text-orange border-orange/20",
    title: "Delete anytime",
    desc: "Removing a document wipes its embeddings, chats, summaries, and cloud file together.",
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "How does SunoDocs keep answers accurate and avoid hallucinations?",
    answer:
      "Every document is split into page-aware chunks and indexed in PostgreSQL with pgvector embeddings plus full-text search fallback. When you ask a question, SunoDocs retrieves the top matching passages first and resolves every citation ID on the server so the model cannot invent page numbers.",
  },
  {
    question: "Which languages are supported right now?",
    answer:
      "SunoDocs supports English (en-IN), Bengali (bn-IN), and Hindi (hi-IN) across dashboard UI copy, AI answers, chapter summaries, quiz generation, flashcards, voice detection, and Bulbul text-to-speech explanations.",
  },
  {
    question: "Does it translate technical terms awkwardly into Bengali or Hindi?",
    answer:
      "No. Our prompts explicitly preserve mathematical formulas, programming syntax, and commonly used English technical terms so explanations feel natural and exam-ready.",
  },
  {
    question: "Are my uploaded PDFs private?",
    answer:
      "Yes. Documents and generated audio are stored privately in Cloudinary as authenticated assets, and every database query, chunk retrieval, and API route enforces strict user-ownership verification.",
  },
  {
    question: "What happens if a PDF is large or scanned?",
    answer:
      "SunoDocs submits PDFs asynchronously to Sarvam Document AI in configurable batches (up to 20 pages per parse job) and tracks durable status transitions — UPLOADED, QUEUED, PROCESSING, COMPLETED, or FAILED — without holding open browser requests.",
  },
];

export default function LandingPage() {
  return (
    <div className={`${styles.landing} overflow-x-clip`}>
      <section className={styles.hero}>
        <div className={styles.heroGrid}>
          <div>
            <h1 className={styles.headline}>Go beyond reading.<em>Start understanding.</em></h1>
            <p className={styles.description}>
              Turn your PDFs into conversations, clear explanations, and those
              little “now I get it” moments. Your AI study companion, in English,
              <span lang="bn"> বাংলা</span>, and <span lang="hi">हिन्दी</span>.
            </p>
            <div className={styles.actions}>
              <Link href="/register" className={styles.primaryButton}>Start learning free <ArrowRight size={16} /></Link>
              <Link href="#workspace-preview" className={styles.secondaryButton}><Play size={13} /> Take a look inside</Link>
            </div>
            <div className={styles.trust}>
              <span><ShieldCheck size={12} /> Private by design</span>
              <span><FileSearch size={12} /> Page-cited answers</span>
              <span><Globe2 size={12} /> Three languages</span>
            </div>
          </div>
          <LearningScene />
        </div>
        <div className={styles.heroFooter}>
          <p>Less overwhelm. <strong>More light-bulb moments.</strong></p>
          <div className={styles.capabilities}>
            <span><BookOpen size={15} /> Read &amp; discover</span>
            <span><Headphones size={15} /> Listen &amp; learn</span>
            <span><Sparkles size={15} /> Practice &amp; grow</span>
          </div>
        </div>
      </section>

      <section id="workspace-preview" className={`${styles.previewSection} scroll-mt-20 text-center`}>
        <p className={styles.sectionLabel}>A space for your curious mind</p>
        <h2 className={styles.previewHeading}>Everything you need.<br /><em>Beautifully connected.</em></h2>
        <p className={styles.previewDescription}>From your first question to your next big breakthrough. Explore the tools that turn your notes into knowledge.</p>
        <HeroPreview />
      </section>

      {/* 2. Key Features (#F5F7FB) */}
      <section
        id="features"
        className="scroll-mt-20 border-t border-border/60 bg-background py-20 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Key features
            </p>
            <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Built for real{" "}
              <span className="font-serif font-normal italic text-primary sm:text-[52px]">
                comprehension.
              </span>
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Combine reading, cited Q&amp;A, multilingual explanations, audio
              playback, and active recall inside one calm workspace.
            </p>
          </div>

          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {KEY_FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className={`${styles.depthCard} group rounded-2xl border border-border bg-surface p-6 hover:border-primary/25`}
                >
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${feature.tint}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-[16px] font-bold text-foreground">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Spotlight: 3 Major Capabilities (Mock Exam, Web Research, 360° Analytics) */}
      <section
        id="new-features"
        className="scroll-mt-20 border-t border-border/60 bg-surface py-20 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-orange">
              What&apos;s new in SunoDocs
            </p>
            <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Three power tools for{" "}
              <span className="font-serif font-normal italic bg-gradient-to-r from-[#4656C8] via-[#8F65A6] to-[#E9864A] bg-clip-text text-transparent sm:text-[52px]">
                exam mastery.
              </span>
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Practice under real exam conditions, verify ideas against live web
              documentation, and measure every section from one analytics hub.
            </p>
          </div>

          <div className="mt-14 grid gap-6 lg:grid-cols-3">
            {NEW_SPOTLIGHT_FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className={`${styles.depthCard} flex flex-col justify-between rounded-3xl border border-border bg-background p-7 shadow-subtle transition-all duration-200 hover:-translate-y-0.5 hover:bg-surface hover:shadow-card ${item.border}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.accent}`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                        {item.eyebrow}
                      </span>
                    </div>

                    <h3 className="mt-5 text-xl font-bold tracking-tight text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {item.summary}
                    </p>

                    <ul className="mt-5 space-y-2.5 text-xs leading-relaxed text-foreground">
                      {item.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={item.href}
                    className="mt-7 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    {item.cta}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. How SunoDocs Works (#FFFFFF) */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-t border-border/60 bg-background py-20 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-orange">
              How it works
            </p>
            <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              From PDF to mastery in{" "}
              <span className="font-serif font-normal italic bg-gradient-to-r from-[#4656C8] to-[#E9864A] bg-clip-text text-transparent sm:text-[52px]">
                three steps.
              </span>
            </h2>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className={`${styles.depthCard} relative flex flex-col rounded-2xl border border-border bg-background p-7 hover:border-primary/25 hover:bg-surface`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.tint}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-serif text-3xl italic text-border-strong">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Supported Languages (#F5F7FB) */}
      <section
        id="languages"
        className="scroll-mt-20 border-t border-border/60 bg-background py-20 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              Multilingual by design
            </p>
            <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Study naturally in{" "}
              <span className="font-serif font-normal italic text-primary sm:text-[52px]">
                your language.
              </span>
            </h2>
            <p className="mt-4 text-base text-muted">
              One language switch updates the dashboard, AI answers, summaries,
              quizzes, flashcards, and spoken Bulbul voices together.
            </p>
          </div>

          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {LANGUAGE_CARDS.map((lang) => (
              <div
                key={lang.badge}
                className={`${styles.depthCard} rounded-2xl border border-border bg-surface p-6 shadow-subtle transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card ${lang.borderTint}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-2xl font-extrabold tracking-tight text-foreground">
                    {lang.native}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${lang.accent}`}
                  >
                    {lang.badge}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-muted">
                  {lang.label}
                </p>
                <p className="mt-4 rounded-xl border border-border/80 bg-background p-4 text-sm leading-relaxed text-foreground">
                  {lang.sample}
                </p>
                <p className="mt-3 text-[11px] font-medium text-muted">
                  Bulbul voice: <span className="text-foreground">{lang.voice}</span>
                </p>
              </div>
            ))}
          </div>

          {/* 5. Compact Learning Loop strip inside the same calm band */}
          <div
            id="workflow"
            className="scroll-mt-24 mt-14 rounded-3xl border border-primary/15 bg-gradient-to-r from-[#EEF0FB] via-[#FFFFFF] to-[#FFF0E6] p-8 text-center shadow-subtle sm:p-10"
          >
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              End-to-end learning loop
            </p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              From dense PDF to{" "}
              <span className="font-serif font-normal italic bg-gradient-to-r from-[#4656C8] to-[#E9864A] bg-clip-text text-transparent">
                confident recall.
              </span>
            </h3>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
              {WORKFLOW_STEPS.map((label, idx) => (
                <div
                  key={label}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground shadow-subtle sm:text-sm"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-soft text-[10px] font-bold text-primary">
                    {idx + 1}
                  </span>
                  {label}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Privacy & Control Wave Section (#FFFFFF) */}
      <section className="border-t border-border/60 bg-surface py-20 text-center sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
            Privacy and control
          </p>
          <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
            Your documents.{" "}
            <span className="font-serif font-normal italic text-primary sm:text-[54px]">
              Your control.
            </span>
          </h2>

          <div className="relative mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <svg
              aria-hidden="true"
              viewBox="0 0 900 44"
              fill="none"
              preserveAspectRatio="none"
              className="pointer-events-none absolute left-[12%] right-[12%] top-6 hidden h-10 w-[76%] lg:block"
            >
              <path
                d="M0 24 C 75 0, 150 48, 225 24"
                stroke="#4656C8"
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
              <path
                d="M300 24 C 375 0, 450 48, 525 24"
                stroke="#E9864A"
                strokeOpacity="0.55"
                strokeWidth="1.5"
              />
              <path
                d="M600 24 C 675 0, 750 48, 825 24"
                stroke="#4656C8"
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
            </svg>

            {PRIVACY_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="relative z-10 flex flex-col items-center"
                >
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-full border-4 border-surface shadow-card transition-transform duration-200 hover:scale-105 ${item.tint}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-5 text-base font-bold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 max-w-[230px] text-sm leading-relaxed text-muted">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>

          <p className="mx-auto mt-12 max-w-2xl text-sm leading-relaxed text-muted">
            API keys stay strictly on the server and your study materials are
            never shared across accounts. Every file request verifies ownership
            before streaming your private PDF or audio clip.
          </p>

          <Link
            href="/features"
            className="mt-7 inline-flex h-11 items-center gap-2 rounded-full border border-primary/25 bg-surface px-6 text-sm font-semibold text-primary shadow-subtle transition-colors hover:bg-primary-soft"
          >
            <ShieldCheck className="h-4 w-4" />
            Explore platform details
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* 7. FAQ (#F5F7FB) */}
      <section
        id="faqs"
        className="scroll-mt-20 border-t border-border/60 bg-background py-20 sm:py-24"
      >
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
              FAQs
            </p>
            <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Frequently asked{" "}
              <span className="font-serif font-normal italic text-primary sm:text-[42px]">
                questions.
              </span>
            </h2>
            <p className="mt-3 text-sm text-muted">
              Key details about grounded citations, supported languages, privacy,
              and PDF extraction.
            </p>
          </div>
          <FaqAccordion items={FAQ_ITEMS} />
        </div>
      </section>

      {/* 8. Final Editorial CTA Band (#FFFFFF) */}
      <section className="border-t border-border/60 bg-surface py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className={`${styles.finalCta} relative overflow-hidden rounded-3xl border border-primary/15 px-6 py-12 text-center shadow-card sm:px-12 sm:py-16`}
            style={{
              background:
                "radial-gradient(60% 100% at 0% 50%, rgba(70, 86, 200, 0.14) 0%, transparent 70%), radial-gradient(55% 100% at 100% 50%, rgba(233, 134, 74, 0.16) 0%, transparent 70%), #FFFFFF",
            }}
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
              <BookOpenCheck className="h-4 w-4" />
              Ready to learn smarter?
            </div>
            <h2 className="mx-auto mt-3 max-w-2xl text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Upload your first PDF and{" "}
              <span className="font-serif font-normal italic bg-gradient-to-r from-[#4656C8] via-[#8F65A6] to-[#E9864A] bg-clip-text text-transparent sm:text-[52px]">
                meet your AI tutor.
              </span>
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
              Ask cited questions, switch effortlessly between English, বাংলা,
              and हिन्दी, and turn dense chapters into audio and active recall.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-orange px-7 text-sm font-semibold text-white transition-all shadow-[0_10px_28px_rgba(233,134,74,0.34)] hover:bg-orange-hover hover:shadow-[0_12px_32px_rgba(233,134,74,0.42)] active:scale-[0.98]"
              >
                Start Learning
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-border-strong bg-surface px-7 text-sm font-semibold text-foreground shadow-subtle transition-all hover:border-primary/35 hover:bg-background"
              >
                Log in
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
