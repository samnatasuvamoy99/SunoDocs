import Link from "next/link";
import {
  ArrowRight,
  Database,
  FileUp,
  Headphones,
  MessageSquareText,
  ScanText,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const PIPELINE = [
  {
    step: "01",
    icon: FileUp,
    title: "Secure PDF Upload",
    description:
      "Your PDF is validated for MIME type, signature, and file size, saved safely as an authenticated asset in Cloudinary, and tracked with a durable database status.",
  },
  {
    step: "02",
    icon: ScanText,
    title: "Sarvam Document AI Extraction",
    description:
      "The backend submits parse jobs asynchronously (up to 20 pages per batch) and polls status until structured page-by-page text is ready.",
  },
  {
    step: "03",
    icon: Database,
    title: "Page-Aware Chunking & Indexing",
    description:
      "Text is split into overlapping chunks preserving page numbers and embedded via Sarvam embeddinggemma-2 (768 dims) into pgvector with full-text fallback.",
  },
  {
    step: "04",
    icon: MessageSquareText,
    title: "Cited Q&A with Sarvam 105B",
    description:
      "Questions retrieve only the most relevant chunks from your own document. Every citation is resolved server-side so you can click directly to the source page.",
  },
  {
    step: "05",
    icon: Headphones,
    title: "Multilingual Audio via Bulbul",
    description:
      "Summaries and explanations can be synthesized in English, Bengali, or Hindi and stored privately in Cloudinary to avoid unnecessary regeneration.",
  },
  {
    step: "06",
    icon: Trophy,
    title: "Quizzes, Flashcards & Progress",
    description:
      "Turn any chapter into practice quizzes and spaced-repetition flashcards while automatically tracking your reading progress and study streaks.",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <Badge variant="peach" className="mb-3">
          Transparent Architecture
        </Badge>
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          How SunoDocs turns PDFs into interactive learning
        </h1>
        <p className="mt-4 text-base text-muted leading-relaxed">
          No Redis queues or brittle hacks — just clean, durable database state,
          server-side Sarvam AI integrations, and verifiable page citations.
        </p>
      </div>

      <div className="mt-14 grid gap-5 md:grid-cols-2">
        {PIPELINE.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.step} className="p-6">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-xs font-semibold tracking-widest text-muted">
                  STAGE {item.step}
                </span>
              </div>
              <h2 className="mt-4 text-lg font-semibold text-foreground">
                {item.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {item.description}
              </p>
            </Card>
          );
        })}
      </div>

      <div className="mt-14 flex flex-wrap items-center justify-center gap-3">
        <Link href="/register">
          <Button size="xl">
            Start Learning
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
        <Link href="/dashboard">
          <Button variant="secondary" size="xl">
            Explore Dashboard Shell
          </Button>
        </Link>
      </div>
    </div>
  );
}
