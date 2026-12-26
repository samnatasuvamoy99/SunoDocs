import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileSearch,
  Globe2,
  Headphones,
  HelpCircle,
  Layers,
  Mic,
  ShieldCheck,
  Sparkles,
  BarChart3,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const DETAILED_FEATURES = [
  {
    icon: BookOpen,
    title: "Built-in PDF Reader Workspace",
    description:
      "Read textbooks and notes side-by-side with your AI tutor. Zoom, jump to pages, enter fullscreen mode, and highlight cited passages.",
  },
  {
    icon: FileSearch,
    title: "Hybrid Vector + Full-Text RAG",
    description:
      "Page-aware chunking with pgvector cosine search (Sarvam embeddinggemma-2, 768 dims) and PostgreSQL full-text fallback for precision retrieval.",
  },
  {
    icon: Sparkles,
    title: "Grounded Summaries (5 Modes)",
    description:
      "Generate Short, Detailed, Beginner-friendly, Important Points, or Exam Prep Notes with definitions, takeaways, and cached reuse.",
  },
  {
    icon: Globe2,
    title: "Natural Multilingual Explanations",
    description:
      "Switch smoothly between English, Bengali, and Hindi across chat, summaries, quizzes, flashcards, and audio without breaking technical terms.",
  },
  {
    icon: Headphones,
    title: "Audio Learning via Sarvam Bulbul",
    description:
      "Listen to explanations and chapter summaries with play/pause, seek, speed controls, download support, and smart storage caching.",
  },
  {
    icon: Mic,
    title: "Voice Questions via Sarvam Saaras",
    description:
      "Ask questions naturally by voice. Audio is transcribed securely on the server and routed directly through your document RAG pipeline.",
  },
  {
    icon: HelpCircle,
    title: "Validated Quizzes",
    description:
      "Generate MCQs, True/False, and conceptual checks from chosen chapters. Every AI response is strictly schema-validated with Zod.",
  },
  {
    icon: Layers,
    title: "Spaced-Repetition Flashcards",
    description:
      "Flip cards, shuffle decks, mark items known or for revision, and build long-term retention backed by SM-2-ready database scheduling.",
  },
  {
    icon: BarChart3,
    title: "Learning Analytics",
    description:
      "Monitor weekly study activity, reading hours, completed chapters, learning streaks, and average quiz accuracy from real database data.",
  },
  {
    icon: ShieldCheck,
    title: "Private & Secure Architecture",
    description:
      "Server-side API keys only, validated PDF MIME signatures, strict ownership enforcement on every route, and zero client exposure.",
  },
];

export default function FeaturesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <Badge variant="violet" className="mb-3">
          Platform Capabilities
        </Badge>
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Every tool for modern document learning
        </h1>
        <p className="mt-4 text-base text-muted leading-relaxed">
          SunoDocs brings reading, retrieval-augmented Q&amp;A, multilingual AI,
          audio explanations, and active recall together under one clean SaaS
          workspace.
        </p>
      </div>

      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {DETAILED_FEATURES.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} className="p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-foreground">
                {item.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {item.description}
              </p>
            </Card>
          );
        })}
      </div>

      <div className="mt-14 text-center">
        <Link href="/register">
          <Button size="xl">
            Get Started Free
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    </div>
  );
}
