"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, BrainCircuit, GraduationCap, Network, RefreshCw, Target } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAppLanguage } from "@/components/providers";
import { VisualEvidencePreview } from "@/components/chat/visual-evidence-preview";
import { cn } from "@/lib/utils/cn";
import { SUBJECTS } from "@/lib/adaptive/schemas";

interface Source { id: string; type: string; documentId: string | null; chunkId: string | null; pageNumber: number | null; url: string | null; title: string; excerpt: string; visualElementId: string | null;
  visualElement?: { boundingBox: { x: number; y: number; width: number; height: number }; type: "IMAGE" | "DIAGRAM" | "TABLE" | "GRAPH" | "EQUATION" | "FLOWCHART" } | null }
interface Concept { id: string; name: string; description: string; module: string; objectives: string[]; aliases: Record<string, string[]>;
  estimate: number | null; attempts: number; correct: number; category: string; difficulty: string; sources: Source[];
  prerequisites: Array<{ prerequisiteId: string; kind: string }> }
interface Task { id: string; conceptId: string | null; day: string; activity: string; minutes: number; reason: string; status: string; href: string }
interface EvidenceHistory { events: Array<{ id: string; type: string; status: string; createdAt: string; evidence: { correct?: boolean | null; quality?: string; marks?: number; maximum?: number } }>;
  history: Array<{ id: string; updatedProbability: number; createdAt: string; modelVersion: string }>; misconceptions: string[] }
interface Overview { subjectId?: string; profile: { mode: string; goals: string; dailyMinutes: number; level: string; language: string } | null;
  subjects: Array<{ id: string; name: string }>; concepts: Concept[]; tasks: Task[];
  recommendations: Array<{ conceptId: string; name: string; activity: string; reason: string; minutes: number; blocked: boolean }>;
  mastery: { estimate: number | null; assessed: number; total: number; method: string };
  revision: { due: number; overdue: number; upcoming: number }; eventFailures: number }

async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) throw new Error(json?.error?.message ??
    (response.status >= 500 ? "The learning service is temporarily unavailable. Your progress is preserved. Please retry shortly." : "Could not complete this action."));
  return json.data;
}

const panel = "rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4";
const inputStyle = "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground";
const words = {
  "en-IN": { title: "Adaptive Learning", subtitle: "One learning profile. Your PDFs or any subject.", withPdf: "Learn with My PDFs", withoutPdf: "Learn without PDFs", plan: "Today's Study Plan", graph: "Concept Knowledge Graph", diagnostic: "Start Diagnostic", practice: "Start Adaptive Quiz", next: "Learn Next Recommended Concept", empty: "Choose a learning mode to build your first curriculum.", assessed: "Not Assessed", weak: "Not Identified", confidence: "Insufficient Evidence", create: "Create Learning Plan", switch: "Change subject or learning mode" },
  "bn-IN": { title: "অভিযোজিত শিক্ষা", subtitle: "একটি শেখার প্রোফাইল। আপনার PDF বা যেকোনো বিষয়।", withPdf: "আমার PDF দিয়ে শিখুন", withoutPdf: "PDF ছাড়াই শিখুন", plan: "আজকের পড়ার পরিকল্পনা", graph: "ধারণার জ্ঞানচিত্র", diagnostic: "প্রাথমিক মূল্যায়ন শুরু", practice: "অভিযোজিত কুইজ শুরু", next: "পরবর্তী প্রস্তাবিত ধারণা শিখুন", empty: "প্রথম পাঠক্রম তৈরি করতে শেখার পদ্ধতি বেছে নিন।", assessed: "মূল্যায়ন হয়নি", weak: "চিহ্নিত হয়নি", confidence: "পর্যাপ্ত প্রমাণ নেই", create: "শেখার পরিকল্পনা তৈরি করুন", switch: "বিষয় বা শেখার পদ্ধতি বদলান" },
  "hi-IN": { title: "अनुकूली शिक्षा", subtitle: "एक सीखने की प्रोफ़ाइल। आपकी PDF या कोई भी विषय।", withPdf: "मेरी PDF से सीखें", withoutPdf: "PDF के बिना सीखें", plan: "आज की अध्ययन योजना", graph: "अवधारणा ज्ञान ग्राफ", diagnostic: "प्रारंभिक मूल्यांकन शुरू करें", practice: "अनुकूली क्विज़ शुरू करें", next: "अगली सुझाई गई अवधारणा सीखें", empty: "पहला पाठ्यक्रम बनाने के लिए सीखने का तरीका चुनें।", assessed: "मूल्यांकन नहीं हुआ", weak: "पहचान नहीं हुई", confidence: "अपर्याप्त प्रमाण", create: "अध्ययन योजना बनाएँ", switch: "विषय या सीखने का तरीका बदलें" },
};

export default function AdaptiveLearningPage() {
  const { language } = useAppLanguage();
  const copy = words[language];
  const router = useRouter(), queryClient = useQueryClient();
  const [subjectId, setSubjectId] = React.useState("");
  const [mode, setMode] = React.useState<"DOCUMENT" | "SUBJECT">("SUBJECT");
  const [subject, setSubject] = React.useState(SUBJECTS[0]);
  const [customSubject, setCustomSubject] = React.useState("");
  const [goals, setGoals] = React.useState("");
  const [minutes, setMinutes] = React.useState(30);
  const [level, setLevel] = React.useState("NOT_SURE");
  const [examDate, setExamDate] = React.useState("");
  const [documents, setDocuments] = React.useState<string[]>([]);
  const [activities, setActivities] = React.useState(["LEARN", "QUIZ", "REVISION"]);
  const [showOnboarding, setShowOnboarding] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState("");
  const [difficulty, setDifficulty] = React.useState("");
  const [examMode, setExamMode] = React.useState("WRITTEN");
  const [resetConfirm, setResetConfirm] = React.useState(false);
  const [rescheduleDay, setRescheduleDay] = React.useState("");

  const overviewQuery = useQuery({ queryKey: ["adaptive-learning", subjectId], queryFn: () => api<Overview>(`/api/adaptive-learning/overview${subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ""}`), staleTime: 30000 });
  const docsQuery = useQuery({ queryKey: ["adaptive-ready-documents"], queryFn: () => api<{ items: Array<{ id: string; title: string }> }>("/api/documents?status=COMPLETED&limit=50"), staleTime: 60000 });
  const data = overviewQuery.data;
  const effectiveSubjectId = subjectId || data?.subjectId || "";
  const selected = data?.concepts.find(c => c.id === selectedId) ?? data?.concepts[0];
  const evidenceQuery = useQuery({ queryKey: ["adaptive-evidence", selected?.id], enabled: Boolean(selected),
    queryFn: () => api<EvidenceHistory>(`/api/adaptive-learning/evidence?conceptId=${encodeURIComponent(selected!.id)}`), staleTime: 30000 });
  const update = () => queryClient.invalidateQueries({ queryKey: ["adaptive-learning"] });
  const onError = (error: Error) => toast.error(error.message);
  const onboard = useMutation({ mutationFn: () => api<{ id: string }>("/api/adaptive-learning/onboarding", "POST", {
    subject: subject === "custom" ? customSubject : subject, mode, documentIds: mode === "DOCUMENT" ? documents : [],
    goals, dailyMinutes: minutes, level, language, examDate: examDate || null, activities,
  }), onSuccess: async result => { setSubjectId(result.id); setShowOnboarding(false); await update(); toast.success("Curriculum ready. Topics remain unassessed until you answer questions."); }, onError });
  const practice = useMutation({ mutationFn: ({ diagnostic = false, weak = false, conceptId }: { diagnostic?: boolean; weak?: boolean; conceptId?: string }) => api<{ id: string }>(`/api/adaptive-learning/${diagnostic ? "diagnostic" : "adaptive-quiz"}`, "POST", {
    subjectId: effectiveSubjectId, conceptId, purpose: weak ? "WEAK_TOPICS" : "PRACTICE", difficulty: difficulty || undefined,
  }), onSuccess: result => router.push(`/dashboard/quizzes?quiz=${result.id}`), onError });
  const plan = useMutation({ mutationFn: () => api("/api/adaptive-learning/study-plan/generate", "POST", { subjectId: effectiveSubjectId }), onSuccess: update, onError });
  const taskUpdate = useMutation({ mutationFn: ({ id, ...body }: { id: string; status?: string; day?: string }) => api(`/api/adaptive-learning/study-tasks/${id}`, "PATCH", body), onSuccess: update, onError });
  const exam = useMutation({ mutationFn: async (conceptId?: string) => {
    const result = await api<{ id: string }>("/api/adaptive-learning/adaptive-exam", "POST", { subjectId: effectiveSubjectId, conceptId: conceptId ?? selected?.id, difficulty: difficulty || undefined, mode: examMode });
    return api<{ id: string }>(`/api/exams/${result.id}/start`, "POST");
  }, onSuccess: result => router.push(`/dashboard/exams/attempt/${result.id}`), onError });
  const reset = useMutation({ mutationFn: () => api("/api/adaptive-learning/profile", "DELETE"), onSuccess: async () => {
    setSubjectId(""); setSelectedId(""); setResetConfirm(false); await update();
  }, onError });
  const busy = onboard.isPending || practice.isPending || exam.isPending;
  const weak = data?.concepts.filter(c => c.category === "Needs Practice") ?? [];
  const strong = data?.concepts.filter(c => ["Proficient", "Estimated Mastery"].includes(c.category)) ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const tasks = data?.tasks.filter(t => t.day.slice(0, 10) <= today) ?? [];

  return <div className="mx-auto max-w-7xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="flex items-center gap-3 text-2xl font-bold"><BrainCircuit className="h-7 w-7 text-primary" />{copy.title}</h1><p className="mt-1 text-sm text-muted">{copy.subtitle}</p></div>
      <Button variant="secondary" onClick={() => setShowOnboarding(v => !v)}>{copy.switch}</Button>
    </div>
    {overviewQuery.isError && <div role="alert" className={panel}><p>{overviewQuery.error.message}</p><Button onClick={() => overviewQuery.refetch()}>Retry</Button></div>}
    {overviewQuery.isLoading && <p role="status">Loading your learning profile…</p>}
    {(showOnboarding || (data && !data.concepts.length)) && <section className={panel} aria-label="Learning onboarding">
      <div className="grid gap-3 sm:grid-cols-2">
        {(["DOCUMENT", "SUBJECT"] as const).map(value => <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)} className={cn("rounded-2xl border p-5 text-left", mode === value ? "border-primary bg-primary-soft" : "border-border bg-background")}>
          {value === "DOCUMENT" ? <BookOpen className="mb-2 text-primary" /> : <GraduationCap className="mb-2 text-teal" />}
          <span className="font-semibold">{value === "DOCUMENT" ? copy.withPdf : copy.withoutPdf}</span>
          <p className="mt-2 text-sm text-muted">{value === "DOCUMENT" ? "Multimodal RAG · verified PDF pages · diagrams and tables" : "Subject selection · curriculum · educational sources · no PDF required"}</p>
        </button>)}
      </div>
      <form onSubmit={e => { e.preventDefault(); onboard.mutate(); }} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Subject<select className={inputStyle} value={subject} onChange={e => setSubject(e.target.value)}>{SUBJECTS.map(s => <option key={s}>{s}</option>)}<option value="custom">Custom subject</option></select></label>
          {subject === "custom" && <label className="space-y-1 text-sm">Custom topic<input required minLength={2} maxLength={100} className={inputStyle} value={customSubject} onChange={e => setCustomSubject(e.target.value)} /></label>}
          <label className="space-y-1 text-sm">Current level<select className={inputStyle} value={level} onChange={e => setLevel(e.target.value)}>{["NOT_SURE", "BEGINNER", "INTERMEDIATE", "ADVANCED"].map(v => <option key={v} value={v}>{v.replace("_", " ")}</option>)}</select></label>
          <label className="space-y-1 text-sm">Daily study minutes<input required type="number" min={5} max={480} className={inputStyle} value={minutes} onChange={e => setMinutes(Number(e.target.value))} /></label>
          <label className="space-y-1 text-sm">Target exam date (optional)<input type="date" min={today} className={inputStyle} value={examDate} onChange={e => setExamDate(e.target.value)} /></label>
        </div>
        <label className="block space-y-1 text-sm">Learning goals<textarea required minLength={3} maxLength={1500} className={inputStyle} placeholder="What would you like to understand or prepare for?" value={goals} onChange={e => setGoals(e.target.value)} /></label>
        <fieldset className="flex flex-wrap gap-4 text-sm"><legend className="mb-2">Preferred activities</legend>{["LEARN", "QUIZ", "REVISION", "FLASHCARDS", "AUDIO", "EXAM"].map(activity => <label key={activity} className="flex items-center gap-2"><input type="checkbox" checked={activities.includes(activity)} onChange={e => setActivities(v => e.target.checked ? [...v, activity] : v.filter(a => a !== activity))} />{activity}</label>)}</fieldset>
        {mode === "DOCUMENT" && <fieldset className="space-y-2 text-sm"><legend className="mb-2 font-semibold">Select up to five completed PDFs</legend>
          {docsQuery.isError && <p role="alert">Could not load documents.</p>}
          {docsQuery.data?.items.map(doc => <label key={doc.id} className="flex gap-2"><input type="checkbox" checked={documents.includes(doc.id)} disabled={!documents.includes(doc.id) && documents.length >= 5} onChange={e => setDocuments(v => e.target.checked ? [...v, doc.id] : v.filter(id => id !== doc.id))} />{doc.title}</label>)}
          <Link className="inline-block text-primary underline" href="/dashboard/library">Upload a new PDF</Link>
        </fieldset>}
        <p className="text-xs text-muted">Your selected level chooses initial materials, not mastery. You may skip the diagnostic and start learning. Existing progress is preserved when the same subject gains PDF sources. Generated lessons use your selected app language ({language}).</p>
        <Button type="submit" isLoading={onboard.isPending} disabled={busy || activities.length === 0 || (mode === "DOCUMENT" && !documents.length)}>{copy.create}</Button>
        {onboard.isError && <p role="alert" className="text-sm text-error-foreground">{onboard.error.message}</p>}
      </form>
    </section>}
    {data && data.concepts.length > 0 && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="text-sm">Learning subject<select className={inputStyle} value={effectiveSubjectId} onChange={e => { setSubjectId(e.target.value); setSelectedId(""); }}>{data.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <p className="text-sm text-muted">{data.profile?.dailyMinutes ?? 30} min/day · {data.profile?.mode === "DOCUMENT" ? "PDF learning" : "Subject learning"}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Model-estimated mastery", data.mastery.estimate === null ? copy.assessed : `${Math.round(data.mastery.estimate * 100)}%`],
          ["Knowledge coverage", `${data.mastery.assessed} / ${data.mastery.total} concepts assessed`],
          ["Weak concepts", weak.length ? String(weak.length) : data.mastery.assessed ? "None identified" : copy.weak],
          ["Evidence confidence", data.mastery.assessed ? `${strong.length} proficient · ${data.concepts.filter(c => c.attempts === 0).length} unassessed` : copy.confidence],
        ].map(([label, value]) => <div key={label} className={panel}><p className="text-xs text-muted">{label}</p><p className="text-lg font-semibold">{value}</p></div>)}
      </div>
      <p className="text-xs text-muted">{data.mastery.method} Values are model estimates, not guaranteed knowledge measurements.</p>
      {data.eventFailures > 0 && <p role="status" className="text-sm text-muted">Some learning events are awaiting a retry. Assessment results are saved.</p>}
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Target className="h-5 w-5 text-primary" />Adaptive Practice</h2>
          <label className="text-sm">Difficulty<select className={inputStyle} value={difficulty} onChange={e => setDifficulty(e.target.value)}><option value="">Automatic (evidence-based)</option>{["EASY", "MEDIUM", "HARD"].map(v => <option key={v}>{v}</option>)}</select></label></div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => practice.mutate({ diagnostic: true })}>{copy.diagnostic}</Button>
          <Button variant="soft" disabled={busy} onClick={() => practice.mutate({})}>{copy.practice}</Button>
          <Button variant="secondary" disabled={busy || !data.concepts.some(c => c.attempts > 0 && (c.estimate ?? 1) < 0.75)} onClick={() => practice.mutate({ weak: true })}>Practice Weak Topics</Button>
          <Link href="/dashboard/flashcards" className="rounded-xl border border-border px-4 py-2 text-sm">Review Due Flashcards ({data.revision.due})</Link>
        </div>
        <div className="flex flex-wrap items-center gap-3"><select aria-label="Mock exam mode" className={cn(inputStyle, "w-auto")} value={examMode} onChange={e => setExamMode(e.target.value)}><option value="WRITTEN">Written exam</option><option value="AUDIO_VIVA">Audio/Viva</option><option value="MIXED">Mixed exam</option></select><Button variant="secondary" isLoading={exam.isPending} disabled={busy} onClick={() => exam.mutate()}>Start Personalized Mock Exam</Button></div>
        <p className="text-xs text-muted">Difficulty is fixed before an exam starts; scored exams keep the existing marking policy. Diagnostic questions prioritize concepts with the least evidence. You can start studying before taking a diagnostic.</p>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={panel}><div className="flex items-center justify-between"><h2 className="font-semibold">{copy.plan}</h2><Button size="sm" variant="ghost" isLoading={plan.isPending} onClick={() => plan.mutate()}><RefreshCw className="h-4 w-4" />Update plan</Button></div>
          <p className="text-sm text-muted">{tasks.reduce((n, t) => n + t.minutes, 0)} minutes scheduled · {data.revision.overdue} overdue flashcards · {data.revision.upcoming} due this week</p>
          {!tasks.length && <p className="text-sm text-muted">Create today&apos;s plan to schedule your next learning activities.</p>}
          {tasks.map(task => <article key={task.id} className="space-y-2 rounded-2xl border border-border p-4"><div className="flex justify-between gap-2"><h3 className="text-sm font-semibold">{data.concepts.find(c => c.id === task.conceptId)?.name ?? "Study activity"}</h3><span className="text-xs text-muted">{task.minutes} min · {task.status}</span></div>
            <p className="text-xs text-primary">{task.activity}</p><p className="text-sm text-muted">{task.reason}</p>
            <div className="flex flex-wrap gap-2"><Button size="sm" variant="soft" onClick={() => {
              if (task.activity === "QUIZ") practice.mutate({ conceptId: task.conceptId ?? undefined });
              else if (task.activity === "FLASHCARDS") router.push("/dashboard/flashcards");
              else if (task.activity === "EXAM") exam.mutate(task.conceptId ?? undefined);
              else if (task.activity === "AUDIO") router.push(`/dashboard/audio?text=${encodeURIComponent(data.concepts.find(c => c.id === task.conceptId)?.description.slice(0, 1500) ?? "")}`);
              else { setSelectedId(task.conceptId ?? ""); document.getElementById("concept-detail")?.scrollIntoView({ behavior: "smooth" }); }
            }}>Start</Button><Button size="sm" variant="secondary" disabled={taskUpdate.isPending || task.status === "COMPLETED"} onClick={() => taskUpdate.mutate({ id: task.id, status: "COMPLETED" })}>Complete</Button><Button size="sm" variant="ghost" disabled={taskUpdate.isPending} onClick={() => taskUpdate.mutate({ id: task.id, status: "POSTPONED" })}>Tomorrow</Button>
              <Button size="sm" variant="ghost" disabled={!rescheduleDay || taskUpdate.isPending} onClick={() => taskUpdate.mutate({ id: task.id, day: rescheduleDay, status: "PENDING" })}>Reschedule</Button></div>
          </article>)}
          <label className="block text-sm">Reschedule selected tasks to<input type="date" min={today} value={rescheduleDay} onChange={e => setRescheduleDay(e.target.value)} className={inputStyle} /></label>
          {data.tasks.filter(t => t.day.slice(0, 10) > today).slice(0, 5).map(t => <p key={t.id} className="text-xs text-muted">{t.day.slice(0, 10)} · {data.concepts.find(c => c.id === t.conceptId)?.name} · {t.minutes} min</p>)}
        </section>
        <section className={panel}><h2 className="font-semibold">Learning Recommendations</h2>
          {data.recommendations.filter(r => !r.blocked).slice(0, 5).map((r, i) => <button key={r.conceptId} className="block w-full rounded-2xl border border-border p-4 text-left hover:border-primary" onClick={() => setSelectedId(r.conceptId)}><p className="text-sm font-semibold">{i + 1}. {r.name}</p><p className="mt-1 text-xs text-muted">{r.reason}</p><span className="mt-2 inline-block text-xs text-primary">{r.activity} · {r.minutes} min</span></button>)}
          <Button variant="soft" onClick={() => setSelectedId(data.recommendations.find(r => !r.blocked)?.conceptId ?? "")}>{copy.next}</Button>
        </section>
      </div>
      <section className={panel}><h2 className="flex items-center gap-2 font-semibold"><Network className="h-5 w-5 text-primary" />{copy.graph}</h2><p className="text-xs text-muted">Arrows point from prerequisites to dependent concepts. Gray: unassessed. Orange: needs practice. Teal: proficient. The list below provides keyboard access to every concept.</p>
        <KnowledgeGraph concepts={data.concepts} selectedId={selected?.id ?? ""} onSelect={setSelectedId} />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{data.concepts.map(c => <button key={c.id} onClick={() => setSelectedId(c.id)} aria-pressed={selected?.id === c.id} className={cn("rounded-xl border p-3 text-left text-sm", selected?.id === c.id ? "border-primary bg-primary-soft" : "border-border")}><span className="font-medium">{c.name}</span><span className="mt-1 block text-xs text-muted">{c.category}{c.attempts > 0 && c.estimate !== null ? ` · ${Math.round(c.estimate * 100)}% estimate · ${c.attempts} observations` : ""}</span></button>)}</div>
      </section>
      {selected && <section id="concept-detail" className={panel} aria-live="polite"><div><p className="text-xs text-primary">{selected.module}</p><h2 className="text-xl font-semibold">{selected.aliases[language === "bn-IN" ? "bn" : language === "hi-IN" ? "hi" : "en"]?.[0] ?? selected.name}</h2><p className="mt-1 text-xs text-muted">{selected.category} · {selected.correct}/{selected.attempts} correct assessed answers · Suggested difficulty: {selected.difficulty}</p></div>
        <p className="whitespace-pre-wrap text-sm leading-7">{selected.description}</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{selected.objectives.map(o => <li key={o}>{o}</li>)}</ul>
        <p className="text-sm">Prerequisites: {selected.prerequisites.filter(p => p.kind === "PREREQUISITE").map(p => data.concepts.find(c => c.id === p.prerequisiteId)?.name).join(", ") || "None"}</p>
        {evidenceQuery.data && <div className="space-y-3 rounded-2xl border border-border p-4"><h3 className="text-sm font-semibold">Assessment evidence and progress</h3>
          {!evidenceQuery.data.events.length && <p className="text-sm text-muted">No assessment evidence yet. Reading this lesson does not change mastery.</p>}
          {evidenceQuery.data.history.length > 1 && <svg role="img" aria-label="Model-estimated mastery over recent assessments" viewBox="0 0 600 100" className="max-h-28 w-full"><polyline fill="none" stroke="#4656c8" strokeWidth="3" points={[...evidenceQuery.data.history].reverse().map((h, i, rows) => `${10 + i / Math.max(1, rows.length - 1) * 580},${90 - h.updatedProbability * 80}`).join(" ")} /></svg>}
          <div className="max-h-52 space-y-2 overflow-y-auto">{evidenceQuery.data.events.map(event => <p key={event.id} className="text-xs text-muted">{new Date(event.createdAt).toLocaleDateString()} · {event.type.replaceAll("_", " ")} · {event.evidence.correct === true ? "Correct" : event.evidence.correct === false ? "Incorrect" : "Engagement or nonbinary evidence"} · {event.evidence.quality} · {event.status}</p>)}</div>
          {evidenceQuery.data.misconceptions.length > 0 && <p className="text-xs text-muted">Reported gaps in exam feedback: {evidenceQuery.data.misconceptions.join(", ")}</p>}
        </div>}
        {evidenceQuery.isError && <p role="alert" className="text-xs text-muted">Could not load recent assessment evidence.</p>}
        <div className="grid gap-3 sm:grid-cols-2">{selected.sources.map(source => <article key={source.id} className="space-y-2 rounded-2xl border border-border p-4"><p className="text-xs font-semibold text-primary">{source.type === "DOCUMENT" ? "PDF-grounded evidence" : source.type === "WEB" ? "Web-grounded evidence (retrieved excerpt)" : "AI-generated explanation"}</p><h3 className="text-sm font-medium">{source.title}</h3><p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-6 text-muted">{source.excerpt}</p>
          {source.visualElement && source.documentId && source.pageNumber && <VisualEvidencePreview citation={{ documentId: source.documentId, pageNumber: source.pageNumber, chunkId: source.chunkId ?? "", excerpt: source.excerpt, visualElementId: source.visualElementId ?? undefined, visualType: source.visualElement.type, boundingBox: source.visualElement.boundingBox }} />}
          {source.documentId && <Link href={`/dashboard/reader/${source.documentId}?page=${source.pageNumber}${source.visualElementId ? `&visual=${source.visualElementId}` : ""}`} className="text-sm text-primary underline">{source.visualElementId ? "View visual evidence" : "Read source"} · Page {source.pageNumber}</Link>}
          {source.url && <a href={source.url} target="_blank" rel="noopener noreferrer" className="break-all text-sm text-primary underline">Read educational source</a>}
        </article>)}</div>
        <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => practice.mutate({ conceptId: selected.id })}>Practice this concept</Button><Link className="rounded-xl border border-border px-4 py-2 text-sm" href={`/dashboard/audio?text=${encodeURIComponent(selected.description.slice(0, 1500))}`}>Listen to an explanation</Link></div>
      </section>}
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4"><label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={resetConfirm} onChange={e => setResetConfirm(e.target.checked)} />Delete my adaptive curricula, mastery history, and study plans. Saved quizzes, exams and flashcards remain.</label><Button variant="destructive" size="sm" disabled={!resetConfirm} isLoading={reset.isPending} onClick={() => reset.mutate()}>Reset learning profile</Button></div>
    </>}
  </div>;
}

function KnowledgeGraph({ concepts, selectedId, onSelect }: { concepts: Concept[]; selectedId: string; onSelect: (id: string) => void }) {
  const columns = 3, width = 960, rowHeight = 96;
  const positions = new Map(concepts.map((c, i) => [c.id, { x: (i % columns) * 310 + 10, y: Math.floor(i / columns) * rowHeight + 15 }]));
  return <div className="overflow-x-auto rounded-2xl bg-background"><svg role="img" aria-label="Interactive prerequisite graph; equivalent concept buttons follow below" viewBox={`0 0 ${width} ${Math.ceil(concepts.length / columns) * rowHeight + 15}`} className="min-w-[600px] w-full">
    <defs><marker id="adaptive-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8" fill="#94a3b8" /></marker></defs>
    {concepts.flatMap(c => c.prerequisites.filter(p => p.kind === "PREREQUISITE").map(p => {
      const from = positions.get(p.prerequisiteId), to = positions.get(c.id);
      if (!from || !to) return null;
      const dx = to.x - from.x, dy = to.y - from.y;
      const edge = 1 / Math.max(Math.abs(dx) / 142.5, Math.abs(dy) / 30);
      return <line key={`${p.prerequisiteId}:${c.id}`} x1={from.x + 142.5 + dx * edge} y1={from.y + 30 + dy * edge} x2={to.x + 142.5 - dx * edge} y2={to.y + 30 - dy * edge} stroke="#94a3b8" strokeWidth="1.5" markerEnd="url(#adaptive-arrow)" />;
    }))}
    {concepts.map(c => { const p = positions.get(c.id)!; return <g key={c.id} onClick={() => onSelect(c.id)} className="cursor-pointer"><rect x={p.x} y={p.y} width="285" height="60" rx="12" fill={c.attempts < 3 ? "#f1f5f9" : (c.estimate ?? 0) < 0.4 ? "#fff0dd" : (c.estimate ?? 0) >= 0.75 ? "#dff4ee" : "#eeebff"} stroke={c.id === selectedId ? "#4656c8" : "#cbd5e1"} strokeWidth={c.id === selectedId ? 2 : 1} /><text x={p.x + 12} y={p.y + 24} fill="#1e293b" fontSize="12">{c.name.length > 37 ? `${c.name.slice(0, 34)}…` : c.name}</text><text x={p.x + 12} y={p.y + 43} fill="#64748b" fontSize="10">{c.category}</text></g>; })}
  </svg></div>;
}
