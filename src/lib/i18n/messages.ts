import type { LanguageCode } from "@/types";

export interface UiMessages {
  nav: {
    dashboard: string;
    adaptiveLearning: string;
    library: string;
    reader: string;
    audio: string;
    quizFlashcards: string;
    mockExam: string;
    webResearch: string;
    voice: string;
    aiChat: string;
    bookmarks: string;
    analytics: string;
    settings: string;
    studentRole: string;
    signOut: string;
    searchPlaceholder: string;
    notifications: string;
    notificationsEmpty: string;
    languageMenuTitle: string;
  };
  overview: {
    welcomeBack: (name: string) => string;
    subtitle: string;
    heroTitle: string;
    heroTagline: string;
    uploadPdf: string;
    documents: string;
    questionsAsked: string;
    learningTime: string;
    accuracy: string;
    uploadFirstPdf: string;
    inYourLibrary: string;
    last30Days: string;
    pagesRead: (n: number) => string;
    takeQuizYet: string;
    quizzesTaken: (n: number) => string;
    yourProgress: string;
    viewDetails: string;
    learningProgress: string;
    cardsMastered: (known: number, total: number) => string;
    audioSaved: (n: number) => string;
    quickActions: string;
    summarize: string;
    generateQuiz: string;
    flashcards: string;
    listenAudio: string;
    recentActivity: string;
    viewAll: string;
    noActivity: string;
  };
  library: {
    title: string;
    subtitle: string;
    uploadPdf: string;
    all: string;
    ready: string;
    processing: string;
    failed: string;
    open: string;
    pages: (n: number) => string;
    emptyTitle: string;
    emptyDesc: string;
  };
  audio: {
    title: string;
    subtitle: string;
    generateAudio: string;
    chooseLanguage: string;
    learnByListening: string;
    emptyHeroTitle: string;
    emptyHeroDesc: string;
    features: string;
    pausePlay: string;
    changeSpeed: string;
    downloadAudio: string;
    createNew: string;
    relatedContent: string;
    chapterSummary: string;
    takeQuiz: string;
    savedLibrary: (n: number) => string;
  };
  quizzes: {
    title: string;
    subtitle: string;
    generateQuiz: string;
    generating: string;
    submitQuiz: string;
    emptyQuizHint: string;
    flashcardsTitle: string;
    flashcardsSubtitle: string;
    generate: string;
    fullDeck: string;
    clickToFlip: string;
    answer: string;
    previous: string;
    next: string;
    needsRevision: string;
    markKnown: string;
    noCardsTitle: string;
    noCardsDesc: string;
  };
  analytics: {
    title: string;
    subtitle: string;
    docsRead: string;
    questionsAsked: string;
    learningTime: string;
    accuracy: string;
    progressOverview: string;
    topSubjects: string;
    emptySubjects: string;
  };
  voice: {
    title: string;
    subtitle: string;
    spokenReply: string;
    tapToAsk: string;
    recording: string;
    processing: string;
    transcription: string;
    groundedAnswer: string;
  };
  chat: {
    title: string;
    askGrounded: string;
    groundedDesc: string;
    inputPlaceholder: string;
    thinking: string;
    suggestedPrompts: string[];
    history: string;
    noHistory: string;
    messageCount: (n: number) => string;
    unavailableTitle: string;
    unavailableDesc: string;
    docNotReadyPlaceholder: string;
    languageLabel: (code: string) => string;
    pageLabel: (n: number) => string;
    openReader: string;
    retrievedCitations: (n: number) => string;
    citationsHint: string;
    jumpToReader: string;
    emptyDocsTitle: string;
    emptyDocsDesc: string;
    uploadPdf: string;
  };
  reader: {
    pageOf: (cur: number, total: number, pages: number, chunks: number) => string;
    retryExtraction: string;
    pdfTab: string;
    chatTab: string;
    sourcesTab: (n: number) => string;
    summaryTab: string;
    pageTab: (n: number) => string;
    verifiedCitationsTitle: string;
    verifiedCitationsDesc: string;
    retrievalLabel: (mode: string) => string;
    jump: string;
    noTextDetected: string;
    noExtractedPage: string;
    waitingExtraction: string;
    bookmarks: string;
    summaryLocked: string;
    fromPage: string;
    toPage: string;
    generate: (lang: string) => string;
    mainConcepts: string;
    keyTakeaways: string;
    definitions: string;
    copy: string;
    listen: string;
    regenerate: string;
    noSummaryYet: string;
    savedSummaries: (n: number) => string;
    summaryModes: Record<
      "SHORT" | "DETAILED" | "BEGINNER" | "IMPORTANT_POINTS" | "EXAM_NOTES",
      string
    >;
    statusReady: string;
  };
  settings: {
    title: string;
    subtitle: string;
    langCardTitle: string;
    langCardDesc: string;
    statusCardTitle: string;
    statusCardDesc: string;
  };
}

export const MESSAGES: Record<LanguageCode, UiMessages> = {
  "en-IN": {
    nav: {
      dashboard: "Dashboard",
      adaptiveLearning: "Adaptive Learning",
      library: "My Library",
      reader: "Reader",
      audio: "Audio Learning",
      quizFlashcards: "Quiz & Flashcards",
      mockExam: "AI Mock Exam",
      webResearch: "Web Research",
      voice: "Voice Questions",
      aiChat: "AI Study Chat",
      bookmarks: "Bookmarks",
      analytics: "Analytics",
      settings: "Settings",
      studentRole: "Student",
      signOut: "Sign out",
      searchPlaceholder: "Search documents, topics...",
      notifications: "Notifications",
      notificationsEmpty: "Document extraction updates appear here automatically.",
      languageMenuTitle: "Language (UI & AI)",
    },
    overview: {
      welcomeBack: (name) => `Welcome back, ${name}!`,
      subtitle: "Your AI learning companion is here.",
      heroTitle: "Turn any book into an interactive learning experience.",
      heroTagline: "Read · Ask · Listen · Learn",
      uploadPdf: "Upload PDF",
      documents: "Documents",
      questionsAsked: "Questions Asked",
      learningTime: "Learning Time",
      accuracy: "Accuracy",
      uploadFirstPdf: "Upload first PDF",
      inYourLibrary: "In your library",
      last30Days: "Last 30 days",
      pagesRead: (n) => `${n} pages read`,
      takeQuizYet: "Take a quiz yet",
      quizzesTaken: (n) => `${n} quiz${n === 1 ? "" : "zes"} taken`,
      yourProgress: "Your Progress",
      viewDetails: "View Details →",
      learningProgress: "Learning Progress",
      cardsMastered: (k, t) => `${k}/${t} cards mastered`,
      audioSaved: (n) => `${n} audio clip${n === 1 ? "" : "s"} saved`,
      quickActions: "Quick Actions",
      summarize: "Summarize",
      generateQuiz: "Generate Quiz",
      flashcards: "Flashcards",
      listenAudio: "Listen Audio",
      recentActivity: "Recent Activity",
      viewAll: "View All →",
      noActivity: "Upload a PDF and ask a question to see live activity here.",
    },
    library: {
      title: "My Library",
      subtitle: "Manage your study materials",
      uploadPdf: "Upload PDF",
      all: "All",
      ready: "Ready",
      processing: "Processing",
      failed: "Failed",
      open: "Open",
      pages: (n) => `${n} pages`,
      emptyTitle: "No documents found",
      emptyDesc:
        "Upload a PDF textbook, notes, or research paper to store it securely in Cloudinary and extract searchable pages via Sarvam Document AI.",
    },
    audio: {
      title: "Audio Learning",
      subtitle: "Listen to your study material",
      generateAudio: "Generate Audio",
      chooseLanguage: "Choose Language:",
      learnByListening: "Learn by Listening",
      emptyHeroTitle: "Generate your first audio explanation",
      emptyHeroDesc:
        "Click Generate Audio or tap Listen on any chapter summary or AI answer.",
      features: "Audio Features",
      pausePlay: "Pause / Play",
      changeSpeed: "Change Speed",
      downloadAudio: "Download Audio",
      createNew: "Create New Explanation",
      relatedContent: "Related Content",
      chapterSummary: "Chapter Summary",
      takeQuiz: "Take Quiz",
      savedLibrary: (n) => `Saved Audio Library (${n})`,
    },
    quizzes: {
      title: "Quiz Generator",
      subtitle: "Test your knowledge with AI-generated questions",
      generateQuiz: "Generate Quiz",
      generating: "Generating validated quiz...",
      submitQuiz: "Submit Quiz",
      emptyQuizHint:
        "Select a ready PDF and click Generate Quiz to create Zod-validated MCQs, True/False, or conceptual checks.",
      flashcardsTitle: "Flashcards",
      flashcardsSubtitle: "Revise important concepts",
      generate: "Generate",
      fullDeck: "Full Deck →",
      clickToFlip: "Click card to reveal answer",
      answer: "Answer",
      previous: "Previous",
      next: "Next",
      needsRevision: "Needs Revision",
      markKnown: "Mark Known",
      noCardsTitle: "No flashcards generated yet",
      noCardsDesc:
        "Click Generate above to build an active-recall deck directly from your selected document.",
    },
    analytics: {
      title: "Learning Analytics",
      subtitle: "Track your progress and performance",
      docsRead: "Documents Read",
      questionsAsked: "Questions Asked",
      learningTime: "Learning Time",
      accuracy: "Accuracy",
      progressOverview: "Progress Overview",
      topSubjects: "Top Subjects",
      emptySubjects: "Upload PDFs to see document distribution.",
    },
    voice: {
      title: "Voice Questions",
      subtitle:
        "Speak your doubt (up to 30s) in English, বাংলা, or हिन्दी and get a cited document answer with optional spoken reply.",
      spokenReply: "Spoken reply",
      tapToAsk: "Tap the microphone to ask a question",
      recording: "Recording…",
      processing: "Transcribing & answering…",
      transcription: "Transcription (Saaras v4)",
      groundedAnswer: "Grounded AI Answer (Sarvam 105B)",
    },
    chat: {
      title: "AI Study Assistant",
      askGrounded: "Ask grounded questions",
      groundedDesc:
        "Answers are grounded strictly in retrieved document passages using Sarvam 105B with verified page citations.",
      inputPlaceholder: "Ask a question… (Enter to send, Shift+Enter for newline)",
      thinking: "Retrieving pages & thinking…",
      suggestedPrompts: [
        "Explain this chapter",
        "Summarize this page",
        "Explain with a simple example",
        "Give me important points",
        "Explain in Bengali",
      ],
      history: "History",
      noHistory: "No past conversations yet.",
      messageCount: (n) => `${n} message${n === 1 ? "" : "s"}`,
      unavailableTitle: "Chat unavailable yet",
      unavailableDesc:
        "Wait until document text extraction finishes before asking questions.",
      docNotReadyPlaceholder: "Document must finish processing first…",
      languageLabel: (code) => `Language: ${code}`,
      pageLabel: (n) => `Page ${n}`,
      openReader: "Open Reader",
      retrievedCitations: (n) => `Retrieved Citations (${n})`,
      citationsHint:
        "Ask a question about the selected document. Every cited chunk and page number appears here.",
      jumpToReader: "Open in Reader →",
      emptyDocsTitle: "No indexed documents ready for chat",
      emptyDocsDesc:
        "Upload and process a PDF first so SunoDocs can retrieve grounded passages and cite exact page numbers.",
      uploadPdf: "Upload PDF",
    },
    reader: {
      pageOf: (cur, total, pages, chunks) =>
        `Page ${cur} of ${total} · ${pages} pages · ${chunks} indexed chunks`,
      retryExtraction: "Retry Extraction",
      pdfTab: "PDF",
      chatTab: "AI Chat",
      sourcesTab: (n) => `Sources (${n})`,
      summaryTab: "Summary",
      pageTab: (n) => `Page ${n}`,
      verifiedCitationsTitle: "Verified citations appear here",
      verifiedCitationsDesc:
        "Ask a question in AI Chat. Click any source card to jump the PDF viewer directly to that page.",
      retrievalLabel: (mode) => `Retrieval: ${mode}`,
      jump: "Jump →",
      noTextDetected: "(No text detected on this page.)",
      noExtractedPage: "No extracted text recorded for this page.",
      waitingExtraction: "Extracted text appears once Sarvam Document AI finishes.",
      bookmarks: "Bookmarks",
      summaryLocked:
        "Summaries unlock once Sarvam Document AI finishes extracting pages.",
      fromPage: "From page",
      toPage: "To page",
      generate: (lang) => `Generate (${lang})`,
      mainConcepts: "Main Concepts",
      keyTakeaways: "Key Takeaways",
      definitions: "Definitions",
      copy: "Copy",
      listen: "Listen",
      regenerate: "Regenerate",
      noSummaryYet: "No summary yet. Choose a mode above and click Generate.",
      savedSummaries: (n) => `Saved Summaries (${n})`,
      summaryModes: {
        SHORT: "Short Summary",
        DETAILED: "Detailed Summary",
        BEGINNER: "Beginner Friendly",
        IMPORTANT_POINTS: "Important Points",
        EXAM_NOTES: "Exam Prep Notes",
      },
      statusReady: "Ready",
    },
    settings: {
      title: "Settings",
      subtitle:
        "Configure your learning language (updates both UI and AI responses) and review platform status.",
      langCardTitle: "Default Learning Language",
      langCardDesc:
        "Saved to your Neon PostgreSQL profile. Updates dashboard text, AI answers, summaries, quizzes, flashcards, and spoken audio.",
      statusCardTitle: "Platform Integration Status",
      statusCardDesc:
        "Core infrastructure verified live in Neon PostgreSQL, Cloudinary, and Sarvam AI.",
    },
  },

  "bn-IN": {
    nav: {
      dashboard: "ড্যাশবোর্ড",
      adaptiveLearning: "অভিযোজিত শিক্ষা",
      library: "আমার লাইব্রেরি",
      reader: "রিডার",
      audio: "অডিও লার্নিং",
      quizFlashcards: "কুইজ ও ফ্ল্যাশকার্ড",
      mockExam: "AI মক পরীক্ষা",
      webResearch: "ওয়েব রিসার্চ",
      voice: "ভয়েস প্রশ্ন",
      aiChat: "AI স্টাডি চ্যাট",
      bookmarks: "বুকমার্ক",
      analytics: "অ্যানালিটিক্স",
      settings: "সেটিংস",
      studentRole: "শিক্ষার্থী",
      signOut: "সাইন আউট",
      searchPlaceholder: "ডকুমেন্ট বা টপিক খুঁজুন...",
      notifications: "নোটিফিকেশন",
      notificationsEmpty: "ডকুমেন্ট প্রসেসিং আপডেট এখানে স্বয়ংক্রিয়ভাবে দেখা যাবে।",
      languageMenuTitle: "ভাষা (UI এবং AI)",
    },
    overview: {
      welcomeBack: (name) => `স্বাগতম, ${name}!`,
      subtitle: "আপনার AI পড়াশোনার সঙ্গী এখানে প্রস্তুত।",
      heroTitle: "যেকোনো বইকে রূপান্তর করুন একটি ইন্টারঅ্যাক্টিভ শেখার অভিজ্ঞতায়।",
      heroTagline: "পড়ুন · জিজ্ঞাসা করুন · শুনুন · শিখুন",
      uploadPdf: "PDF আপলোড",
      documents: "ডকুমেন্ট",
      questionsAsked: "জিজ্ঞাসিত প্রশ্ন",
      learningTime: "পড়ার সময়",
      accuracy: "সঠিকতা",
      uploadFirstPdf: "প্রথম PDF আপলোড করুন",
      inYourLibrary: "আপনার লাইব্রেরিতে",
      last30Days: "গত ৩০ দিন",
      pagesRead: (n) => `${n} পৃষ্ঠা পড়া হয়েছে`,
      takeQuizYet: "এখনও কুইজ দেওয়া হয়নি",
      quizzesTaken: (n) => `${n}টি কুইজ দেওয়া হয়েছে`,
      yourProgress: "আপনার অগ্রগতি",
      viewDetails: "বিস্তারিত দেখুন →",
      learningProgress: "শেখার অগ্রগতি",
      cardsMastered: (k, t) => `${k}/${t}টি কার্ড আয়ত্ত হয়েছে`,
      audioSaved: (n) => `${n}টি অডিও ক্লিপ সংরক্ষিত`,
      quickActions: "দ্রুত কাজ",
      summarize: "সারাংশ",
      generateQuiz: "কুইজ তৈরি",
      flashcards: "ফ্ল্যাশকার্ড",
      listenAudio: "অডিও শুনুন",
      recentActivity: "সাম্প্রতিক কার্যকলাপ",
      viewAll: "সব দেখুন →",
      noActivity: "একটি PDF আপলোড করে প্রশ্ন করুন, লাইভ কার্যকলাপ এখানে দেখা যাবে।",
    },
    library: {
      title: "আমার লাইব্রেরি",
      subtitle: "আপনার পড়াশোনার সব PDF পরিচালনা করুন",
      uploadPdf: "PDF আপলোড",
      all: "সব",
      ready: "প্রস্তুত",
      processing: "প্রসেসিং",
      failed: "ব্যর্থ",
      open: "খুলুন",
      pages: (n) => `${n} পৃষ্ঠা`,
      emptyTitle: "কোনো ডকুমেন্ট পাওয়া যায়নি",
      emptyDesc:
        "একটি PDF বই, নোট বা রিসার্চ পেপার আপলোড করুন — Cloudinary-তে নিরাপদে সংরক্ষিত হবে এবং Sarvam Document AI দিয়ে পৃষ্ঠাগুলো বের করা হবে।",
    },
    audio: {
      title: "অডিও লার্নিং",
      subtitle: "শুনে শুনে পড়াশোনা করুন",
      generateAudio: "অডিও তৈরি করুন",
      chooseLanguage: "ভাষা নির্বাচন করুন:",
      learnByListening: "শুনে শিখুন",
      emptyHeroTitle: "আপনার প্রথম অডিও ব্যাখ্যা তৈরি করুন",
      emptyHeroDesc:
        "অডিও তৈরি করুন বাটনে ক্লিক করুন অথবা যেকোনো সারাংশ বা AI উত্তরে Listen চাপুন।",
      features: "অডিও ফিচার",
      pausePlay: "পজ / প্লে",
      changeSpeed: "গতি পরিবর্তন",
      downloadAudio: "অডিও ডাউনলোড",
      createNew: "নতুন ব্যাখ্যা তৈরি করুন",
      relatedContent: "সম্পর্কিত বিষয়",
      chapterSummary: "অধ্যায় সারাংশ",
      takeQuiz: "কুইজ দিন",
      savedLibrary: (n) => `সংরক্ষিত অডিও লাইব্রেরি (${n})`,
    },
    quizzes: {
      title: "কুইজ জেনারেটর",
      subtitle: "AI-তৈরি প্রশ্নের মাধ্যমে আপনার জ্ঞান যাচাই করুন",
      generateQuiz: "কুইজ তৈরি করুন",
      generating: "কুইজ তৈরি হচ্ছে...",
      submitQuiz: "কুইজ জমা দিন",
      emptyQuizHint:
        "একটি প্রস্তুত PDF নির্বাচন করে কুইজ তৈরি করুন বাটনে ক্লিক করুন।",
      flashcardsTitle: "ফ্ল্যাশকার্ড",
      flashcardsSubtitle: "গুরুত্বপূর্ণ ধারণা পুনরাবৃত্তি করুন",
      generate: "তৈরি করুন",
      fullDeck: "সম্পূর্ণ ডেক →",
      clickToFlip: "উত্তর দেখতে কার্ডে ক্লিক করুন",
      answer: "উত্তর",
      previous: "পূর্ববর্তী",
      next: "পরবর্তী",
      needsRevision: "পুনরায় পড়ুন",
      markKnown: "জানা আছে",
      noCardsTitle: "এখনও কোনো ফ্ল্যাশকার্ড তৈরি হয়নি",
      noCardsDesc:
        "উপরের তৈরি করুন বাটনে ক্লিক করে আপনার ডকুমেন্ট থেকে ফ্ল্যাশকার্ড বানান।",
    },
    analytics: {
      title: "লার্নিং অ্যানালিটিক্স",
      subtitle: "আপনার অগ্রগতি ও পারফরম্যান্স দেখুন",
      docsRead: "পঠিত ডকুমেন্ট",
      questionsAsked: "জিজ্ঞাসিত প্রশ্ন",
      learningTime: "পড়ার সময়",
      accuracy: "সঠিকতা",
      progressOverview: "অগ্রগতির চিত্র",
      topSubjects: "প্রধান বিষয়সমূহ",
      emptySubjects: "বিতরণ দেখতে PDF আপলোড করুন।",
    },
    voice: {
      title: "ভয়েস প্রশ্ন",
      subtitle:
        "আপনার প্রশ্ন (সর্বোচ্চ ৩০ সেকেন্ড) বাংলা, ইংরেজি বা হিন্দিতে বলুন এবং পৃষ্ঠা-উদ্ধৃতি সহ উত্তর পান।",
      spokenReply: "উত্তর শুনুন",
      tapToAsk: "প্রশ্ন করতে মাইক্রোফোনে ট্যাপ করুন",
      recording: "রেকর্ড হচ্ছে…",
      processing: "ট্রান্সক্রাইব ও উত্তর তৈরি হচ্ছে…",
      transcription: "ট্রান্সক্রিপশন (Saaras v4)",
      groundedAnswer: "AI উত্তর (Sarvam 105B)",
    },
    chat: {
      title: "AI স্টাডি অ্যাসিস্ট্যান্ট",
      askGrounded: "ডকুমেন্ট ভিত্তিক প্রশ্ন করুন",
      groundedDesc:
        "Sarvam 105B আপনার আপলোড করা PDF-এর সঠিক পৃষ্ঠা থেকে যাচাইকৃত উত্তর দেয়।",
      inputPlaceholder: "প্রশ্ন লিখুন… (পাঠাতে Enter, নতুন লাইনে Shift+Enter)",
      thinking: "পৃষ্ঠা খুঁজছে ও উত্তর তৈরি করছে…",
      suggestedPrompts: [
        "এই অধ্যায়টি ব্যাখ্যা করো",
        "এই পৃষ্ঠার সারসংক্ষেপ দাও",
        "সহজ উদাহরণ দিয়ে বোঝাও",
        "গুরুত্বপূর্ণ পয়েন্টগুলো দাও",
        "পরীক্ষার জন্য প্রশ্ন দাও",
      ],
      history: "চ্যাট ইতিহাস",
      noHistory: "এখনও কোনো পুরানো কথোপকথন নেই।",
      messageCount: (n) => `${n}টি বার্তা`,
      unavailableTitle: "চ্যাট এখনই উপলব্ধ নয়",
      unavailableDesc:
        "প্রশ্ন করার আগে ডকুমেন্ট প্রসেসিং শেষ হওয়া পর্যন্ত অপেক্ষা করুন।",
      docNotReadyPlaceholder: "প্রথমে ডকুমেন্ট প্রসেসিং শেষ হতে দিন…",
      languageLabel: (code) => `ভাষা: ${code}`,
      pageLabel: (n) => `পৃষ্ঠা ${n}`,
      openReader: "রিডার খুলুন",
      retrievedCitations: (n) => `উদ্ধৃত সূত্র (${n})`,
      citationsHint:
        "নির্বাচিত ডকুমেন্ট সম্পর্কে প্রশ্ন করুন। উদ্ধৃত প্রতিটি অংশ ও পৃষ্ঠা নম্বর এখানে দেখাবে।",
      jumpToReader: "রিডারে খুলুন →",
      emptyDocsTitle: "চ্যাটের জন্য কোনো প্রস্তুত ডকুমেন্ট নেই",
      emptyDocsDesc:
        "প্রথমে একটি PDF আপলোড ও প্রসেস করুন যাতে সঠিক পৃষ্ঠা উদ্ধৃতিসহ উত্তর পাওয়া যায়।",
      uploadPdf: "PDF আপলোড করুন",
    },
    reader: {
      pageOf: (cur, total, pages, chunks) =>
        `পৃষ্ঠা ${cur} / ${total} · ${pages} পৃষ্ঠা · ${chunks}টি ইনডেক্সড অংশ`,
      retryExtraction: "আবার চেষ্টা করুন",
      pdfTab: "PDF",
      chatTab: "AI চ্যাট",
      sourcesTab: (n) => `সূত্র (${n})`,
      summaryTab: "সারাংশ",
      pageTab: (n) => `পৃষ্ঠা ${n}`,
      verifiedCitationsTitle: "যাচাইকৃত সূত্র এখানে দেখা যাবে",
      verifiedCitationsDesc:
        "AI চ্যাটে প্রশ্ন করুন। যেকোনো সোর্স কার্ডে ক্লিক করলে PDF সরাসরি সেই পৃষ্ঠায় চলে যাবে।",
      retrievalLabel: (mode) => `অনুসন্ধান: ${mode}`,
      jump: "যান →",
      noTextDetected: "(এই পৃষ্ঠায় কোনো লেখা পাওয়া যায়নি।)",
      noExtractedPage: "এই পৃষ্ঠার জন্য কোনো লেখা সংরক্ষিত নেই।",
      waitingExtraction: "Sarvam Document AI শেষ হলে লেখা এখানে দেখা যাবে।",
      bookmarks: "বুকমার্ক",
      summaryLocked:
        "Sarvam Document AI পৃষ্ঠা বের করা শেষ করলে সারাংশ তৈরি করা যাবে।",
      fromPage: "শুরুর পৃষ্ঠা",
      toPage: "শেষ পৃষ্ঠা",
      generate: (lang) => `তৈরি করুন (${lang})`,
      mainConcepts: "মূল ধারণা",
      keyTakeaways: "প্রধান শিক্ষা",
      definitions: "সংজ্ঞা",
      copy: "কপি",
      listen: "শুনুন",
      regenerate: "আবার তৈরি করুন",
      noSummaryYet: "এখনও কোনো সারাংশ নেই। ধরন বেছে তৈরি করুন বাটনে ক্লিক করুন।",
      savedSummaries: (n) => `সংরক্ষিত সারাংশ (${n})`,
      summaryModes: {
        SHORT: "সংক্ষিপ্ত সারাংশ",
        DETAILED: "বিস্তারিত সারাংশ",
        BEGINNER: "সহজ ব্যাখ্যা",
        IMPORTANT_POINTS: "গুরুত্বপূর্ণ পয়েন্ট",
        EXAM_NOTES: "পরীক্ষার নোট",
      },
      statusReady: "প্রস্তুত",
    },
    settings: {
      title: "সেটিংস",
      subtitle:
        "আপনার শেখার ভাষা পরিবর্তন করুন (UI এবং AI উভয়ই পরিবর্তন হবে)।",
      langCardTitle: "ডিফল্ট শেখার ভাষা",
      langCardDesc:
        "আপনার প্রোফাইলে সংরক্ষিত হবে। ড্যাশবোর্ডের লেখা, AI উত্তর, সারাংশ, কুইজ, ফ্ল্যাশকার্ড এবং অডিও সবই এই ভাষায় হবে।",
      statusCardTitle: "প্ল্যাটফর্ম ইন্টিগ্রেশন স্ট্যাটাস",
      statusCardDesc:
        "Neon PostgreSQL, Cloudinary এবং Sarvam AI লাইভ যাচাইকৃত।",
    },
  },

  "hi-IN": {
    nav: {
      dashboard: "डैशबोर्ड",
      adaptiveLearning: "अनुकूली शिक्षा",
      library: "मेरी लाइब्रेरी",
      reader: "रीडर",
      audio: "ऑडियो लर्निंग",
      quizFlashcards: "क्विज़ और फ्लैशकार्ड",
      mockExam: "AI मॉक परीक्षा",
      webResearch: "वेब रिसर्च",
      voice: "वॉइस प्रश्न",
      aiChat: "AI स्टडी चैट",
      bookmarks: "बुकमार्क",
      analytics: "एनालिटिक्स",
      settings: "सेटिंग्स",
      studentRole: "छात्र",
      signOut: "साइन आउट",
      searchPlaceholder: "दस्तावेज़ या विषय खोजें...",
      notifications: "सूचनाएँ",
      notificationsEmpty: "दस्तावेज़ प्रोसेसिंग अपडेट यहाँ अपने-आप दिखेंगे।",
      languageMenuTitle: "भाषा (UI और AI)",
    },
    overview: {
      welcomeBack: (name) => `वापसी पर स्वागत है, ${name}!`,
      subtitle: "आपका AI अध्ययन साथी तैयार है।",
      heroTitle: "किसी भी किताब को एक इंटरैक्टिव सीखने के अनुभव में बदलें।",
      heroTagline: "पढ़ें · पूछें · सुनें · सीखें",
      uploadPdf: "PDF अपलोड",
      documents: "दस्तावेज़",
      questionsAsked: "पूछे गए प्रश्न",
      learningTime: "पढ़ने का समय",
      accuracy: "सटीकता",
      uploadFirstPdf: "पहली PDF अपलोड करें",
      inYourLibrary: "आपकी लाइब्रेरी में",
      last30Days: "पिछले 30 दिन",
      pagesRead: (n) => `${n} पृष्ठ पढ़े गए`,
      takeQuizYet: "अभी क्विज़ नहीं दिया",
      quizzesTaken: (n) => `${n} क्विज़ पूरे हुए`,
      yourProgress: "आपकी प्रगति",
      viewDetails: "विवरण देखें →",
      learningProgress: "सीखने की प्रगति",
      cardsMastered: (k, t) => `${k}/${t} कार्ड तैयार`,
      audioSaved: (n) => `${n} ऑडियो क्लिप सेव हैं`,
      quickActions: "त्वरित कार्य",
      summarize: "सारांश",
      generateQuiz: "क्विज़ बनाएं",
      flashcards: "फ्लैशकार्ड",
      listenAudio: "ऑडियो सुनें",
      recentActivity: "हाल की गतिविधि",
      viewAll: "सभी देखें →",
      noActivity: "एक PDF अपलोड करें और प्रश्न पूछें — लाइव गतिविधि यहाँ दिखेगी।",
    },
    library: {
      title: "मेरी लाइब्रेरी",
      subtitle: "अपनी अध्ययन सामग्री प्रबंधित करें",
      uploadPdf: "PDF अपलोड",
      all: "सभी",
      ready: "तैयार",
      processing: "प्रोसेसिंग",
      failed: "असफल",
      open: "खोलें",
      pages: (n) => `${n} पृष्ठ`,
      emptyTitle: "कोई दस्तावेज़ नहीं मिला",
      emptyDesc:
        "एक PDF किताब, नोट्स या रिसर्च पेपर अपलोड करें — यह Cloudinary में सुरक्षित रहेगा और Sarvam Document AI से पढ़ा जाएगा।",
    },
    audio: {
      title: "ऑडियो लर्निंग",
      subtitle: "अपनी अध्ययन सामग्री सुनकर सीखें",
      generateAudio: "ऑडियो बनाएं",
      chooseLanguage: "भाषा चुनें:",
      learnByListening: "सुनकर सीखें",
      emptyHeroTitle: "अपना पहला ऑडियो स्पष्टीकरण बनाएं",
      emptyHeroDesc:
        "ऑडियो बनाएं पर क्लिक करें या किसी भी सारांश या AI उत्तर पर Listen दबाएँ।",
      features: "ऑडियो फ़ीचर",
      pausePlay: "पॉज़ / प्ले",
      changeSpeed: "गति बदलें",
      downloadAudio: "ऑडियो डाउनलोड",
      createNew: "नया स्पष्टीकरण बनाएं",
      relatedContent: "संबंधित सामग्री",
      chapterSummary: "अध्याय सारांश",
      takeQuiz: "क्विज़ दें",
      savedLibrary: (n) => `सेव की गई ऑडियो लाइब्रेरी (${n})`,
    },
    quizzes: {
      title: "क्विज़ जनरेटर",
      subtitle: "AI प्रश्नों से अपना ज्ञान परखें",
      generateQuiz: "क्विज़ बनाएं",
      generating: "क्विज़ बन रहा है...",
      submitQuiz: "क्विज़ सबमिट करें",
      emptyQuizHint:
        "एक तैयार PDF चुनें और क्विज़ बनाने के लिए ऊपर बटन पर क्लिक करें।",
      flashcardsTitle: "फ्लैशकार्ड",
      flashcardsSubtitle: "महत्वपूर्ण अवधारणाएँ दोहराएँ",
      generate: "बनाएँ",
      fullDeck: "पूरा डेक →",
      clickToFlip: "उत्तर देखने के लिए कार्ड पर क्लिक करें",
      answer: "उत्तर",
      previous: "पिछला",
      next: "अगला",
      needsRevision: "दोहराना है",
      markKnown: "याद है",
      noCardsTitle: "अभी कोई फ्लैशकार्ड नहीं बना",
      noCardsDesc:
        "ऊपर बनाएँ बटन पर क्लिक करके अपने दस्तावेज़ से कार्ड बनाएँ।",
    },
    analytics: {
      title: "लर्निंग एनालिटिक्स",
      subtitle: "अपनी प्रगति और प्रदर्शन ट्रैक करें",
      docsRead: "पढ़े गए दस्तावेज़",
      questionsAsked: "पूछे गए प्रश्न",
      learningTime: "पढ़ने का समय",
      accuracy: "सटीकता",
      progressOverview: "प्रगति का विवरण",
      topSubjects: "प्रमुख विषय",
      emptySubjects: "वितरण देखने के लिए PDF अपलोड करें।",
    },
    voice: {
      title: "वॉइस प्रश्न",
      subtitle:
        "अपना प्रश्न (30 सेकंड तक) हिंदी, अंग्रेजी या बांग्ला में बोलें और पृष्ठ-संदर्भ सहित उत्तर पाएँ।",
      spokenReply: "उत्तर सुनें",
      tapToAsk: "प्रश्न पूछने के लिए माइक दबाएँ",
      recording: "रिकॉर्डिंग हो रही है…",
      processing: "ट्रांसक्राइब व उत्तर तैयार हो रहा है…",
      transcription: "ट्रांसक्रिप्शन (Saaras v4)",
      groundedAnswer: "AI उत्तर (Sarvam 105B)",
    },
    chat: {
      title: "AI स्टडी असिस्टेंट",
      askGrounded: "दस्तावेज़ आधारित प्रश्न पूछें",
      groundedDesc:
        "Sarvam 105B आपकी PDF के सटीक पृष्ठों से सत्यापित उत्तर देता है।",
      inputPlaceholder: "प्रश्न लिखें… (भेजने के लिए Enter, नई लाइन के लिए Shift+Enter)",
      thinking: "पृष्ठ खोजे जा रहे हैं…",
      suggestedPrompts: [
        "इस अध्याय को समझाएँ",
        "इस पृष्ठ का सारांश दें",
        "आसान उदाहरण से समझाएँ",
        "महत्वपूर्ण बिंदु बताएँ",
        "परीक्षा के प्रश्न दें",
      ],
      history: "इतिहास",
      noHistory: "अभी कोई पुरानी बातचीत नहीं है।",
      messageCount: (n) => `${n} संदेश`,
      unavailableTitle: "चैट अभी उपलब्ध नहीं है",
      unavailableDesc:
        "प्रश्न पूछने से पहले दस्तावेज़ प्रोसेसिंग पूरा होने दें।",
      docNotReadyPlaceholder: "पहले दस्तावेज़ प्रोसेस होने दें…",
      languageLabel: (code) => `भाषा: ${code}`,
      pageLabel: (n) => `पृष्ठ ${n}`,
      openReader: "रीडर खोलें",
      retrievedCitations: (n) => `स्रोत संदर्भ (${n})`,
      citationsHint:
        "चुने गए दस्तावेज़ के बारे में प्रश्न पूछें। हर उद्धृत अंश और पृष्ठ संख्या यहाँ दिखेगी।",
      jumpToReader: "रीडर में खोलें →",
      emptyDocsTitle: "चैट के लिए कोई तैयार दस्तावेज़ नहीं है",
      emptyDocsDesc:
        "पहले एक PDF अपलोड और प्रोसेस करें ताकि सटीक पृष्ठ संदर्भ सहित उत्तर मिल सके।",
      uploadPdf: "PDF अपलोड करें",
    },
    reader: {
      pageOf: (cur, total, pages, chunks) =>
        `पृष्ठ ${cur} / ${total} · ${pages} पृष्ठ · ${chunks} इंडेक्स्ड खंड`,
      retryExtraction: "फिर से कोशिश करें",
      pdfTab: "PDF",
      chatTab: "AI चैट",
      sourcesTab: (n) => `स्रोत (${n})`,
      summaryTab: "सारांश",
      pageTab: (n) => `पृष्ठ ${n}`,
      verifiedCitationsTitle: "सत्यापित संदर्भ यहाँ दिखेंगे",
      verifiedCitationsDesc:
        "AI चैट में प्रश्न पूछें। किसी भी स्रोत कार्ड पर क्लिक करने से PDF सीधे उस पृष्ठ पर खुल जाएगा।",
      retrievalLabel: (mode) => `खोज: ${mode}`,
      jump: "जाएँ →",
      noTextDetected: "(इस पृष्ठ पर कोई टेक्स्ट नहीं मिला।)",
      noExtractedPage: "इस पृष्ठ का कोई टेक्स्ट उपलब्ध नहीं है।",
      waitingExtraction: "Sarvam Document AI पूरा होने पर टेक्स्ट यहाँ दिखेगा।",
      bookmarks: "बुकमार्क",
      summaryLocked:
        "Sarvam Document AI पृष्ठ निकालने के बाद सारांश उपलब्ध होगा।",
      fromPage: "पृष्ठ से",
      toPage: "पृष्ठ तक",
      generate: (lang) => `बनाएँ (${lang})`,
      mainConcepts: "मुख्य अवधारणाएँ",
      keyTakeaways: "मुख्य बातें",
      definitions: "परिभाषाएँ",
      copy: "कॉपी",
      listen: "सुनें",
      regenerate: "दोबारा बनाएँ",
      noSummaryYet: "अभी कोई सारांश नहीं है। ऊपर मोड चुनकर बनाएँ पर क्लिक करें।",
      savedSummaries: (n) => `सेव सारांश (${n})`,
      summaryModes: {
        SHORT: "संक्षिप्त सारांश",
        DETAILED: "विस्तृत सारांश",
        BEGINNER: "आसान व्याख्या",
        IMPORTANT_POINTS: "महत्वपूर्ण बिंदु",
        EXAM_NOTES: "परीक्षा नोट्स",
      },
      statusReady: "तैयार",
    },
    settings: {
      title: "सेटिंग्स",
      subtitle:
        "अपनी भाषा चुनें (डैशबोर्ड टेक्स्ट और AI उत्तर दोनों बदलेंगे)।",
      langCardTitle: "डिफ़ॉल्ट सीखने की भाषा",
      langCardDesc:
        "यह आपकी प्रोफ़ाइल में सेव होगी। डैशबोर्ड का टेक्स्ट, AI उत्तर, सारांश, क्विज़, फ्लैशकार्ड और ऑडियो इसी भाषा में होंगे।",
      statusCardTitle: "प्लेटफ़ॉर्म इंटीग्रेशन स्थिति",
      statusCardDesc:
        "Neon PostgreSQL, Cloudinary और Sarvam AI लाइव सत्यापित हैं।",
    },
  },
};
