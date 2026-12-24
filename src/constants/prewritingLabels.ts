/**
 * Fixed wording printed ON the pre-writing worksheet. It is document content,
 * not UI: the worksheet is always in English, with Traditional Chinese glosses
 * switched on per worksheet, whatever language the teacher's app is in. Shared
 * by the on-screen preview and the Word export.
 */
export interface PrewritingLabel {
  en: string;
  zh: string;
}

export const PREWRITING_LABELS = {
  docTitle: { en: "Pre-writing Worksheet", zh: "寫作前工作紙" },
  teacherVersion: { en: "Teacher's version", zh: "教師版" },
  name: { en: "Name", zh: "姓名" },
  class: { en: "Class", zh: "班別" },
  date: { en: "Date", zh: "日期" },
  task: { en: "Your writing task", zh: "寫作題目" },
  words: { en: "words", zh: "字" },
  seeImage: {
    en: "Look at the question paper too. It has pictures or extra information.",
    zh: "請同時參閱題目紙上的圖片或資料。",
  },

  pat: { en: "Purpose, audience and tone", zh: "目的、對象及語氣" },
  patHint: {
    en: "Read the task carefully. Then answer the questions.",
    zh: "細閱題目，然後回答問題。",
  },
  purpose: { en: "Purpose", zh: "目的" },
  audience: { en: "Audience", zh: "對象" },
  tone: { en: "Tone", zh: "語氣" },
  tickOne: { en: "Tick (✓) ONE box.", zh: "選一項，加 ✓。" },
  tickMany: { en: "Tick (✓) the suitable box(es).", zh: "在適當的方格加 ✓。" },
  reminders: { en: "Remember when you write", zh: "寫作時記住" },

  structure: { en: "Know the text type", zh: "認識文體" },
  labelHint: {
    en: "Read the model text. Label each part with words from the box.",
    zh: "閱讀範文，用方框內的詞語標示每個部分。",
  },
  wordBox: { en: "Word box", zh: "詞語庫" },
  features: { en: "Language features", zh: "語言特色" },
  featuresHint: {
    en: "Find examples of these language features in the model text. The first one is highlighted for you.",
    zh: "在範文中找出以下語言特色的例子。第一項已為你標示。",
  },
  featureItem: { en: "Language item", zh: "語言項目" },
  featureUse: { en: "We use it ...", zh: "用途" },
  featureExamples: { en: "Examples from the text", zh: "文中例子" },

  language: { en: "Useful language", zh: "實用語言" },
  vocabulary: { en: "Vocabulary and expressions", zh: "詞彙及用語" },
  vocabularyHint: {
    en: "Circle the words you want to use. Add your own words, too.",
    zh: "圈出你想用的詞語，並加上自己的詞語。",
  },
  myWords: { en: "My own words", zh: "我的詞語" },
  practice: { en: "Quick practice", zh: "小練習" },
  practiceHint: {
    en: "Complete the sentences with words from the boxes above.",
    zh: "用以上方框內的詞語完成句子。",
  },
  patterns: { en: "Language patterns", zh: "句式" },
  yourTurn: { en: "Your turn", zh: "試試看" },
  phrases: { en: "Phrases for each part", zh: "各部分常用語句" },

  ideas: { en: "Brainstorm ideas", zh: "構思內容" },
  ideasHint: {
    en: "Write notes, not full sentences. You do not need to fill in everything.",
    zh: "只需寫下重點，不用寫完整句子，亦不必全部填滿。",
  },
  eg: { en: "e.g.", zh: "例如" },

  sampleNotes: { en: "Suggested notes", zh: "建議筆記" },
  samplePlan: { en: "Suggested plan", zh: "建議大綱" },
  sampleDraft: { en: "Sample draft", zh: "範文初稿" },
  frameAnswer: { en: "Suggested answer", zh: "建議答案" },

  plan: { en: "Plan your writing", zh: "寫作大綱" },
  planHint: {
    en: "Choose your best ideas. Use the questions on the right to plan each part.",
    zh: "選出最好的意念，利用右邊的問題計劃每個部分。",
  },
  draft: { en: "Write your draft", zh: "撰寫初稿" },
  draftHint: {
    en: "Use your plan and the useful language to write your draft.",
    zh: "運用你的大綱及實用語言撰寫初稿。",
  },
  tips: { en: "Writing tips", zh: "寫作提示" },
  checklist: { en: "Check your draft", zh: "檢查初稿" },
} as const satisfies Record<string, PrewritingLabel>;

/** Accent per section, and the highlight per language feature (hex without #). */
export const PREWRITING_COLORS = {
  pat: { main: "BE185D", soft: "FDF2F8", line: "F9A8D4" },
  structure: { main: "1D4ED8", soft: "EFF6FF", line: "93C5FD" },
  language: { main: "6D28D9", soft: "F5F3FF", line: "C4B5FD" },
  ideas: { main: "C2410C", soft: "FFF7ED", line: "FDBA74" },
  plan: { main: "047857", soft: "ECFDF5", line: "6EE7B7" },
} as const;

export const PREWRITING_PAT_COLORS = {
  purpose: { main: "BE123C", soft: "FFF1F2" },
  audience: { main: "4338CA", soft: "EEF2FF" },
  tone: { main: "0F766E", soft: "F0FDFA" },
} as const;

/** Tints cycled through cards inside a section. */
export const PREWRITING_CARD_COLORS = [
  { main: "BE123C", soft: "FFF1F2" },
  { main: "4D7C0F", soft: "F7FEE7" },
  { main: "0E7490", soft: "ECFEFF" },
  { main: "B45309", soft: "FFFBEB" },
  { main: "7E22CE", soft: "FAF5FF" },
  { main: "1D4ED8", soft: "EFF6FF" },
] as const;

export const PREWRITING_HIGHLIGHTS = ["FEF08A", "BBF7D0", "BFDBFE", "FBCFE8", "FED7AA", "DDD6FE"] as const;

/** Answers in the teacher's version. */
export const PREWRITING_ANSWER_COLOR = "DC2626";
