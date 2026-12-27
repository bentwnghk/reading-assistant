interface ImageSource {
  url: string;
  description?: string;
}

type ReadingTestQuestionType = 
  | "multiple-choice" 
  | "true-false-not-given" 
  | "short-answer" 
  | "inference" 
  | "vocab-context" 
  | "referencing"
  | "cloze-summary"
  | "cloze-summary-open"
  | "sentence-completion"
  | "table-completion"
  | "matching"
  | "proofreading";

type ReadingTestQuestionCounts = Record<ReadingTestQuestionType, number>;

/** One gradable blank / item inside a multi-part question. `answers[0]` is canonical; the rest are accepted alternatives. */
interface ReadingTestPart {
  id: string;
  answers: string[];
}

/**
 * Layout + answer key for the multi-part formats (cloze-summary,
 * table-completion, matching, proofreading). `{{id}}` markers in `passage` /
 * `rows[].cells` are replaced by inputs. The student's `userAnswer` is a JSON
 * object `{ [partId]: string }`.
 */
interface ReadingTestStructure {
  parts: ReadingTestPart[];
  passage?: string;
  layout?: "table" | "flow";
  columns?: string[];
  rows?: { label?: string; cells: string[] }[];
  prompts?: { id: string; text: string }[];
  choices?: { id: string; text: string }[];
  lines?: { id: string; text: string; wrong?: string }[];
}

type ReadingTestSkill = "main-idea" | "detail" | "inference" | "vocabulary" | "purpose";

interface SkillStat {
  earned: number;
  total: number;
  correct: number;
  count: number;
}

type SkillBreakdown = Record<ReadingTestSkill, SkillStat>;

type DifficultyLevel = "foundation" | "intermediate" | "advanced";

interface ReadingTestQuestion {
  id: string;
  type: ReadingTestQuestionType;
  question: string;
  questionZh?: string;
  options?: string[];
  optionsZh?: string[];
  correctAnswer: string;
  userAnswer?: string;
  structure?: ReadingTestStructure;
  explanation?: string;
  explanationZh?: string;
  skillTested: ReadingTestSkill;
  paragraphRef?: number;
  difficultyLevel: DifficultyLevel;
  points: number;
  earnedPoints?: number;
  /** Proofreading, open cloze and sentence completion only: `{ [partId]: answer }` the AI judged acceptable though not in `answers`. Valid only while the student's answer is unchanged. */
  aiAccepted?: Record<string, string>;
}

interface GlossaryEntry {
  word: string;
  syllabification?: string;
  partOfSpeech: string;
  englishDefinition: string;
  chineseDefinition: string;
  example?: string;
  /** On-demand Traditional Chinese translation of `example` (per-row icon or "translate all"); persists inside the glossary JSONB. Reset when the glossary is regenerated. */
  exampleZh?: string;
}

type GlossaryRating = "easy" | "medium" | "hard";

type SentenceWorksheetLevel = 1 | 2 | 3;

type SentenceWorksheetFocus = "vocabulary" | "grammar" | "pragmatics";

/** Language of a worksheet's notes/instructions; exercise content is always English. */
type SentenceWorksheetLanguage = "en" | "zh" | "both";

interface SentenceWorksheetNoteSection {
  heading: string;
  paragraphs: string[];
  bullets: string[];
  examples: { sentence: string; note: string }[];
  watchOut: string;
}

interface SentenceWorksheetNotes {
  title: string;
  intro: string;
  sections: SentenceWorksheetNoteSection[];
  keyPoints: string[];
}

interface SentenceWorksheetExerciseBase {
  level: SentenceWorksheetLevel;
  instruction: string;
  explanation: string;
}

interface SentenceWorksheetMcExercise extends SentenceWorksheetExerciseBase {
  type: "mc";
  question: string;
  options: string[];
  answerIndex: number;
}

interface SentenceWorksheetFillBlankExercise extends SentenceWorksheetExerciseBase {
  type: "fill-blank";
  prompt: string;
  answers: string[];
  wordBank: string[];
}

interface SentenceWorksheetMatchingExercise extends SentenceWorksheetExerciseBase {
  type: "matching";
  pairs: { left: string; right: string }[];
  /** Right-column display order: position k shows `pairs[order[k]].right`. */
  order: number[];
}

interface SentenceWorksheetErrorCorrectionExercise extends SentenceWorksheetExerciseBase {
  type: "error-correction";
  prompt: string;
  corrections: { wrong: string; right: string }[];
  corrected: string;
}

interface SentenceWorksheetReorderExercise extends SentenceWorksheetExerciseBase {
  type: "reorder";
  /** Chunks in the correct order. */
  chunks: string[];
  /** Display order: position k shows `chunks[order[k]]`. */
  order: number[];
  answer: string;
  /** The finished sentence's meaning in Traditional Chinese — tells the student what to build. */
  meaningZh: string;
}

interface SentenceWorksheetRewriteExercise extends SentenceWorksheetExerciseBase {
  type: "rewrite";
  prompt: string;
  modelAnswer: string;
}

type SentenceWorksheetExercise =
  | SentenceWorksheetMcExercise
  | SentenceWorksheetFillBlankExercise
  | SentenceWorksheetMatchingExercise
  | SentenceWorksheetErrorCorrectionExercise
  | SentenceWorksheetReorderExercise
  | SentenceWorksheetRewriteExercise;

/** One learning focus' generated lesson (notes + exercises) for a sentence worksheet. */
interface SentenceWorksheetFocusData {
  focus: SentenceWorksheetFocus;
  notes: SentenceWorksheetNotes;
  exercises: SentenceWorksheetExercise[];
}

/** Generated worksheet contents saved on a SentenceAnalysis; re-downloadable without a new AI call. */
interface SentenceAnalysisWorksheet {
  language: SentenceWorksheetLanguage;
  createdAt: number;
  focuses: SentenceWorksheetFocusData[];
}

interface SentenceAnalysis {
  sentence: string;
  analysis: string;
  createdAt: number;
  worksheet?: SentenceAnalysisWorksheet;
}

interface PreTeachWord {
  word: string;
  syllabification?: string;
  partOfSpeech: string;
  englishDefinition: string;
  chineseDefinition: string;
}

interface PreReadingData {
  activationPrompts: string[];
  activationPromptZh?: string[];
  predictionPrompt: string;
  purpose: string;
  purposeZh?: string;
  preTeachWords: PreTeachWord[];
  backgroundNote: string;
  backgroundNoteZh?: string;
  generatedAt: number;
}

interface CollocationChunk {
  id: string;
  chunk: string;
  pattern: string;
  meaning: string;
  meaningZh: string;
  contrastNote?: string;
  example: string;
  exampleZh?: string;
  syllabification?: string;
}

type GrammarTopicCategory =
  | "tenses"
  | "conditionals"
  | "passive-voice"
  | "relative-clauses"
  | "reported-speech"
  | "modal-verbs"
  | "articles"
  | "prepositions"
  | "conjunctions"
  | "comparisons"
  | "infinitives-gerunds"
  | "subjunctive"
  | "clause-structure"
  | "other";

interface GrammarTopic {
  id: string;
  name: string;
  nameZh: string;
  category: GrammarTopicCategory;
  cefrLevel: CEFRLevel;
  explanation: string;
  explanationZh: string;
  pattern: string;
  examples: GrammarExample[];
  commonMistakes: string;
  commonMistakesZh: string;
  occurrences: number;
  textSentences: string[];
  // ── On-demand "Full Lesson" enrichment (Tier 1 + Tier 2) ──
  // All optional: present only after the user clicks "Load Full Lesson" for this topic.
  whenToUse?: string;
  whenToUseZh?: string;
  signalWords?: string[];
  forms?: { affirmative: string; negative: string; question: string };
  compareWith?: {
    structure: string;
    difference: string;
    differenceZh: string;
    example: string;
  };
  pronunciationTips?: string;
  commonMistakePairs?: { wrong: string; right: string; explanation: string }[];
  ccqs?: { question: string; answer: string }[];
  guidedPractice?: GrammarGuidedPracticeItem[];
}

interface GrammarExample {
  sentence: string;
  source: "text" | "generated";
}

/** One inline practice item for the Lessons tab "Quick Practice" section. */
interface GrammarGuidedPracticeItem {
  prompt: string;
  type: "fill-in" | "transformation" | "choice";
  options?: string[];
  acceptableAnswers: string[];
  explanation: string;
}

/** Shape returned by the on-demand grammar-lesson AI call. */
interface GrammarLessonEnrichment {
  whenToUse: string;
  whenToUseZh: string;
  signalWords: string[];
  forms: { affirmative: string; negative: string; question: string };
  compareWith: { structure: string; difference: string; differenceZh: string; example: string };
  pronunciationTips: string;
  commonMistakePairs: { wrong: string; right: string; explanation: string }[];
  ccqs: { question: string; answer: string }[];
  guidedPractice: GrammarGuidedPracticeItem[];
}

interface GrammarQuizQuestion {
  id: string;
  type: "identify" | "fill-in" | "rewrite" | "error-spot";
  topicId: string;
  topicName: string;
  question: string;
  questionZh?: string;
  options?: string[];
  optionsZh?: string[];
  correctAnswer: string;
  userAnswer?: string;
  explanation: string;
  explanationZh?: string;
  points: number;
  earnedPoints?: number;
}

type GrammarQuizState = "idle" | "in-progress" | "completed";

// ── Grammar Games ────────────────────────────────────────────────────────────

type GrammarGameMode = "practice" | "arcade" | "mastery";
type GrammarGameStatus = "setup" | "playing" | "completed";

/** One sentence challenge for the Word Order Scramble game. */
interface GrammarScrambleChallenge {
  topicId: string;
  sentence: string; // correct full sentence; words shuffled client-side
  hint: string;     // the topic's pattern formula shown as a guide
}

/** One fill-the-gap MCQ challenge for the Grammar Galaxy 3D game. */
interface GrammarGalaxyChallenge {
  topicId: string;
  sentence: string;   // sentence with one gap written as ___ e.g. "She ___ to school every day."
  options: string[];  // exactly 4 options
  correctIndex: number;
  explanation: string;
}

/** One slot-fill challenge for the Grammar Workshop game. */
interface GrammarWorkshopChallenge {
  topicId: string;
  template: string;  // sentence with __[label]__ blanks e.g. "She __[auxiliary]__ finished her work."
  slots: { label: string; answer: string }[];
  wordBank: string[]; // correct answers + distractors, pre-shuffled
  explanation: string;
}

/** One error-repair challenge for the Error Surgery game (AI-generated). */
interface ErrorSurgeryChallenge {
  topicId: string;
  sentence: string;    // sentence containing exactly one grammar error
  errorWord: string;   // the exact erroneous token as it appears in the sentence
  correction: string;  // the correct replacement word/phrase
  distractors: string[]; // 3 plausible but wrong alternatives (AI-generated)
  explanation: string;
}

/** One MCQ question shared by Grammar Roulette and Grammar Duel. */
interface GrammarGameQuestion {
  topicId: string;
  question: string;
  options: string[]; // exactly 4 options
  correctIndex: number;
  explanation: string;
}

type SpellingGameMode = "listen-type" | "scramble" | "fill-blanks" | "mixed";
type SpellingDifficulty = "easy" | "medium" | "hard";

interface SpellingWordChallenge {
  word: string;
  englishDefinition: string;
  chineseDefinition: string;
  shuffledLetters: string[];
  blankedWord: string;
  blankPositions: number[];
  revealedHints: number[];
}

interface SpellingGameResult {
  mode: SpellingGameMode;
  difficulty: SpellingDifficulty;
  score: number;
  maxStreak: number;
  totalWords: number;
  correctWords: number;
  completedAt: number;
}

/** One word's outcome in a session's most recent spelling game (solo or
 *  multiplayer battle) — persisted on reading_sessions.spelling_results so
 *  teachers can drill into a session's spelling score/accuracy from the
 *  Student Data table. `userAnswer` is the raw typed/reconstructed answer
 *  (empty when the word timed out or the record came from a battle, where
 *  only correctness is available client-side); `mode` is the per-word game
 *  mode. Like `vocabularyQuiz`, the array reflects the latest game, while
 *  the score badge shows the best across games. */
interface SpellingResultEntry {
  word: string;
  userAnswer: string;
  correct: boolean;
  mode: SpellingGameMode;
  /** Fill-blanks only: the blanked letter indices the player had to type.
   *  Present only on solo-game entries (battles and pre-v5.52 sessions have
   *  none) — the drill-down dialog uses it to show just the missing letters
   *  instead of the whole word as the correct answer. */
  blankPositions?: number[];
  /** Battles only: marks that the entry came from a multiplayer battle (the
   *  drill-down dialog badges battle records so teachers can tell them apart
   *  from solo games). Absent on solo-game and legacy entries. */
  source?: "battle";
  /** Battles only: 0–1 fraction of the battle's words that belong to this
   *  session's text (stemmed glossary/raw-text matching — see
   *  utils/battleAttribution.ts). Persisted for transparency: an attributed
   *  battle with e.g. 0.6 overlap means 40% of the words came from elsewhere. */
  overlap?: number;
}

/** Which of the six grammar games a result entry came from. Values match the
 *  `reading.grammar.games.<game>.name` i18n key segments. */
type GrammarGameType = "roulette" | "surgery" | "workshop" | "duel" | "scramble" | "galaxy";

/** One round's outcome in a session's most recent grammar game — persisted on
 *  reading_sessions.grammar_results so teachers can drill into a session's
 *  grammar game score/accuracy from the Student Data table. `question` is the
 *  round's prompt (MCQ question, surgery sentence, workshop template, or the
 *  scramble target sentence); `userAnswer` is the player's submitted answer
 *  ("" when the round timed out or — in Duel — the AI answered first);
 *  `correctAnswer` is the expected answer. Like `spellingResults`, the array
 *  reflects the latest game while the score badge shows the best across
 *  games. */
interface GrammarResultEntry {
  game: GrammarGameType;
  question: string;
  userAnswer: string;
  correctAnswer: string;
  correct: boolean;
}

// ── Multiplayer Spelling Battle types ───────────────────────────────────────
// Mirrored in realtime/src/game/types.ts (the realtime package is standalone
// and does not import from src/). Keep both sides in sync.

/** A single word in a battle's word list. Definitions feed the hint system.
 * `blankPositions` / `shuffledLetters` / `perWordMode` are precomputed by the
 * server (authoritative) so every player sees identical blanks/tiles. */
interface BattleWord {
  word: string;
  englishDefinition?: string;
  chineseDefinition?: string;
  syllabification?: string;
  partOfSpeech?: string;
  example?: string;
  /** fill-blanks: letter indices blanked out (sorted ascending). */
  blankPositions?: number[];
  /** scramble: the shuffled letter tiles shown to players. */
  shuffledLetters?: string[];
  /** mixed: the per-word mode assigned to this word. */
  perWordMode?: SpellingGameMode;
}

type WordSourceType = "glossary" | "vocabulary" | "review-list" | "selected";

/**
 * Filter applied when the word source is the host's vocabulary bank.
 * Mirrors the strategies in `VocabularySelectionStrategy` (plus "all"), so the
 * spelling-battle lobby offers the same selection options as the My Vocabulary
 * "Auto Select" panel. Mirrored in realtime/src/game/types.ts — keep in sync.
 */
type VocabularyFilter = "all" | "due" | "hardest" | "newest" | "random" | "weakest";

interface WordSource {
  type: WordSourceType;
  /** glossary: reading_session id; review-list: review_lists id. */
  sourceId?: string;
  /** vocabulary bank only. */
  filter?: VocabularyFilter;
  /** selected: inline word texts chosen by the host (validated against user_vocabulary). */
  words?: string[];
}

interface BattleRoomConfig {
  source: WordSource;
  difficulty: SpellingDifficulty;
  /** Game mode (listen-type / scramble / fill-blanks / mixed). */
  gameMode: SpellingGameMode;
  /** fill-blanks / mixed only: blank out every letter so players spell the
   *  whole word (shown as all underscores). Ignored for other modes. */
  fullBlank?: boolean;
  /** Requested word count; server caps to the number actually available. */
  wordCount: number;
  timed: boolean;
  classBattle: boolean;
}

interface BattlePlayerSummary {
  userId: string;
  name: string | null;
  image: string | null;
  role: UserRole;
  isHost: boolean;
  /** Spectator (host-only today) — excluded from play, scoring and ranking. */
  spectator: boolean;
  /** present = connected; disconnected = within reconnect grace window. */
  status: "present" | "disconnected";
  score: number;
  streak: number;
  correctCount: number;
  finished: boolean;
}

type BattleRoomStatus = "lobby" | "countdown" | "playing" | "finished";

interface BattleRoomState {
  roomCode: string;
  status: BattleRoomStatus;
  config: BattleRoomConfig;
  hostId: string;
  players: BattlePlayerSummary[];
  /** Resolved (capped) word count — may be < config.wordCount. */
  actualWordCount: number;
  classBattle: boolean;
  currentIndex: number;
}

// ── Battle event payloads (mirror realtime/src/game/types.ts) ───────────────

interface BattleCreateRoomPayload {
  config: BattleRoomConfig;
  /** For class battles: the target class id (teacher must own it). */
  targetClassId?: string;
  /** For roster battles: the target assignment-preset id (must be in the requester's school). */
  targetPresetId?: string;
  /**
   * Staff-only: create the room as a host-spectator — the host keeps host
   * controls (start / rematch / source) but is excluded from play. Rejected
   * for students (`spectate_not_allowed`).
   */
  hostAsSpectator?: boolean;
}

interface BattleJoinRoomPayload {
  code: string;
}

interface BattleSetSourcePayload {
  source: WordSource;
  wordCount: number;
}

interface BattlePlayerJoinedPayload {
  player: BattlePlayerSummary;
}

interface BattlePlayerLeftPayload {
  userId: string;
  newHostId: string | null;
}

interface BattleClassBattleAvailablePayload {
  roomCode: string;
  hostName: string | null;
  className: string | null;
  actualWordCount: number;
  difficulty: SpellingDifficulty;
  gameMode: SpellingGameMode;
}

type BattleRoomErrorCode =
  | "room_not_found"
  | "room_full"
  | "room_not_in_lobby"
  | "already_in_room"
  | "not_host"
  | "too_many_rooms"
  | "invalid_source"
  | "not_enough_words"
  | "not_connected"
  | "class_not_allowed"
  | "spectate_not_allowed"
  | "internal_error";

interface BattleRoomErrorPayload {
  /** Stable error code the client can i18n-translate. */
  code: BattleRoomErrorCode;
  message: string;
}

// ── Battle game-loop event payloads (mirror realtime/src/game/types.ts) ─────

interface BattleCountdownPayload {
  n: number;
}

interface BattleWordSubmitPayload {
  index: number;
  answer: string;
  /** Client timestamp — logged but NOT used for scoring (server clock is authoritative). */
  submittedAt: number;
  hintsUsed: number;
}

interface BattleWordStartPayload {
  index: number;
  total: number;
  word: string;
  englishDefinition?: string;
  chineseDefinition?: string;
  syllabification?: string;
  partOfSpeech?: string;
  example?: string;
  durationMs: number;
  startedAt: number;
  timed: boolean;
  /** Actual per-word mode (for "mixed", differs per word). */
  gameMode: SpellingGameMode;
  /** fill-blanks: letter indices blanked out (sorted ascending). */
  blankPositions?: number[];
  /** scramble: the shuffled letter tiles shown to players. */
  shuffledLetters?: string[];
}

interface BattlePlayerProgressPayload {
  userId: string;
  index: number;
  correct: boolean;
  pointsAwarded: number;
  total: number;
  streak: number;
}

interface BattleWordEndResult {
  userId: string;
  correct: boolean;
  pointsAwarded: number;
  total: number;
  streak: number;
  /** false if the player timed out / didn't submit. */
  submitted: boolean;
}

interface BattleWordEndPayload {
  index: number;
  word: string;
  results: BattleWordEndResult[];
}

interface BattleRankingEntry {
  rank: number;
  userId: string;
  name: string | null;
  image: string | null;
  total: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  isHost: boolean;
}

interface BattleLiveRankingPayload {
  ranking: BattleRankingEntry[];
  index: number;
}

interface BattleGameEndPayload {
  finalRanking: BattleRankingEntry[];
  totalWords: number;
}

interface VocabularyQuizQuestion {
  id: string;
  /** `type-blank` is a typed-answer question (empty `options`). */
  type: "word-to-definition" | "definition-to-word" | "fill-blank" | "type-blank";
  question: string;
  options: string[];
  correctAnswer: string;
  userAnswer?: string;
  wordRef: string;
}

/** Structured mind-map data rendered as a left-to-right tree (mirrors the
 *  Chapter 02 landing mockup / NotebookLM style: indigo root, colored
 *  branches, tinted leaves). Persisted as JSON in the `mindMap` string field
 *  of the reading store (and the `mind_map` DB column). Legacy sessions store
 *  Mermaid markdown in the same field; the component detects the format. */
interface MindMapData {
  root: string;
  branches: MindMapBranch[];
}
interface MindMapBranch {
  label: string;
  leaves: string[];
}

interface ReadingSession {
  id: string;
  title: string;
  studentAge: number;
  originalImages?: string[];
  extractedText: string;
  preReading?: PreReadingData | null;
  preReadingGeneratedAt?: number;
  studentPrediction?: string;
  predictionRating?: number | null;
  skillBreakdown?: SkillBreakdown | null;
  collocations?: CollocationChunk[];
  collocationsGeneratedAt?: number;
  summary: string;
  adaptedText: string;
  simplifiedText: string;
  highlightedWords: string[];
  mindMap: string;
  visualizationImage: string;
  readingTest: ReadingTestQuestion[];
  glossary: GlossaryEntry[];
  glossaryRatings?: Record<string, GlossaryRating>;
  testScore?: number;
  testCompleted?: boolean;
  vocabularyQuizScore?: number;
  vocabularyQuiz?: VocabularyQuizQuestion[];
  spellingGameBestScore?: number;
  flashcardReviewDates?: number[];
  summaryGeneratedAt?: number;
  mindMapGeneratedAt?: number;
  visualizationGeneratedAt?: number;
  adaptedTextGeneratedAt?: number;
  simplifiedTextGeneratedAt?: number;
  glossaryGeneratedAt?: number;
  spellingGameCompletedAt?: number;
  vocabQuizCompletedAt?: number;
  readingTestCompletedAt?: number;
  createdAt: number;
  updatedAt: number;
}

interface PartialJson {
  value: JSONValue | undefined;
  state:
    | "undefined-input"
    | "successful-parse"
    | "repaired-parse"
    | "failed-parse";
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  promptContent?: string;
  timestamp: number;
  selectedText?: string;
  images?: string[];
}

type CEFRLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

interface TextDifficultyResult {
  wordCount: number;
  sentenceCount: number;
  syllableCount: number;
  avgSentenceLength: number;
  avgWordLength: number;
  fleschReadingEase: number;
  fleschKincaidGrade: number;
  automatedReadabilityIndex: number;
  colemanLiauIndex: number;
  smogIndex: number;
  cefrLevel: CEFRLevel;
  cefrScore: number;
  cefrDistribution: Record<string, number>;
  analyzedAt: number;
}

// ─── AI reading-text generator ────────────────────────────────────────────────

/** Raw JSON object returned by the model for an AI-generated reading text. */
interface GeneratedReadingText {
  title: string;
  text_type: string;
  cefr_level: CEFRLevel;
  word_count: number;
  estimated_fk_grade: number;
  new_vocabulary: string[];
  body: string[];
}

/**
 * Quality-control metadata for an AI-generated reading text. Persisted to the
 * `generated_text_meta` JSONB column so the "regenerate at level" flow and
 * long-term QC analysis survive reloads.
 */
interface GeneratedTextMeta {
  topic: string;
  description?: string;
  textType: string;
  textTypeLabel: string;
  targetWordCount: number;
  cefrLevel: CEFRLevel;
  ageGeneratedFor: number;
  generatedAt: number;
  actualWordCount?: number;
  estimatedFkGrade?: number;
  newVocabulary?: string[];
}

type UserRole = 'super-admin' | 'admin' | 'teacher' | 'student';

interface SchoolInfo {
  id: string;
  name: string;
  domain: string;
  userCount?: number;
  createdAt: number;
}

interface UserWithRole {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role: UserRole;
  /** First class (legacy compat) */
  classId?: string;
  className?: string;
  /** All classes (multi-class capable) */
  classIds?: string[];
  classNames?: string[];
  schoolId?: string;
  schoolName?: string;
  createdAt?: number;
}

interface SubjectInfo {
  id: string;
  schoolId: string;
  name: string;
  createdAt: number;
}

interface GradeInfo {
  id: string;
  schoolId: string;
  name: string;
  sortOrder: number;
  createdAt: number;
}

interface ClassInfo {
  id: string;
  name: string;
  description?: string;
  teacherId?: string;
  teacherName?: string;
  schoolId?: string;
  schoolName?: string;
  subjectId?: string;
  subjectName?: string;
  subjectSortOrder?: number;
  gradeId?: string;
  gradeName?: string;
  gradeSortOrder?: number;
  studentCount?: number;
  createdAt: number;
}

type AssignmentStatus = 'active' | 'archived';

interface Assignment {
  id: string;
  teacherId: string;
  teacherName?: string;
  title: string;
  description?: string;
  subject?: string;
  sourceSessionId?: string;
  sourceDocTitle?: string;
  dueDate?: string | null;
  status: AssignmentStatus;
  studentCount?: number;
  avgProgress?: number;
  /** Roster-wide count of submissions at 100% progress (teacher-facing). */
  completedCount?: number;
  /**
   * Derived (never persisted): the saved roster/preset name (e.g. "S3A")
   * matched from the school's assignment_presets against the roster's
   * student-id set; when no preset matches, the whole class whose member
   * set contains the roster ("Form/Grade · Subject · Class Name").
   * Undefined when neither matches ("Custom"). Populated on the school
   * oversight lists and — for the /assignments card subtitles and the
   * Excel export — on the teacher/student lists and getAssignment.
   */
  rosterName?: string;
  /**
   * Class ids explicitly picked in the create/edit dialogs (empty for
   * legacy rows and preset rosters). Two classes can share the same
   * students, so the derived rosterName is ambiguous for them — these ids
   * are the authoritative label source (resolved live against the classes
   * table on read).
   */
  classIds?: string[];
  /**
   * Activities students must complete (fixed at creation; empty = legacy
   * behavior where completion is 100% progress). Values from
   * ASSIGNMENT_ACTIVITIES in constants/assignmentActivities.ts.
   */
  requiredActivities?: ('reading-test' | 'vocab-quiz' | 'spelling' | 'grammar-quiz' | 'grammar-game')[];
  /** Only populated for student-side getAssignment (their own submission). */
  testCompleted?: boolean;
  submittedAt?: string | null;
  /** Only populated for cross-school (super-admin) list queries. */
  schoolName?: string;
  /** Only populated for student-side queries (their own working session id). */
  studentSessionId?: string;
  /** Only populated for student-side queries (their cached scores). */
  testScore?: number | null;
  vocabularyQuizScore?: number | null;
  spellingGameBestScore?: number | null;
  spellingGameAccuracy?: number | null;
  grammarQuizScore?: number | null;
  grammarGameBestScore?: number | null;
  grammarGameAccuracy?: number | null;
  createdAt: string;
  updatedAt: string;
}

interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName?: string | null;
  studentEmail?: string | null;
  studentImage?: string | null;
  studentSessionId?: string | null;
  progress: number;
  testScore?: number | null;
  testCompleted: boolean;
  vocabularyQuizScore?: number | null;
  spellingGameBestScore?: number | null;
  spellingGameAccuracy?: number | null;
  grammarQuizScore?: number | null;
  grammarGameBestScore?: number | null;
  grammarGameAccuracy?: number | null;
  lastViewedAt?: string | null;
  submittedAt?: string | null;
  createdAt: string;
}

/**
 * A saved, reusable group of student ids. Shared school-wide — any
 * teacher/admin in the same school can see and use a preset. Only the
 * creator (or an admin/super-admin) can edit or delete it.
 */
interface AssignmentPreset {
  id: string;
  teacherId: string;
  createdByName?: string | null;
  schoolId: string;
  name: string;
  description?: string;
  studentIds: string[];
  studentCount: number;
  createdAt: string;
  updatedAt: string;
}

interface ClassMember {
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  studentImage?: string;
  joinedAt: number;
}

interface StudentSessionData {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  docTitle: string;
  studentAge: number;
  extractedText: string;
  summary?: string;
  testScore?: number;
  testCompleted?: boolean;
  vocabularyQuizScore?: number;
  spellingGameBestScore?: number;
  spellingGameAccuracy?: number;
  glossaryCount: number;
  progress: number;
  createdAt: number;
  updatedAt: number;
}

interface SchoolSubscriptionStatusResponse {
  hasSubscription: boolean;
  schoolName: string | null;
  status: string;
  plan: string | null;
  quantity: number;
  seatsUsed: number;
  currentPeriodEnd: string | null;
  currentPeriodStart: string | null;
  cancelAtPeriodEnd: boolean;
  trialEnd: string | null;
}

// ─── Leaderboard types ────────────────────────────────────────────────────────

type LeaderboardActivityType =
  | "session_create"
  | "test_complete"
  | "quiz_complete"
  | "spelling_complete"
  | "flashcard_review"
  | "mindmap_generate"
  | "adapted_text_generate"
  | "simplified_text_generate"
  | "sentence_analyze"
  | "targeted_practice_complete"
  | "glossary_add"
  | "pre_reading_generate"
  | "collocations_generate"
  | "daily_word_complete";

interface ActivityLogEntry {
  id: string;
  userId: string;
  activityType: LeaderboardActivityType;
  sessionId?: string | null;
  score?: number | null;
  details: {
    cardsReviewed?: number;
    wordCount?: number;
    mode?: string;
    difficulty?: string;
    streak?: number;
  };
  createdAt: number;
}

interface LeaderboardWeeklyStats {
  userId: string;
  weekStartDate: string;
  totalSessions: number;
  readingStreakDays: number;
  avgTestScore: number;
  totalFlashcardReviews: number;
  avgQuizScore: number;
  avgSpellingScore: number;
  totalVocabularyWords: number;
  testsCompleted: number;
  quizzesCompleted: number;
  spellingGamesCompleted: number;
  weeklyScore: number;
  improvementScore: number;
}

// ─── Achievement types ────────────────────────────────────────────────────────

type AchievementType =
  | "sessions_read"
  | "vocabulary_collected"
  | "flashcard_reviews"
  | "mindmaps_generated"
  | "adapted_texts"
  | "simplified_texts"
  | "sentences_analyzed"
  | "tests_completed"
  | "targeted_practices"
  | "spelling_challenges"
  | "vocabulary_quizzes"
  | "grammar_analysis"
  | "grammar_quizzes"
  | "grammar_games"
  | "ai_tutor_questions";

interface AchievementMilestone {
  target: number;
  unlocked: boolean;
  unlockedAt?: number;
}

interface Achievement {
  type: AchievementType;
  currentProgress: number;
  milestones: AchievementMilestone[];
  icon: string;
  color: string;
  name: string;
  description: string;
}

interface UserAchievement {
  id: number;
  userId: string;
  achievementType: AchievementType;
  milestone: number;
  unlockedAt: number;
}

interface AchievementsResponse {
  achievements: Achievement[];
  totalUnlocked: number;
  totalMilestones: number;
}

// ─── Text Repository types ────────────────────────────────────────────────────

type TextVisibility = 'class' | 'school' | 'public';

interface RepositoryText {
  id: string;
  name: string;
  title: string;
  extractedText: string;
  originalImages: string[];
  /** Cached difficulty analysis of extractedText (computed on upload/edit), if available. */
  difficulty: TextDifficultyResult | null;
  schoolId: string | null;
  classId?: string | null;
  visibility: TextVisibility;
  createdBy: string;
  createdByName?: string | null;
  createdAt: number;
  updatedAt: number;
}

// ── Vocabulary Page types ──────────────────────────────────────────────────────

type VocabularyMasteryLevel = 0 | 1 | 2 | 3 | 4 | 5;

type VocabularySelectionStrategy = "due" | "hardest" | "newest" | "random" | "weakest";

type VocabularySource = "own" | "manual" | "teacher" | "student";

type VocabularySourceFilter = "all" | VocabularySource;

interface VocabularyWord {
  id: string;
  word: string;
  syllabification: string;
  partOfSpeech: string;
  englishDefinition: string;
  chineseDefinition: string;
  example: string;
  /** On-demand Traditional Chinese translation of `example` ('' when not translated); persisted in user_vocabulary.example_zh. */
  exampleZh?: string;
  rating: GlossaryRating | null;
  srsCounts: { hard: number; medium: number };
  masteryLevel: VocabularyMasteryLevel;
  reviewCount: number;
  correctCount: number;
  lastReviewedAt: number;
  nextReviewAt: number;
  sourceSessionIds: string[];
  source: VocabularySource;
  entryType?: "word" | "phrase";
  sharedBy: string | null;
  createdAt: number;
  updatedAt: number;
}

interface VocabularyStats {
  /** Words + self-added phrases: the figure dashboards and the leaderboard show. */
  totalVocabulary?: number;
  totalWords: number;
  ownWords: number;
  manualWords: number;
  teacherWords: number;
  studentWords: number;
  dueForReview: number;
  mastered: number;
  newWords: number;
  hard: number;
  medium: number;
  easy: number;
  unrated: number;
}

type VocabularyReviewMode = "flashcard" | "quiz" | "spelling" | "daily-word";

type SRSAction = "again" | "hard" | "good" | "easy";

/**
 * Result of a single word's SRS update after a spelling/quiz/review answer,
 * as surfaced by `onWordResult` callbacks and shown on the result screens
 * ("N words leveled up · next reviews …"). Fields are optional because some
 * callers fire-and-forget without parsing the PATCH response.
 */
interface VocabularySrsOutcome {
  word: string;
  correct: boolean;
  /** New Leitner box level (0-5) after this review, when known. */
  newMastery?: number;
  /** Epoch ms of the next scheduled review, when known. */
  nextReviewAt?: number;
}

interface VocabularyReviewResult {
  word: string;
  correct: boolean;
  masteryBefore: number;
  masteryAfter: number;
  rating?: SRSAction;
  attempts?: number;
}

interface VocabularyRatingCounts {
  again: number;
  hard: number;
  good: number;
  easy: number;
}

interface VocabularyReviewSession {
  id: string;
  mode: VocabularyReviewMode;
  totalWords: number;
  correctCount: number;
  accuracy: number;
  ratingCounts?: VocabularyRatingCounts;
  startedAt: number;
  completedAt: number;
  /** "word" (default) or "phrase" — scopes the review queue. */
  entryType?: "word" | "phrase";
  results?: VocabularyReviewResult[];
}

// ── Review List types ──────────────────────────────────────────────────────

interface ReviewListWord {
  word: string;
  syllabification: string;
  partOfSpeech: string;
  englishDefinition: string;
  chineseDefinition: string;
  example: string;
  entryType?: "word" | "phrase";
}

interface ReviewList {
  id: string;
  name: string;
  words: ReviewListWord[];
  wordCount: number;
  createdBy: string;
  createdByName: string | null;
  createdAt: number;
  updatedAt: number;
}

interface SharedReviewList {
  id: string;
  senderId: string;
  senderName: string;
  reviewListId: string;
  reviewListName: string;
  wordCount: number;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
}

interface RepositoryTextListItem {
  id: string;
  name: string;
  title: string;
  previewText: string;
  /** Cached difficulty analysis (computed on upload/edit), if available. */
  difficulty: TextDifficultyResult | null;
  imageCount: number;
  schoolId: string | null;
  schoolName?: string | null;
  classId?: string | null;
  className?: string | null;
  visibility: TextVisibility;
  createdBy: string;
  createdByName?: string | null;
  createdByRole?: string | null;
  createdAt: number;
  updatedAt: number;
}

// ─── Writing Assessment (essay error correction; independent of reading sessions) ──

/** A resolved error anchored to [start, end) in LanguageCheckEssay.checkedText. */
interface LanguageCheckError {
  id: string;
  start: number;
  end: number;
  /** Exact substring of checkedText at [start, end). */
  original: string;
  /** Suggested replacement; "" means delete. */
  correction: string;
  /** One of LANGUAGE_CHECK_CATEGORIES (src/constants/languageCheck.ts). */
  category: string;
  explanation: string;
  explanationZh: string;
  /**
   * Other drop-in phrasings for `original` (expression-tier suggestions).
   * Absent on essays checked before this field existed — treat as [].
   */
  alternatives?: string[];
}

type LanguageCheckEssayTypeId = "dse-part-a" | "dse-part-b" | "js-writing" | "tsa-writing";

/** The writing task an essay answers (entered once, saved in the Topic Library). */
interface LanguageCheckTopicSummary {
  id: string;
  title: string;
  topic: string;
  essayType: LanguageCheckEssayTypeId;
  /** A question image is saved (the image itself is only on the full topic). */
  hasQuestionImage: boolean;
  /** Suggested length in words; 0 = the default for the essay type. */
  suggestedWords: number;
  /**
   * Creator of the topic. They can always edit/delete it; admins and
   * super-admins can edit/delete any topic their library shows.
   */
  userId: string;
  /** Class the topic was created for (null = personal to the creator). */
  classId: string | null;
  /** Display label of the assigned class ("S5 · English · Gp1"). */
  className: string | null;
  /** Creator's name — only filled for topics created by someone else. */
  creatorName: string | null;
  createdAt: number;
  updatedAt: number;
}

interface LanguageCheckTopic extends LanguageCheckTopicSummary {
  /** Downscaled JPEG data URL of the question paper; "" = none. */
  questionImage: string;
}

/** Writing-task context handed to the check / assessment prompts. */
interface LanguageCheckTask {
  title?: string;
  topic?: string;
  essayType?: LanguageCheckEssayTypeId | "";
  /** Question image data URL, when one was uploaded. */
  questionImage?: string;
  /** Suggested length in words (0/absent = default for the essay type). */
  suggestedWords?: number;
}

interface LanguageCheckEssaySummary {
  id: string;
  title: string;
  status: "draft" | "transcribed" | "checked";
  pageCount: number;
  errorCount: number;
  /** Saved AI Writing Assessment overall (0-21 = Content+Language+Organization sum); null = not assessed. */
  overall: number | null;
  /** Words in the transcript (0 while there is no text yet). */
  wordCount: number;
  /**
   * The essay's owner (the learner it belongs to). For teacher-uploaded
   * essays this is the student, not the uploader — the uploader is not on
   * the wire (students must see the essay exactly as if they uploaded it).
   */
  ownerId: string;
  /** Owner display name ("" if the user row is gone). */
  ownerName: string;
  createdAt: number;
  updatedAt: number;
}

interface LanguageCheckCriterionFeedback {
  score: number;
  /** Sub-scores keyed by dimension; absent on older assessments. */
  scores?: Record<string, number>;
  strengths: { en: string; zh: string }[];
  weaknesses: { en: string; zh: string }[];
}

interface LanguageCheckAssessment {
  /** Sum of the Content, Language and Organization scores (0-21); legacy: the Language score alone (0-7). */
  overall: number;
  /** Language (L) score; absent on legacy assessments (use `overall`). */
  languageScore?: number;
  /** Language block (top level for backward compatibility); absent for the JS scheme (no sub-scores). */
  scores?: Record<string, number>;
  strengths: { en: string; zh: string }[];
  weaknesses: { en: string; zh: string }[];
  /** Absent on legacy (Language-only) assessments. */
  content?: LanguageCheckCriterionFeedback;
  organization?: LanguageCheckCriterionFeedback;
  /** Marking scheme used; absent = HKDSE (older assessments). */
  scheme?: "hkdse" | "js" | "tsa";
  /** JS scheme only (0-3). */
  features?: LanguageCheckCriterionFeedback;
  assessedAt: number;
  model: string;
}

/** Saved AI enhanced essays: a light polish and a heavy HKDSE 5** rewrite. */
interface LanguageCheckEnhanced {
  light: string;
  heavy: string;
  generatedAt: number;
  model: string;
  /** "Useful language" notes per version; absent until requested. */
  highlights?: { light?: UsefulLanguageItem[]; heavy?: UsefulLanguageItem[] };
}

/** One highlighted word, phrase, sentence pattern or grammar structure. */
interface UsefulLanguageItem {
  category: "vocabulary" | "expression" | "pattern" | "grammar";
  phrase: string;
  headword: string;
  /** Syllables of the headword with · and a capitalised stressed syllable. */
  syllabification: string;
  partOfSpeech: string;
  meaning: string;
  meaningZh: string;
  tip: string;
  tipZh: string;
  pattern: string;
  example: string;
  /** Traditional Chinese translation of `example` (absent on older highlights). */
  exampleZh?: string;
}

interface LanguageCheckEssay {
  id: string;
  title: string;
  /** Downscaled JPEG data URLs (one per scanned page). */
  images: string[];
  transcript: string;
  status: "draft" | "transcribed" | "checked";
  /** Snapshot of the text that was checked — offsets in corrections refer to it. */
  checkedText: string;
  corrections: LanguageCheckError[];
  ocrModel: string;
  checkModel: string;
  /** Errors the model reported that could not be anchored in the text. */
  droppedCount: number;
  /** Saved AI Language (L) assessment; null = never assessed. */
  assessment: LanguageCheckAssessment | null;
  /** Saved enhanced essays; null/absent = never generated. */
  enhanced?: LanguageCheckEnhanced | null;
  /** Writing-task snapshot taken from the Topic Library at upload ("" on older essays). */
  topic: string;
  essayType: LanguageCheckEssayTypeId | "";
  questionImage: string;
  /** Suggested length snapshot (0 = default for the essay type). */
  suggestedWords?: number;
  /** Owner (learner) of the essay — equals the caller for self-uploads. */
  ownerId: string;
  /** Owner display name ("" if the user row is gone). */
  ownerName: string;
  /**
   * Owner email ("" if the user row is gone). Optional: essays read before
   * this field existed don't carry it — treat as "".
   */
  ownerEmail?: string;
  /**
   * Owner class name(s), comma-joined ("" when the learner is in no class).
   * Optional for the same reason as `ownerEmail`.
   */
  ownerClassName?: string;
  createdAt: number;
  updatedAt: number;
}

// ─── Staff essay log (teachers / admins / super-admins) ──────────────────────

/** Student/user summary for the staff essay-log filter dropdown. */
interface LanguageCheckStaffUser {
  id: string;
  name: string;
  email: string;
}

/** Scope-wide totals for the staff essay log. */
interface LanguageCheckStaffStats {
  total: number;
  students: number;
  /** Distinct writing topics the in-scope essays were written on. */
  topics: number;
  /** Mean saved overall score over the assessed essays; null = none assessed. */
  avgOverall: number | null;
}

/** Writing-topic option for the staff essay-log topic filter. */
interface LanguageCheckStaffTopic {
  id: string;
  title: string;
}

/** One row of the staff essay log (lightweight; no scans, transcript or corrections). */
interface LanguageCheckStaffRow {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  title: string;
  status: "draft" | "transcribed" | "checked";
  /** Topic Library link (snapshot id from upload, or a later staff re-link). */
  topicId: string | null;
  /** LIVE library title for that link — a set id with a null title means the
   *  topic was deleted (the essay keeps its snapshot but drops out of the
   *  topic filter until staff re-link it). */
  topicTitle: string | null;
  pageCount: number;
  errorCount: number;
  /** Saved AI Writing Assessment overall (0-21 = Content+Language+Organization sum); null = not assessed. */
  overall: number | null;
  /** Words in the transcript (0 while there is no text yet). */
  wordCount: number;
  createdAt: number;
  updatedAt: number;
}

/** Read-only staff view of one essay. Scans (images) are never included. */
interface LanguageCheckStaffDetail extends LanguageCheckStaffRow {
  topic: string;
  essayType: LanguageCheckEssayTypeId | "";
  questionImage: string;
  suggestedWords?: number;
  transcript: string;
  checkedText: string;
  corrections: LanguageCheckError[];
  ocrModel: string;
  checkModel: string;
  droppedCount: number;
  assessment: LanguageCheckAssessment | null;
  enhanced?: LanguageCheckEnhanced | null;
}

// ─── Topic reports (staff, /writing-assessment?view=students&tab=reports) ────

/** Per-criterion class averages (1 dp); null = nobody assessed on it. */
interface LanguageCheckCriterionAverages {
  content: number | null;
  language: number | null;
  organization: number | null;
  features: number | null;
  overall: number | null;
}

/** One saved writing topic with its class completion + average score. */
interface LanguageCheckTopicReportCard {
  id: string;
  title: string;
  essayType: LanguageCheckEssayTypeId;
  classId: string | null;
  /** Display label of the class ("S5 · English · Gp1"); null = no class. */
  className: string | null;
  creatorName: string | null;
  /** Non-banned students in the class; null when the topic has no class. */
  studentCount: number | null;
  /**
   * Checked essay ROWS on the topic — every in-scope checked essay, retakes
   * included (mirrors the Student essays tab filtered to topic + checked).
   */
  checkedCount: number;
  /**
   * Distinct students counted toward class completion: topic's class members
   * with a checked essay (all distinct students when the topic has no class).
   */
  doneStudents: number;
  /** Of those students, ones with a saved AI assessment (latest checked essay). */
  assessedCount: number;
  avgOverall: number | null;
  /** Marks available in the topic's marking scheme. */
  overallMax: number;
  createdAt: number;
  updatedAt: number;
}

/** One student on a topic report (latest essay on the topic). */
interface LanguageCheckTopicReportStudent {
  essayId: string;
  userId: string;
  name: string;
  email: string;
  status: "draft" | "transcribed" | "checked";
  wordCount: number;
  errorCount: number;
  content: number | null;
  language: number | null;
  organization: number | null;
  features: number | null;
  overall: number | null;
  updatedAt: number;
}

/** A class member without a checked essay on the topic. */
interface LanguageCheckTopicReportPending {
  userId: string;
  name: string;
  email: string;
  /** Latest essay on the topic, when one exists (draft / transcribed). */
  essayId: string | null;
  status: "none" | "draft" | "transcribed";
}

interface LanguageCheckTopicReport {
  topic: {
    id: string;
    title: string;
    topic: string;
    essayType: LanguageCheckEssayTypeId;
    hasQuestionImage: boolean;
    classId: string | null;
    className: string | null;
    creatorName: string | null;
    createdAt: number;
  };
  /** Marks per criterion for the topic's marking scheme. */
  max: { content: number; language: number; organization: number; features: number; overall: number };
  studentCount: number | null;
  /** Checked essay rows on the topic (every in-scope checked essay, retakes included). */
  checkedCount: number;
  /** Distinct students of the topic's class with a checked essay (roster numerator). */
  doneStudents: number;
  assessedCount: number;
  averages: LanguageCheckCriterionAverages;
  avgWords: number | null;
  avgErrors: number | null;
  highest: number | null;
  lowest: number | null;
  /** Assessed students per overall-score band (<20%, 20–39%, 40–59%, 60–79%, 80%+). */
  distribution: [number, number, number, number, number];
  /** Most frequent error categories across the checked essays. */
  commonErrors: { category: string; count: number }[];
  students: LanguageCheckTopicReportStudent[];
  pending: LanguageCheckTopicReportPending[];
  /**
   * May the viewer delete the topic (and so this report)? Mirrors the Topic
   * Library delete rule; set by the report route, never by the lib.
   */
  canDelete?: boolean;
}

// ─── AI assessment report for a writing topic (staff) ────────────────────────

type LanguageCheckAiCriterionKey = "content" | "language" | "organization" | "features";

/** Real corrections gathered across the class (anonymous) for one category. */
interface LanguageCheckAiCategoryEvidence {
  category: string;
  expression: boolean;
  /** Total corrections of this category over the analysed essays. */
  count: number;
  /** Distinct students (latest essay) with at least one. */
  students: number;
  examples: {
    /** Surrounding sentence text before/after `original` (absent on reports saved earlier). */
    before?: string;
    after?: string;
    original: string;
    correction: string;
    explanation: string;
    explanationZh: string;
  }[];
}

/** What the AI sees: aggregated, anonymous evidence from the class's latest checked essays. */
interface LanguageCheckAiEvidence {
  studentsAnalysed: number;
  categories: LanguageCheckAiCategoryEvidence[];
  notes: Record<LanguageCheckAiCriterionKey, { strengths: string[]; weaknesses: string[] }>;
}

interface LanguageCheckAiInsights {
  headline: string;
  summary: string;
  criteria: {
    key: LanguageCheckAiCriterionKey;
    level: "strength" | "developing" | "priority";
    finding: string;
    nextStep: string;
  }[];
  strengths: { title: string; detail: string }[];
  mistakes: { category: string; title: string; rule: string; tip: string }[];
  priorities: { title: string; why: string; activity: string; minutes: number }[];
  quickTips: string[];
}

/** Saved report: a snapshot, so charts and AI text always describe the same data. */
interface LanguageCheckAiReport {
  version: 1;
  generatedAt: number;
  model: string;
  /** Checked essay rows the report was generated from. */
  essayCount: number;
  base: LanguageCheckTopicReport;
  categories: LanguageCheckAiCategoryEvidence[];
  insights: LanguageCheckAiInsights;
}
