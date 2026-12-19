import { create } from "zustand";
import { persist, StorageValue } from "zustand/middleware";
import { pick } from "radash";
import { nanoid } from "nanoid";
import { markLastOpenedSession } from "@/store/setting";

let _isStreaming = false;
export function setStreamingFlag(value: boolean) {
  _isStreaming = value;
}
export function isStreamingActive() {
  return _isStreaming;
}

let _restoreComplete = false;
export function setRestoreComplete(value: boolean) {
  _restoreComplete = value;
}
export function isRestoreComplete() {
  return _restoreComplete;
}

let _welcomeDialogChecked = false;
export function setWelcomeDialogChecked(value: boolean) {
  _welcomeDialogChecked = value;
}
export function isWelcomeDialogChecked() {
  return _welcomeDialogChecked;
}

let currentUserId: string | null = null;
export function setUserId(id: string | null) {
  currentUserId = id;
}

const sessionCreatedInApi: Set<string> = new Set();
export function markSessionCreated(sessionId: string) {
  sessionCreatedInApi.add(sessionId);
}
export function isSessionCreatedInApi(sessionId: string) {
  return sessionCreatedInApi.has(sessionId);
}

// ── AbortController registry for AI generations ──────────────────────────
// When a session is switched (restore/reset/loadFromRepository), all in-flight
// generations are aborted so their results don't clobber the new session.
const activeAbortControllers = new Map<string, AbortController>();

/** Gets (or creates) the AbortController for a generation type. */
export function getAbortController(type: string): AbortController {
  let controller = activeAbortControllers.get(type);
  if (!controller || controller.signal.aborted) {
    controller = new AbortController();
    activeAbortControllers.set(type, controller);
  }
  return controller;
}

/** Removes a completed generation's controller from the registry. */
export function removeAbortController(type: string): void {
  activeAbortControllers.delete(type);
}

/** Aborts ALL active generations. Called when switching sessions. */
export function abortAllGenerations(): void {
  for (const controller of activeAbortControllers.values()) {
    if (!controller.signal.aborted) {
      controller.abort();
    }
  }
  activeAbortControllers.clear();
}

let syncToHistoryFn: ((store: ReadingStore) => void) | null = null;

export function setHistorySyncFn(fn: (store: ReadingStore) => void) {
  syncToHistoryFn = fn;
}

// Set while a lightweight-restored session is waiting for its full server
// data (heavy JSONB fields + media stripped from the list response). While
// set, history writes are suppressed: a backup() taken in this window would
// persist gutted quiz/test arrays AND mark the history entry "hydrated",
// permanently breaking the loadFull fast path if the background fetch fails.
let _pendingFullHydration: string | null = null;

export function setPendingFullHydration(sessionId: string | null) {
  _pendingFullHydration = sessionId;
}

/** Clears the gate only if it still points at the given session — never
 * stomps a gate armed for a different (newer) restore. */
export function clearPendingFullHydration(sessionId: string) {
  if (_pendingFullHydration === sessionId) {
    _pendingFullHydration = null;
  }
}

export function isPendingFullHydration(): boolean {
  return _pendingFullHydration !== null;
}

function syncToHistoryIfNeeded(state: ReadingStore) {
  if (isPendingFullHydration()) return;
  if (syncToHistoryFn && state.id && state.extractedText) {
    const dataKeys = Object.keys(defaultValues) as (keyof ReadingStore)[];
    const dataOnly = pick(state, dataKeys);
    syncToHistoryFn(dataOnly);
  }
}

async function syncToAPI(sessionId: string, data: Partial<ReadingStore>) {
  if (!currentUserId || !sessionId) return;
  if (!isSessionCreatedInApi(sessionId)) return;
  
  try {
    const response = await fetch(`/api/sessions/${sessionId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    
    if (!response.ok) {
      console.error("Failed to sync to API:", await response.text());
    }
  } catch (error) {
    console.error("Failed to sync to API:", error);
  }
}

async function createSessionInAPI(sessionData: ReadingStore) {
  if (!currentUserId) return;
  
  try {
    const response = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sessionData),
    });
    
    if (!response.ok) {
      console.error("Failed to create session in API:", await response.text());
    } else {
      markSessionCreated(sessionData.id);
    }
  } catch (error) {
    console.error("Failed to create session in API:", error);
  }
}

export type ReadingStatus =
  | "idle"
  | "extracting"
  | "summarizing"
  | "adapting"
  | "simplifying"
  | "mindmap"
  | "visualization"
  | "testing"
  | "glossary"
  | "grammar"
  | "error";

export type GenerationType =
  | "extracting"
  | "title"
  | "summary"
  | "pre-reading"
  | "adapted-text"
  | "simplified-text"
  | "mindmap"
  | "visualization"
  | "reading-test"
  | "targeted-practice"
  | "glossary"
  | "vocabulary-suggest"
  | "grammar-topics"
  | "grammar-quiz"
  | "grammar-scramble"
  | "grammar-workshop"
  | "grammar-surgery"
  | "grammar-questions"
  | "grammar-galaxy"
  | "grammar-lesson"
  | "sentence-analysis"
  | "sentence-worksheet"
  | "glossary-example-zh"
  | "tutor"
  | "reading-text"
  | "collocations";

type ReadingTestMode = "all-at-once" | "question-by-question";
type TextSource = "upload" | "repository" | "shared" | "assignment" | "ai-generated" | "writing";

export interface ReadingStore {
  id: string;
  docTitle: string;
  studentAge: number;
  source: TextSource;
  originalImages: string[];
  extractedText: string;
  generatedTextMeta: GeneratedTextMeta | null;
  summary: string;
  /** Language the current summary was generated in. NULL when unknown
   *  (legacy sessions / no summary yet) — regenerating then falls back to a
   *  fresh summary instead of a translation of the existing one. */
  summaryLanguage: "en" | "zh" | null;
  preReading: PreReadingData | null;
  preReadingGeneratedAt: number;
  studentPrediction: string;
  predictionRating: number | null;
  skillBreakdown: SkillBreakdown | null;
  collocations: CollocationChunk[];
  collocationsGeneratedAt: number;
  adaptedText: string;
  simplifiedText: string;
  highlightedWords: string[];
  analyzedSentences: Record<string, SentenceAnalysis>;
  mindMap: string;
  /** Language the current mindMap was generated in. NULL when unknown
   *  (legacy sessions / no map yet) — regenerating then falls back to a
   *  fresh analysis instead of a structure-preserving translation. */
  mindMapLanguage: "en" | "zh" | null;
  visualizationImage: string;
  /** Language the current visualizationImage was generated in. NULL when
   *  unknown (legacy sessions / no image yet) — regenerating then falls back
   *  to a fresh composition instead of an image-to-image translation. */
  visualizationLanguage: "en" | "zh" | null;
  visualizationGeneratedAt: number;
  readingTest: ReadingTestQuestion[];
  glossary: GlossaryEntry[];
  glossaryRatings: Record<string, GlossaryRating>;
  grammarTopics: GrammarTopic[];
  grammarQuiz: GrammarQuizQuestion[];
  grammarQuizScore: number;
  grammarQuizCompleted: boolean;
  grammarQuizzesCompleted: number;
  grammarQuizEarnedPoints: number;
  grammarQuizTotalPoints: number;
  grammarGeneratedAt: number;
  grammarQuizCompletedAt: number;
  grammarHighlightEnabled: boolean;
  grammarHighlightTopicId: string | null;
  grammarQuizMode: ReadingTestMode;
  // Grammar Games — scores & per-game accuracy
  grammarScrambleHighScore: number;
  grammarWorkshopHighScore: number;
  grammarSurgeryHighScore: number;
  grammarRouletteHighScore: number;
  grammarDuelHighScore: number;
  grammarGalaxyHighScore: number;
  grammarScrambleAccuracy: number;
  grammarWorkshopAccuracy: number;
  grammarSurgeryAccuracy: number;
  grammarRouletteAccuracy: number;
  grammarDuelAccuracy: number;
  grammarGalaxyAccuracy: number;
  grammarScrambleCompleted: number;
  grammarWorkshopCompleted: number;
  grammarSurgeryCompleted: number;
  grammarRouletteCompleted: number;
  grammarDuelCompleted: number;
  grammarGalaxyCompleted: number;
  grammarGameAccuracy: number;
  grammarGamesCompleted: number;
  grammarGameCompletedAt: number;
  grammarResults: GrammarResultEntry[];
  // Grammar Games — cached AI content
  grammarErrorChallenges: ErrorSurgeryChallenge[];
  grammarScrambleChallenges: GrammarScrambleChallenge[];
  grammarWorkshopChallenges: GrammarWorkshopChallenge[];
  grammarGameQuestions: GrammarGameQuestion[];
  grammarGalaxyChallenges: GrammarGalaxyChallenge[];
  testScore: number;
  testCompleted: boolean;
  testEarnedPoints: number;
  testTotalPoints: number;
  testShowChinese: boolean;
  testMode: ReadingTestMode;
  testsCompleted: number;
  vocabularyQuizScore: number;
  vocabularyQuiz: VocabularyQuizQuestion[];
  vocabQuizzesCompleted: number;
  spellingGameBestScore: number;
  spellingGameAccuracy: number;
  spellingGamesCompleted: number;
  spellingResults: SpellingResultEntry[];
  flashcardReviewDates: number[];
  summaryGeneratedAt: number;
  mindMapGeneratedAt: number;
  adaptedTextGeneratedAt: number;
  simplifiedTextGeneratedAt: number;
  glossaryGeneratedAt: number;
  spellingGameCompletedAt: number;
  vocabQuizCompletedAt: number;
  readingTestCompletedAt: number;
  chatHistory: ChatMessage[];
  status: ReadingStatus;
  error: string | null;
  activeGenerations: Record<string, boolean>;
  readAlongIndex: number | null;
  readAlongPlaying: boolean;
  originalDifficulty: TextDifficultyResult | null;
  adaptedDifficulty: TextDifficultyResult | null;
  simplifiedDifficulty: TextDifficultyResult | null;
  includeGlossary: boolean;
  includeSentenceAnalysis: boolean;
  createdAt: number;
  updatedAt: number;
}

interface ReadingActions {
  setDocTitle: (title: string) => void;
  setStudentAge: (age: number) => void;
  setOriginalImages: (images: string[]) => void;
  addOriginalImage: (image: string) => void;
  removeOriginalImage: (index: number) => void;
  setExtractedText: (text: string) => void;
  setSummary: (summary: string, language: "en" | "zh") => void;
  setPreReading: (data: PreReadingData | null) => void;
  setStudentPrediction: (prediction: string) => void;
  setPredictionRating: (rating: number | null) => void;
  setSkillBreakdown: (breakdown: SkillBreakdown | null) => void;
  setCollocations: (chunks: CollocationChunk[]) => void;
  setAdaptedText: (text: string) => void;
  setSimplifiedText: (text: string) => void;
  addHighlightedWord: (word: string) => void;
  removeHighlightedWord: (word: string) => void;
  setHighlightedWords: (words: string[]) => void;
  setSentenceAnalysis: (sentence: string, analysis: string) => void;
  removeSentenceAnalysis: (sentence: string) => void;
  getSentenceAnalysis: (sentence: string) => SentenceAnalysis | null;
  /** Saves generated worksheet contents onto a sentence analysis so it can be re-downloaded later. */
  setSentenceWorksheet: (sentence: string, worksheet: SentenceAnalysisWorksheet) => void;
  setMindMap: (mermaidCode: string, language: "en" | "zh") => void;
  setVisualizationImage: (imageDataUrl: string, language: "en" | "zh") => void;
  setReadingTest: (questions: ReadingTestQuestion[]) => void;
  setUserAnswer: (questionId: string, answer: string) => void;
  setQuestionEarnedPoints: (questionId: string, points: number) => void;
  setQuestionAiAccepted: (questionId: string, accepted: Record<string, string> | undefined) => void;
  setGlossary: (entries: GlossaryEntry[]) => void;
  setGlossaryRating: (word: string, rating: GlossaryRating) => void;
  /** Stores/updates the Traditional Chinese translation of one glossary entry's example sentence (persists via syncToAPI like setGlossaryRating). */
  setGlossaryExampleZh: (word: string, exampleZh: string) => void;
  setGrammarTopics: (topics: GrammarTopic[]) => void;
  enrichGrammarTopic: (topicId: string, enrichment: Partial<GrammarTopic>) => void;
  setGrammarQuiz: (questions: GrammarQuizQuestion[]) => void;
  clearGrammarQuizAnswers: () => void;
  setGrammarQuizAnswer: (questionId: string, answer: string) => void;
  setGrammarQuizQuestionPoints: (questionId: string, points: number) => void;
  setGrammarQuizScore: (score: number) => void;
  setGrammarQuizCompleted: (completed: boolean) => void;
  setGrammarQuizPoints: (earned: number, total: number) => void;
  setGrammarHighlightEnabled: (enabled: boolean) => void;
  setGrammarHighlightTopicId: (topicId: string | null) => void;
  setGrammarQuizMode: (mode: ReadingTestMode) => void;
  // Grammar Games
  setGrammarScrambleHighScore: (score: number, accuracy: number) => void;
  setGrammarWorkshopHighScore: (score: number, accuracy: number) => void;
  setGrammarSurgeryHighScore: (score: number, accuracy: number) => void;
  setGrammarRouletteHighScore: (score: number, accuracy: number) => void;
  setGrammarDuelHighScore: (score: number, accuracy: number) => void;
  setGrammarGalaxyHighScore: (score: number, accuracy: number) => void;
  setGrammarGameAccuracy: (accuracy: number) => void;
  setGrammarResults: (results: GrammarResultEntry[]) => void;
  // Grammar Games setters — cached AI content
  setGrammarErrorChallenges: (challenges: ErrorSurgeryChallenge[]) => void;
  setGrammarScrambleChallenges: (challenges: GrammarScrambleChallenge[]) => void;
  setGrammarWorkshopChallenges: (challenges: GrammarWorkshopChallenge[]) => void;
  setGrammarGameQuestions: (questions: GrammarGameQuestion[]) => void;
  setGrammarGalaxyChallenges: (challenges: GrammarGalaxyChallenge[]) => void;
  setTestScore: (score: number) => void;
  setTestCompleted: (completed: boolean) => void;
  setTestPoints: (earned: number, total: number) => void;
  setTestShowChinese: (show: boolean) => void;
  setTestMode: (mode: ReadingTestMode) => void;
  setVocabularyQuizScore: (score: number) => void;
  setVocabularyQuiz: (questions: VocabularyQuizQuestion[]) => void;
  setSpellingGameBestScore: (score: number, accuracy: number) => void;
  setSpellingResults: (results: SpellingResultEntry[]) => void;
  incrementFlashcardReviewCount: () => void; // appends Date.now() to flashcardReviewDates
  addChatMessage: (message: ChatMessage) => void;
  removeChatMessage: (id: string) => void;
  clearChatHistory: () => void;
  setStatus: (status: ReadingStatus) => void;
  setError: (error: string | null) => void;
  setGenerating: (type: string, active: boolean) => void;
  setStreaming: (value: boolean) => void;
  setReadAlong: (index: number | null, playing: boolean) => void;
  setOriginalDifficulty: (result: TextDifficultyResult | null) => void;
  setAdaptedDifficulty: (result: TextDifficultyResult | null) => void;
  setSimplifiedDifficulty: (result: TextDifficultyResult | null) => void;
  clearDifficultyAnalysis: () => void;
  setIncludeGlossary: (include: boolean) => void;
  setIncludeSentenceAnalysis: (include: boolean) => void;
  clearDerivedData: () => void;
  loadFromRepository: (text: RepositoryText) => void;
  loadGeneratedText: (title: string, body: string[], meta: GeneratedTextMeta) => void;
  /**
   * Loads an enhanced essay from the Writing Assessment (light/heavy) as a
   * fresh reading session marked `source: "writing"` so the rest of the
   * reading pipeline (mind map, adapted text, …) can run on it.
   */
  loadFromWriting: (title: string, text: string) => void;
  setGeneratedTextMeta: (meta: GeneratedTextMeta | null) => void;
  setSource: (source: TextSource) => void;
  reset: () => void;
  backup: () => ReadingStore;
  restore: (session: ReadingStore) => Promise<void>;
}

const defaultValues: ReadingStore = {
  id: "",
  docTitle: "",
  studentAge: 13,
  source: "upload" as TextSource,
  originalImages: [],
  extractedText: "",
  generatedTextMeta: null,
  summary: "",
  summaryLanguage: null,
  preReading: null,
  preReadingGeneratedAt: 0,
  studentPrediction: "",
  predictionRating: null,
  skillBreakdown: null,
  collocations: [],
  collocationsGeneratedAt: 0,
  adaptedText: "",
  simplifiedText: "",
  highlightedWords: [],
  analyzedSentences: {},
  mindMap: "",
  mindMapLanguage: null,
  visualizationImage: "",
  visualizationLanguage: null,
  visualizationGeneratedAt: 0,
  readingTest: [],
  glossary: [],
  glossaryRatings: {},
  grammarTopics: [],
  grammarQuiz: [],
  grammarQuizScore: 0,
  grammarQuizCompleted: false,
  grammarQuizzesCompleted: 0,
  grammarQuizEarnedPoints: 0,
  grammarQuizTotalPoints: 0,
  grammarGeneratedAt: 0,
  grammarQuizCompletedAt: 0,
  grammarHighlightEnabled: false,
  grammarHighlightTopicId: null,
  grammarQuizMode: "all-at-once",
  grammarScrambleHighScore: 0,
  grammarWorkshopHighScore: 0,
  grammarSurgeryHighScore: 0,
  grammarRouletteHighScore: 0,
  grammarDuelHighScore: 0,
  grammarGalaxyHighScore: 0,
  grammarScrambleAccuracy: 0,
  grammarWorkshopAccuracy: 0,
  grammarSurgeryAccuracy: 0,
  grammarRouletteAccuracy: 0,
  grammarDuelAccuracy: 0,
  grammarGalaxyAccuracy: 0,
  grammarScrambleCompleted: 0,
  grammarWorkshopCompleted: 0,
  grammarSurgeryCompleted: 0,
  grammarRouletteCompleted: 0,
  grammarDuelCompleted: 0,
  grammarGalaxyCompleted: 0,
  grammarGameAccuracy: 0,
  grammarGamesCompleted: 0,
  grammarGameCompletedAt: 0,
  grammarResults: [],
  grammarErrorChallenges: [],
  grammarScrambleChallenges: [],
  grammarWorkshopChallenges: [],
  grammarGameQuestions: [],
  grammarGalaxyChallenges: [],
  testScore: 0,
  testCompleted: false,
  testEarnedPoints: 0,
  testTotalPoints: 0,
  testShowChinese: false,
  testMode: "all-at-once",
  testsCompleted: 0,
  vocabularyQuizScore: 0,
  vocabularyQuiz: [],
  vocabQuizzesCompleted: 0,
    spellingGameBestScore: 0,
    spellingGameAccuracy: 0,
    spellingGamesCompleted: 0,
    spellingResults: [],
  flashcardReviewDates: [],
  summaryGeneratedAt: 0,
  mindMapGeneratedAt: 0,
  adaptedTextGeneratedAt: 0,
  simplifiedTextGeneratedAt: 0,
  glossaryGeneratedAt: 0,
  spellingGameCompletedAt: 0,
  vocabQuizCompletedAt: 0,
  readingTestCompletedAt: 0,
  chatHistory: [],
  status: "idle",
  error: null,
  activeGenerations: {},
  readAlongIndex: null,
  readAlongPlaying: false,
  originalDifficulty: null,
  adaptedDifficulty: null,
  simplifiedDifficulty: null,
  includeGlossary: true,
  includeSentenceAnalysis: true,
  createdAt: 0,
  updatedAt: 1,
};

export const useReadingStore = create(
  persist<ReadingStore & ReadingActions>(
    (set, get) => ({
      ...defaultValues,
      setDocTitle: (title) =>
        set((state) => {
          const newState = {
            docTitle: title,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setStudentAge: (age) =>
        set((state) => {
          const newState = {
            studentAge: Math.max(8, Math.min(18, age)),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setOriginalImages: (images) => {
        const sessionId = useReadingStore.getState().id;
        const newState = {
          originalImages: images,
          updatedAt: Date.now(),
        };
        syncToHistoryIfNeeded({ ...useReadingStore.getState(), ...newState });
        if (currentUserId && sessionId) {
          syncToAPI(sessionId, { originalImages: images });
        }
        set(() => newState);
      },
      addOriginalImage: (image) =>
        set((state) => {
          const newImages = [...state.originalImages, image];
          const newState = {
            originalImages: newImages,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, { originalImages: newImages });
          }
          return newState;
        }),
      removeOriginalImage: (index) =>
        set((state) => {
          const newImages = state.originalImages.filter((_, i) => i !== index);
          const newState = {
            originalImages: newImages,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, { originalImages: newImages });
          }
          return newState;
        }),
      setExtractedText: (text) =>
        set((state) => {
          const isNewSession = !state.id;
          const newId = state.id || nanoid();
          const newState = {
            extractedText: text,
            id: newId,
            createdAt: state.createdAt || Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId) {
            if (isNewSession) {
              createSessionInAPI({ ...state, ...newState });
            } else {
              syncToAPI(state.id, { extractedText: text });
            }
          }
          return newState;
        }),
      setSummary: (summary, language) =>
        set((state) => {
          const newState = {
            summary,
            summaryLanguage: language,
            summaryGeneratedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setPreReading: (data) =>
        set((state) => {
          const newState = {
            preReading: data,
            preReadingGeneratedAt: data ? Date.now() : 0,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setStudentPrediction: (prediction) =>
        set((state) => {
          const newState = {
            studentPrediction: prediction,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setPredictionRating: (rating) =>
        set((state) => {
          const newState = {
            predictionRating: rating,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setSkillBreakdown: (breakdown) =>
        set((state) => {
          const newState = {
            skillBreakdown: breakdown,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setCollocations: (chunks) =>
        set((state) => {
          const newState = {
            collocations: chunks,
            collocationsGeneratedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setAdaptedText: (text) =>
        set((state) => {
          const newState = {
            adaptedText: text,
            adaptedTextGeneratedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setSimplifiedText: (text) =>
        set((state) => {
          const newState = {
            simplifiedText: text,
            simplifiedTextGeneratedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      addHighlightedWord: (word) =>
        set((state) => {
          const normalizedWord = word.toLowerCase().trim();
          if (state.highlightedWords.includes(normalizedWord)) {
            return state;
          }
          const newState = {
            highlightedWords: [...state.highlightedWords, normalizedWord],
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      removeHighlightedWord: (word) =>
        set((state) => {
          const newState = {
            highlightedWords: state.highlightedWords.filter(
              (w) => w !== word.toLowerCase().trim()
            ),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setHighlightedWords: (words) =>
        set((state) => {
          const newState = {
            highlightedWords: words.map((w) => w.toLowerCase().trim()),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setSentenceAnalysis: (sentence, analysis) =>
        set((state) => {
          const key = sentence.trim().toLowerCase();
          const newState = {
            analyzedSentences: {
              ...state.analyzedSentences,
              [key]: {
                sentence: sentence.trim(),
                analysis,
                createdAt: Date.now(),
              },
            },
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      removeSentenceAnalysis: (sentence) =>
        set((state) => {
          const key = sentence.trim().toLowerCase();
          const { [key]: _, ...remaining } = state.analyzedSentences;
          const newState = {
            analyzedSentences: remaining,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      getSentenceAnalysis: (sentence) => {
        const key = sentence.trim().toLowerCase();
        return get().analyzedSentences[key] || null;
      },
      setSentenceWorksheet: (sentence, worksheet) =>
        set((state) => {
          const key = sentence.trim().toLowerCase();
          const existing = state.analyzedSentences[key];
          if (!existing) return state;
          const newState = {
            analyzedSentences: {
              ...state.analyzedSentences,
              [key]: { ...existing, worksheet },
            },
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setMindMap: (mermaidCode, language) =>
        set((state) => {
          const newState = {
            mindMap: mermaidCode,
            mindMapLanguage: language,
            mindMapGeneratedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setVisualizationImage: (imageDataUrl, language) =>
        set((state) => {
          const newState = {
            visualizationImage: imageDataUrl,
            visualizationLanguage: language,
            visualizationGeneratedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setReadingTest: (questions) =>
        set((state) => {
          const newState = {
            readingTest: questions,
            testCompleted: false,
            testScore: 0,
            testEarnedPoints: 0,
            testTotalPoints: questions.reduce((sum, q) => sum + q.points, 0),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setUserAnswer: (questionId, answer) =>
        set((state) => {
          const newState = {
            readingTest: state.readingTest.map((q) =>
            q.id === questionId ? { ...q, userAnswer: answer } : q
          ),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setQuestionEarnedPoints: (questionId, points) =>
        set((state) => {
          const newState = {
            readingTest: state.readingTest.map((q) =>
              q.id === questionId ? { ...q, earnedPoints: points } : q
            ),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setQuestionAiAccepted: (questionId, accepted) =>
        set((state) => {
          const newState = {
            readingTest: state.readingTest.map((q) =>
              q.id === questionId ? { ...q, aiAccepted: accepted } : q
            ),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGlossary: (entries) =>
        set((state) => {
          const newState = {
            glossary: entries,
            glossaryGeneratedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGlossaryRating: (word, rating) =>
        set((state) => {
          const newState = {
            glossaryRatings: { ...state.glossaryRatings, [word]: rating },
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGlossaryExampleZh: (word, exampleZh) =>
        set((state) => {
          // Unknown word (e.g. the glossary was regenerated mid-generation):
          // no-op instead of writing a translation into a mismatched entry.
          if (!state.glossary.some((g) => g.word === word)) return state;
          const newState = {
            glossary: state.glossary.map((g) =>
              g.word === word ? { ...g, exampleZh } : g
            ),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarTopics: (topics) =>
        set((state) => {
          const newState = {
            grammarTopics: topics,
            grammarGeneratedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      enrichGrammarTopic: (topicId, enrichment) =>
        set((state) => {
          const newState = {
            grammarTopics: state.grammarTopics.map((t) =>
              t.id === topicId ? { ...t, ...enrichment } : t
            ),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarQuiz: (questions) =>
        set((state) => {
          const newState = {
            grammarQuiz: questions,
            grammarQuizCompleted: false,
            grammarQuizScore: 0,
            grammarQuizEarnedPoints: 0,
            grammarQuizTotalPoints: questions.reduce((sum, q) => sum + q.points, 0),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      // Clears per-question userAnswer / earnedPoints for an in-progress
      // (un-submitted) quiz WITHOUT resetting the score. Used by retry and
      // mid-quiz navigation cleanup so the last completed score survives —
      // mirroring VocabularyQuiz, whose retry only resets local state and
      // leaves vocabularyQuizScore intact. Score/completed/points are preserved.
      clearGrammarQuizAnswers: () =>
        set((state) => {
          if (!state.grammarQuiz.some((q) => q.userAnswer !== undefined || q.earnedPoints !== undefined)) {
            return state;
          }
          const newState = {
            grammarQuiz: state.grammarQuiz.map((q) => ({
              ...q,
              userAnswer: undefined,
              earnedPoints: undefined,
            })),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarQuizAnswer: (questionId, answer) =>
        set((state) => {
          const newState = {
            grammarQuiz: state.grammarQuiz.map((q) =>
              q.id === questionId ? { ...q, userAnswer: answer } : q
            ),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarQuizQuestionPoints: (questionId, points) =>
        set((state) => {
          const newState = {
            grammarQuiz: state.grammarQuiz.map((q) =>
              q.id === questionId ? { ...q, earnedPoints: points } : q
            ),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarQuizScore: (score) =>
        set((state) => {
          const newState = {
            grammarQuizScore: score,
            grammarQuizzesCompleted: score > 0 ? (state.grammarQuizzesCompleted || 0) + 1 : state.grammarQuizzesCompleted,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarQuizCompleted: (completed) =>
        set((state) => {
          const newState = {
            grammarQuizCompleted: completed,
            ...(completed ? { grammarQuizCompletedAt: Date.now() } : {}),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarQuizPoints: (earned, total) =>
        set((state) => {
          const newState = {
            grammarQuizEarnedPoints: earned,
            grammarQuizTotalPoints: total,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarHighlightEnabled: (enabled) =>
        set((state) => {
          const newState = {
            grammarHighlightEnabled: enabled,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarHighlightTopicId: (topicId) =>
        set((state) => {
          const newState = {
            grammarHighlightTopicId: topicId,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarQuizMode: (mode) =>
        set((state) => {
          const newState = {
            grammarQuizMode: mode,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      // ── Grammar Games setters ──────────────────────────────────────────────
      setGrammarScrambleHighScore: (score, accuracy) =>
        set((state) => {
          const count = state.grammarScrambleCompleted + 1;
          const newState = {
            grammarScrambleHighScore: Math.max(state.grammarScrambleHighScore, score),
            grammarScrambleAccuracy: Math.round(
              (state.grammarScrambleAccuracy * state.grammarScrambleCompleted + accuracy) / count
            ),
            grammarScrambleCompleted: count,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarWorkshopHighScore: (score, accuracy) =>
        set((state) => {
          const count = state.grammarWorkshopCompleted + 1;
          const newState = {
            grammarWorkshopHighScore: Math.max(state.grammarWorkshopHighScore, score),
            grammarWorkshopAccuracy: Math.round(
              (state.grammarWorkshopAccuracy * state.grammarWorkshopCompleted + accuracy) / count
            ),
            grammarWorkshopCompleted: count,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarSurgeryHighScore: (score, accuracy) =>
        set((state) => {
          const count = state.grammarSurgeryCompleted + 1;
          const newState = {
            grammarSurgeryHighScore: Math.max(state.grammarSurgeryHighScore, score),
            grammarSurgeryAccuracy: Math.round(
              (state.grammarSurgeryAccuracy * state.grammarSurgeryCompleted + accuracy) / count
            ),
            grammarSurgeryCompleted: count,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarRouletteHighScore: (score, accuracy) =>
        set((state) => {
          const count = state.grammarRouletteCompleted + 1;
          const newState = {
            grammarRouletteHighScore: Math.max(state.grammarRouletteHighScore, score),
            grammarRouletteAccuracy: Math.round(
              (state.grammarRouletteAccuracy * state.grammarRouletteCompleted + accuracy) / count
            ),
            grammarRouletteCompleted: count,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarDuelHighScore: (score, accuracy) =>
        set((state) => {
          const count = state.grammarDuelCompleted + 1;
          const newState = {
            grammarDuelHighScore: Math.max(state.grammarDuelHighScore, score),
            grammarDuelAccuracy: Math.round(
              (state.grammarDuelAccuracy * state.grammarDuelCompleted + accuracy) / count
            ),
            grammarDuelCompleted: count,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarGalaxyHighScore: (score, accuracy) =>
        set((state) => {
          const count = state.grammarGalaxyCompleted + 1;
          const newState = {
            grammarGalaxyHighScore: Math.max(state.grammarGalaxyHighScore, score),
            grammarGalaxyAccuracy: Math.round(
              (state.grammarGalaxyAccuracy * state.grammarGalaxyCompleted + accuracy) / count
            ),
            grammarGalaxyCompleted: count,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarGameAccuracy: (accuracy) =>
        set((state) => {
          const count = state.grammarGamesCompleted + 1;
          const newState = {
            // Latest game's accuracy (overwrite) — mirrors the spelling fix
            // and keeps the badge consistent with the grammarResults
            // drill-down, which shows the latest game's per-round answers.
            // The former running average silently diluted new results with
            // legacy games that never recorded accuracy (counted as 0%).
            grammarGameAccuracy: accuracy,
            grammarGamesCompleted: count,
            grammarGameCompletedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarResults: (results) =>
        set((state) => {
          const newState = {
            grammarResults: results,
            updatedAt: Date.now(),
          };
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setGrammarErrorChallenges: (challenges) =>
        set((state) => {
          const newState = { grammarErrorChallenges: challenges, updatedAt: Date.now() };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) syncToAPI(state.id, newState);
          return newState;
        }),
      setGrammarScrambleChallenges: (challenges) =>
        set((state) => {
          const newState = { grammarScrambleChallenges: challenges, updatedAt: Date.now() };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) syncToAPI(state.id, newState);
          return newState;
        }),
      setGrammarWorkshopChallenges: (challenges) =>
        set((state) => {
          const newState = { grammarWorkshopChallenges: challenges, updatedAt: Date.now() };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) syncToAPI(state.id, newState);
          return newState;
        }),
      setGrammarGameQuestions: (questions) =>
        set((state) => {
          const newState = { grammarGameQuestions: questions, updatedAt: Date.now() };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) syncToAPI(state.id, newState);
          return newState;
        }),
      setGrammarGalaxyChallenges: (challenges) =>
        set((state) => {
          const newState = { grammarGalaxyChallenges: challenges, updatedAt: Date.now() };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) syncToAPI(state.id, newState);
          return newState;
        }),
      setTestScore: (score) =>
        set((state) => {
          const newState = {
            testScore: score,
            testsCompleted: score > 0 ? state.testsCompleted + 1 : state.testsCompleted,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setTestCompleted: (completed) =>
        set((state) => {
          const newState = {
            testCompleted: completed,
            ...(completed ? { readingTestCompletedAt: Date.now() } : {}),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setTestPoints: (earned, total) =>
        set((state) => {
          const newState = {
            testEarnedPoints: earned,
            testTotalPoints: total,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setTestShowChinese: (show) =>
        set((state) => {
          const newState = {
            testShowChinese: show,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setTestMode: (mode) =>
        set((state) => {
          const newState = {
            testMode: mode,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setVocabularyQuizScore: (score) =>
        set((state) => {
          const newState = {
            // Records a full-quiz attempt (first or full retry — overwrite
            // semantics, since each full attempt is a freshly generated
            // question set). The sole caller (VocabularyQuiz's completeQuiz)
            // skips this setter for practice-only missed-words retries.
            vocabularyQuizScore: score,
            vocabQuizzesCompleted: state.vocabQuizzesCompleted + 1,
            vocabQuizCompletedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setVocabularyQuiz: (questions) =>
        set((state) => {
          const newState = {
            vocabularyQuiz: questions,
            updatedAt: Date.now(),
          };
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setSpellingGameBestScore: (score, accuracy) =>
        set((state) => {
          const count = state.spellingGamesCompleted + 1;
          const newState = {
            spellingGameBestScore: Math.max(state.spellingGameBestScore, score),
            // Latest game's accuracy (overwrite) — mirrors vocabularyQuizScore
            // and keeps the badge consistent with the spellingResults
            // drill-down, which shows the latest game's per-word answers.
            // The former running average silently diluted new results with
            // legacy games that never recorded accuracy (counted as 0%).
            spellingGameAccuracy: accuracy,
            spellingGamesCompleted: count,
            spellingGameCompletedAt: Date.now(),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setSpellingResults: (results) =>
        set((state) => {
          const newState = {
            spellingResults: results,
            updatedAt: Date.now(),
          };
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      incrementFlashcardReviewCount: () =>
        set((state) => {
          const newState = {
            flashcardReviewDates: [...(state.flashcardReviewDates || []), Date.now()],
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      addChatMessage: (message) =>
        set((state) => {
          const newState = {
            chatHistory: [...state.chatHistory, message],
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      removeChatMessage: (id) =>
        set((state) => {
          const newState = {
            chatHistory: state.chatHistory.filter((m) => m.id !== id),
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      clearChatHistory: () =>
        set((state) => {
          const newState = {
            chatHistory: [],
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setStatus: (status) =>
        set(() => ({
          status,
          error: status === "error" ? get().error : null,
        })),
      setError: (error) =>
        set(() => ({
          error,
          status: error ? "error" : get().status,
        })),
      setGenerating: (type, active) =>
        set((state) => ({
          activeGenerations: { ...state.activeGenerations, [type]: active },
          ...(active ? { error: null as string | null } : {}),
        })),
      setStreaming: (value) => {
        setStreamingFlag(value);
      },
      setReadAlong: (index, playing) =>
        set({ readAlongIndex: index, readAlongPlaying: playing }),
      setOriginalDifficulty: (result) =>
        set((state) => {
          const newState = {
            originalDifficulty: result,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setAdaptedDifficulty: (result) =>
        set((state) => {
          const newState = {
            adaptedDifficulty: result,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setSimplifiedDifficulty: (result) =>
        set((state) => {
          const newState = {
            simplifiedDifficulty: result,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      clearDifficultyAnalysis: () =>
        set((state) => {
          const newState = {
            originalDifficulty: null,
            adaptedDifficulty: null,
            simplifiedDifficulty: null,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setIncludeGlossary: (include) =>
        set((state) => {
          const newState = {
            includeGlossary: include,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setIncludeSentenceAnalysis: (include) =>
        set((state) => {
          const newState = {
            includeSentenceAnalysis: include,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      setSource: (source) =>
        set((state) => {
          const newState = {
            source,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      clearDerivedData: () =>
        set((state) => {
          const newState = {
            adaptedText: "",
            simplifiedText: "",
            highlightedWords: [],
            analyzedSentences: {},
            glossary: [],
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      loadFromRepository: (text) => {
        abortAllGenerations();
        const newId = nanoid();
        const now = Date.now();
        const newState: Partial<ReadingStore> = {
          ...defaultValues,
          id: newId,
          docTitle: text.title || text.name,
          extractedText: text.extractedText,
          originalImages: text.originalImages,
          // Seed the cached analysis so the Text Difficulty Analysis "Original"
          // card is populated without requiring a click on "Analyze".
          originalDifficulty: text.difficulty ?? null,
          source: "repository",
          createdAt: now,
          updatedAt: now,
          status: "idle",
        };
        set(() => newState as ReadingStore);
        // Sync to the in-memory history store immediately so that useAutoSave
        // sees the session as already existing and does not issue a duplicate
        // POST /api/sessions alongside the one fired below.
        syncToHistoryIfNeeded(newState as ReadingStore);
        if (currentUserId) {
          createSessionInAPI({ ...newState } as ReadingStore);
        }
        // Mark this as the last opened session so that on page reload the
        // restore flow in AuthStateManager picks this session instead of the
        // previously-opened one.
        markLastOpenedSession(newId);
      },
      loadGeneratedText: (title, body, meta) => {
        abortAllGenerations();
        const newId = nanoid();
        const now = Date.now();
        // Prepend the title so it appears as the heading of the reading passage,
        // matching the OCR upload flow (where the title is the first line of
        // extracted text). Skip if the model already placed the title as the
        // first body paragraph to avoid duplication.
        const alreadyTitled = body.length > 0 && body[0].trim() === title.trim();
        const paragraphs = title && !alreadyTitled ? [title, ...body] : body;
        const renderedText = paragraphs.join("\n\n");
        const newState: Partial<ReadingStore> = {
          ...defaultValues,
          id: newId,
          docTitle: title,
          extractedText: renderedText,
          generatedTextMeta: meta,
          source: "ai-generated",
          createdAt: now,
          updatedAt: now,
          status: "idle",
        };
        set(() => newState as ReadingStore);
        // Sync to the in-memory history store immediately so that useAutoSave
        // sees the session as already existing and does not issue a duplicate
        // POST /api/sessions alongside the one fired below.
        syncToHistoryIfNeeded(newState as ReadingStore);
        if (currentUserId) {
          createSessionInAPI({ ...newState } as ReadingStore);
        }
        markLastOpenedSession(newId);
      },
      loadFromWriting: (title, text) => {
        abortAllGenerations();
        const newId = nanoid();
        const now = Date.now();
        // Prepend the essay title as the heading paragraph so the reading
        // pipeline sees the same shape as an OCR upload (title = first line).
        // Skip when the enhanced essay already opens with its own title.
        const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim().length > 0);
        const alreadyTitled =
          title.trim().length > 0 && paragraphs[0]?.trim() === title.trim();
        const renderedText =
          title.trim().length > 0 && !alreadyTitled
            ? [title.trim(), ...paragraphs].join("\n\n")
            : paragraphs.join("\n\n");
        const newState: Partial<ReadingStore> = {
          ...defaultValues,
          id: newId,
          docTitle: title,
          extractedText: renderedText,
          source: "writing",
          createdAt: now,
          updatedAt: now,
          status: "idle",
        };
        set(() => newState as ReadingStore);
        // Sync to the in-memory history store immediately so that useAutoSave
        // sees the session as already existing and does not issue a duplicate
        // POST /api/sessions alongside the one fired below.
        syncToHistoryIfNeeded(newState as ReadingStore);
        if (currentUserId) {
          createSessionInAPI({ ...newState } as ReadingStore);
        }
        markLastOpenedSession(newId);
      },
      setGeneratedTextMeta: (meta) =>
        set((state) => {
          const newState = {
            generatedTextMeta: meta,
            updatedAt: Date.now(),
          };
          syncToHistoryIfNeeded({ ...state, ...newState });
          if (currentUserId && state.id) {
            syncToAPI(state.id, newState);
          }
          return newState;
        }),
      reset: () => {
        abortAllGenerations();
        setPendingFullHydration(null);
        set(() => ({
          ...defaultValues,
        }));
      },
      backup: () => {
        const state = get();
        return {
          ...pick(state, Object.keys(defaultValues) as (keyof ReadingStore)[]),
        } as ReadingStore;
      },
      restore: async (session) => {
        abortAllGenerations();
        // A fresh restore invalidates any in-flight hydration of the previous
        // session. Callers restoring lightweight data re-arm the flag right
        // after this synchronous body runs (see AuthProvider).
        setPendingFullHydration(null);
        set(() => ({
          ...defaultValues,
          ...session,
          activeGenerations: {},
          originalImages: session.originalImages || [],
        }));
        if (currentUserId && session.id) {
          markSessionCreated(session.id);
        }
      },
    }),
    {
      name: "reading",
      version: 9,
      storage: {
        getItem: (name) => {
          try {
            const value = localStorage.getItem(name);
            return value ? (JSON.parse(value) as StorageValue<ReadingStore & ReadingActions>) : null;
          } catch {
            // iOS Safari can leave truncated/corrupt localStorage entries after the
            // tab is killed and restored, or transiently reject localStorage access
            // while the security origin re-initializes. Returning null lets the store
            // fall back to its defaults instead of crashing the whole page.
            try {
              localStorage.removeItem(name);
            } catch {}
            return null;
          }
        },
        setItem: (name, value) => {
          try {
            if (_isStreaming) return;
            if (currentUserId) return; // Don't persist to localStorage for authenticated users
            localStorage.setItem(name, JSON.stringify(value));
          } catch {}
        },
        removeItem: (name) => {
          try {
            localStorage.removeItem(name);
          } catch {}
        },
      },
      partialize: (state) => {
        if (currentUserId) {
          return {} as ReadingStore & ReadingActions;
        }
        const keysToPersist = (Object.keys(defaultValues) as (keyof ReadingStore)[]).filter(
          (key) =>
            key !== "originalImages" &&
            key !== "visualizationImage" &&
            key !== "visualizationLanguage" &&
            key !== "activeGenerations" &&
            key !== "readAlongIndex" &&
            key !== "readAlongPlaying"
        );
        return pick(state, keysToPersist) as ReadingStore & ReadingActions;
      },
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (state.status !== "idle" && state.status !== "error") {
          state.status = "idle";
        }
        state.activeGenerations = {};
        state.readAlongIndex = null;
        state.readAlongPlaying = false;
      },
      migrate: (persistedState) => persistedState as ReadingStore & ReadingActions,
    }
  )
);
