import i18next from "i18next";
import {
  LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE,
  LANGUAGE_CHECK_ILLEGIBLE_MARKER,
  LEARN_CATEGORY_FOCUS,
  LEARN_CATEGORY_TYPES,
  isExpressionCategory,
  type LanguageCheckCategory,
  type LearnExerciseType,
} from "@/constants/languageCheck";
import { lengthNotice } from "@/utils/languageCheckLength";
import type { LearnErrorSample } from "@/utils/languageCheckLearn";

export const systemInstruction = `You are an expert English reading teacher for Hong Kong primary and secondary school students. Today is {now}. Follow these instructions:

- Adapt your language and explanations to be appropriate for the student's age.
- Use clear, simple English that students can understand.
- When providing Chinese translations, use Traditional Chinese (繁體中文).
- Be encouraging and supportive in your explanations.`;

export const outputGuidelinesPrompt = `<OutputGuidelines>

## Typographical rules

Follow these rules to organize your output:

- **Title:** Use \`#\` to create article title.
- **Headings:** Use \`##\` through \`######\` to create headings of different levels.
- **Paragraphs:** Use blank lines to separate paragraphs.
- **Bold emphasis (required):** Use asterisks to highlight **important** content from the rest of the text.
- **Links:** Use \`[link text](URL)\` to insert links.
- **Lists:**
    - **Unordered lists:** Use \`*\`, \`-\`, or \`+\` followed by a space.
    - **Ordered lists:** Use \`1.\`, \`2.\`, etc., and a period.
* **Code:**
    - **Inline code:** Enclose it in backticks (\` \`).
    - **Code blocks:** Enclose it in triple backticks (\`\`\` \`\`\`), optionally in a language.
- **Quotes:** Use the \`>\` symbol.
- **Horizontal rule:** Use \`---\`, \`***\` or \`___\`.
- **Table**: Use basic GFM table syntax.
</OutputGuidelines>`;

export function extractTextFromImagePrompt() {
  return `Extract all text from this image.

**Instructions:**
- Preserve the original title exactly.
- Preserve the original paragraph structure and formatting exactly.
- **Remove all line numbers (e.g., 1, 5, 10) alongside the left margin** - do not include them in the extracted text.
- **Preserve the original paragraph numbers (e.g., [1], [2], [3]) as is** - do not remove them.
- If the text is unclear, make your best guess.
- Do not add any commentary or explanations.
- Respond with ONLY the extracted text.`;
}

export function generateSummaryPrompt(age: number, text: string, useChinese: boolean = false) {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  
  const levelGuidance = age <= 11 ? `
**For Primary Students (ages 8-11):**
- Use very simple sentences (8-12 words max per sentence)
- Include 1-2 relevant emojis per bullet point
- Use friendly words like "story," "character," "happened"
- Connect to things students know (school, family, friends, daily life)
- Make it feel like telling a friend about something interesting
- Keep vocabulary very basic - avoid difficult words
` : age <= 15 ? `
**For Junior Secondary Students (ages 12-15):**
- Use clear, direct sentences (10-15 words average)
- Include 1 emoji per bullet point
- Focus on main themes, events, and character actions
- Be concise but capture important details
- Use moderate vocabulary with simple explanations when needed
` : `
**For Senior Secondary/DSE Students (ages 16-18):**
- Use sophisticated but clear language
- Include minimal emojis (1-2 total, optional)
- Focus on themes, arguments, perspectives, and deeper insights
- Capture nuance and complexity
- Use academic vocabulary appropriately
`;

  return `You are helping a ${age}-year-old Hong Kong ${schoolLevel} student understand a text. Create an engaging, accessible summary with a clear structure.

<text>
${text}
</text>

**REQUIRED STRUCTURE - Follow this exact format:**

## 🎯 TL;DR
[Write ONE super simple sentence (10-15 words max) that captures the MAIN idea. This is for students who find reading difficult. Make it the simplest possible explanation.]

## 📝 Main Points
[3-5 bullet points with emojis. Each bullet should be ONE clear sentence.]

• [emoji] [First main point]
• [emoji] [Second main point]
• [emoji] [Third main point]
• [emoji] [Fourth main point - if needed]
• [emoji] [Fifth main point - if needed]

${levelGuidance}

**CRITICAL FORMATTING RULES:**
- Use exactly the markdown headers (##) as shown above
- Use bullet points (•) for all lists - NOT dashes or asterisks
- Add relevant emojis: 📖🎯📝⭐💭🌟📌🏠👥❤️🎓🌍🎭💪🏆🌈
- **Bold** key terms inline using double asterisks
- ${useChinese ? "Write ALL summary content in Traditional Chinese (繁體中文)." : "Keep the same language as the original text for the main content"}
- Make sure TL;DR is truly the simplest possible summary

**Respond with ONLY the formatted summary, no introduction or additional text.**`;
}

/** Translation-only "regeneration" for the summary: the existing Markdown
 *  summary is translated verbatim (same structure, bullets, emojis, bold
 *  terms) instead of being re-summarized from the source text. */
export function translateSummaryPrompt(summary: string, useChinese: boolean = false) {
  const languageInstruction = useChinese
    ? "Translate the summary content into Traditional Chinese (繁體中文)."
    : "Translate the summary content into English.";
  return `Translate this reading summary for a Hong Kong student.

<summary>
${summary}
</summary>

**CRITICAL RULES:**
1. ${languageInstruction}
2. This is a TRANSLATION task, NOT a regeneration. Do NOT add, remove, merge, reorder, or rephrase any points.
3. Preserve the Markdown structure EXACTLY: the same \`##\` headers (e.g. "## 🎯 TL;DR", "## 📝 Main Points") with the same emojis, the same number of bullet points (•) in the same order, and the same **bold** key terms (translated).
4. Keep the same emojis in the same positions.
5. Keep the translated reading level simple and student-friendly.
6. Respond with ONLY the translated summary, no introduction or additional text.`;
}

export function adaptTextPrompt(age: number, text: string) {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  return `You are adapting an English text for a ${age}-year-old Hong Kong ${schoolLevel} student.

<original-text>
${text}
</original-text>

Rewrite this text to match the student's English level.

**CRITICAL REQUIREMENTS:**
- **Preserve the exact same title.**
- **Preserve any subtitles, headings, and subheadings exactly as they appear** - same wording, same order, same Markdown heading levels (\`#\`, \`##\`, etc.).
- **Preserve the exact same section and paragraph structure** - same number of sections and paragraphs in the same order, with the same breaks between them.
- **Do not merge, split, or rearrange sections or paragraphs.**
- **Preserve any paragraph numbers in square brackets (e.g., [1], [2], [3]) exactly as they appear at the start of each paragraph** - do not remove, renumber, or alter them.
- Simplify complex vocabulary to age-appropriate words.
- Break long sentences into shorter, clearer ones.
- Keep the same meaning and key information.
- Use the same language as the original text.

**Respond with ONLY the adapted text, maintaining the original heading, section, and paragraph structure.**`;
}

export function simplifyTextPrompt(age: number, text: string) {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  return `You are simplifying a text even further for a ${age}-year-old Hong Kong ${schoolLevel} student who needs extra help understanding. The text may have already been simplified before.

<text>
${text}
</text>

Make this text even simpler while preserving its core meaning.

**CRITICAL REQUIREMENTS:**
- **Preserve the exact same title.**
- **Preserve any subtitles, headings, and subheadings exactly as they appear** - same wording, same order, same Markdown heading levels (\`#\`, \`##\`, etc.).
- **Preserve the exact same section and paragraph structure** - same number of sections and paragraphs in the same order, with the same breaks between them.
- **Do not merge, split, or rearrange sections or paragraphs.**
- **Preserve any paragraph numbers in square brackets (e.g., [1], [2], [3]) exactly as they appear at the start of each paragraph** - do not remove, renumber, or alter them.
- Use the simplest possible vocabulary (basic English words).
- Make sentences very short and clear (6-10 words max per sentence).
- Replace difficult words with easier synonyms.
- Add brief explanations in parentheses for any remaining complex concepts and vocabulary.
- Use simple sentence structures (subject-verb-object).
- Keep the same meaning but make it extremely easy to read.

  **Respond with ONLY the simplified text, maintaining the original heading, section, and paragraph structure.**`;
}

export function extractTitleFromTextPrompt(text: string): string {
  return `Read the text below and identify its ACTUAL title — the real title the author or publisher gave the passage, exactly as it appears in the text itself.

Return ONLY the title text and nothing else (no explanation, no quotation marks, no trailing period that is not part of the title). If there is no real title, return an empty string.

Strict rules:
- Labels and identifiers are NOT titles. NEVER return any of these as the title: "Part A", "Part B", "Part 1", "Text 1", "Text 2", "Reading Passage 1", "Passage A", "Section A", "Section 1", "Paper 1", "Question 1", or any similar Part/Text/Section/Passage/Paper/Question label — even if it appears at the very top of the text.
- Do NOT return the author's name, a date, a page number, a rubric, or reading instructions.
- Do NOT invent, paraphrase, summarize, or generate a title. Only return a title that literally appears in the text.
- If the text begins with a real title as its heading (a short, title-like line at or near the top that is NOT one of the labels listed above), return that heading exactly as written.
- If the text has NO real title (only labels like "Text 1", or it goes straight into body content with no heading), return an empty string.

<text>
${text}
</text>`;
}

export function generatePreReadingPrompt(age: number, text: string, title?: string): string {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  const titleLine = title ? `\nThe text's title is: "${title}"` : "";
  return `You are preparing a ${age}-year-old Hong Kong ${schoolLevel} student to read an English text. The student has NOT read the text yet. Generate pre-reading scaffolding that activates prior knowledge, sets a purpose for reading, pre-teaches the few words that would otherwise BLOCK comprehension, and supplies essential background — WITHOUT revealing the text's content, events, argument, or conclusions.

<text>
${text}
</text>${titleLine}

**YOUR TASK — produce this exact JSON shape (and NOTHING else):**
{
  "activationPrompts": ["...", "..."],
  "activationPromptZh": ["...", "..."],
  "predictionPrompt": "...",
  "purpose": "...",
  "purposeZh": "...",
  "preTeachWords": [
    {"word":"...","syllabification":"...","partOfSpeech":"...","englishDefinition":"...","chineseDefinition":"..."}
  ],
  "backgroundNote": "...",
  "backgroundNoteZh": "..."
}

**FIELD RULES:**
- "activationPrompts": 2-3 short questions (in English) that connect the TOPIC to the student's own life or existing knowledge. Do NOT ask about the text's specific content or outcome.
- "activationPromptZh": optional Traditional Chinese (繁體中文) one-line hook per English prompt, to help weaker students engage. May be omitted entirely if the English is simple enough.
- "predictionPrompt": ONE question that invites the student to GUESS what the text will be about, based on what they can SKIM (the title and the first/last paragraphs) — never reveal the answer. Prediction is a skimming skill, so the prompt must NOT ask the student to guess from the title alone.
- "purpose": ONE sentence starting "Read to find out..." that gives the student a clear reason to read.
- "purposeZh": optional Traditional Chinese (繁體中文) translation of "purpose", to help weaker students engage. May be omitted entirely if the English is simple enough.
- "preTeachWords": 5-8 words/phrases whose meaning is essential to understanding the text (the ~90-95% coverage principle). For each: a concise English definition a ${age}-year-old can grasp, the part of speech, and a Traditional Chinese (繁體中文) gloss in "chineseDefinition". Include syllabification (use · between syllables, uppercase the stressed syllable, e.g. "im·POR·tant"). Do NOT include trivial words the student already knows.
- "backgroundNote": 1-2 sentences on cultural/contextual knowledge the text ASSUMES but a Hong Kong student may lack (e.g. a holiday, an institution, a historical event). If none is needed, return an empty string.
- "backgroundNoteZh": optional Traditional Chinese (繁體中文) translation of "backgroundNote". If "backgroundNote" is empty, omit this field.

**CRITICAL:** Do not state the text's main idea, summary, findings, plot, or conclusion anywhere. The student must discover those by reading. Respond with ONLY the JSON object, no markdown fences.`;
}

export function generateCollocationsPrompt(age: number, text: string, glossaryWords: string[]): string {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  const knownList = glossaryWords.length > 0
    ? `\nWords already covered in the glossary (do NOT repeat these as single words): ${glossaryWords.slice(0, 40).join(", ")}`
    : "";
  return `You are a language teacher analyzing an English text for ${age}-year-old Hong Kong ${schoolLevel} students. Hong Kong learners make many collocation errors due to L1 (Cantonese/Chinese) transfer — roughly half of their phrase-level mistakes come from translating word-for-word from Chinese. Extract the most useful multi-word chunks and collocations from the text.

<text>
${text}
</text>${knownList}

**YOUR TASK — produce a JSON array of objects with this exact shape (and NOTHING else):**
[
  {
    "chunk": "take into account",
    "syllabification": "take in·to ac·COUNT",
    "pattern": "V + N (idiomatic)",
    "meaning": "to consider something when judging a situation",
    "meaningZh": "考慮；把……計算在內",
    "contrastNote": "廣東話學習者常直接把「考慮」逐字翻譯；英文必須用完整短語 'take into account'，而不是 'consider into'。",
    "example": "We must take the cost into account.",
    "exampleZh": "我們必須把成本考慮在內。"
  }
]

**EXTRACTION RULES:**
- Extract 6-12 high-value chunks: phrasal verbs, delexicalized-verb collocations (take/make/have/do + noun), adjective+noun pairs, prepositional phrases, idioms, and fixed expressions that appear in (or are relevant to) the text.
- "syllabification": the chunk with each word split into syllables using "·" between syllables and the stressed syllable uppercased. Separate words with spaces (e.g. "take into account" → "take in·to ac·COUNT", "make up your mind" → "make UP your MIND"). Monosyllabic words stay as-is. If the chunk has no single clearly stressed syllable, uppercase the primary-stressed syllable of the most prominent word.
- "pattern": a short label (e.g. "Phrasal verb", "V+N", "Adj+N", "Prepositional phrase", "Idiom", "Fixed expression").
- "meaning": concise English meaning a ${age}-year-old can grasp.
- "meaningZh": Traditional Chinese (繁體中文) gloss.
- "contrastNote": FOR CHUNKS WITH A KNOWN CANTONESE-L1 TRANSFER PITFALL, write a short note in Traditional Chinese (繁體中文, standard written form — NOT Cantonese colloquial) explaining how a Chinese-speaking learner typically gets it wrong (e.g. wrong preposition, word-for-word translation, missing article). Keep the English chunk itself (and any wrong forms) in English inside the note. This is the KEY value of this feature — include it whenever a transfer error is common. If the chunk has no notable transfer issue, omit "contrastNote".
- "example": one example sentence (preferably from the text if present, otherwise generated and natural).
- "exampleZh": Traditional Chinese (繁體中文) translation of the "example" sentence.

**CRITICAL:**
- Focus on chunks, NOT single words already in the glossary.
- Respond with ONLY the JSON array, no markdown fences.`;
}

export function generateMindMapPrompt(age: number, text: string, useChinese: boolean = false) {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  const languageInstruction = useChinese 
    ? "Use Traditional Chinese (繁體中文) for ALL text in the mind map." 
    : "Use English for ALL text in the mind map.";
  return `Create a mind map for this text to help a ${age}-year-old Hong Kong ${schoolLevel} student visualize and connect the main ideas.

<text>
${text}
</text>

Return ONLY a JSON object (no markdown fences, no commentary) with this exact shape:

{
  "root": "The central topic of the text",
  "branches": [
    {
      "label": "First key theme or section",
      "leaves": ["supporting point 1", "supporting point 2", "supporting point 3"]
    },
    {
      "label": "Second key theme or section",
      "leaves": ["supporting point 1", "supporting point 2"]
    }
  ]
}

**Requirements:**
1. \`root\` is one concise phrase naming the central topic (max 6 words).
2. Include 3-5 entries in \`branches\`, one per key theme or section of the text.
3. Each branch's \`leaves\` array holds 2-4 short supporting points (max 6 words each).
4. Keep every node concise and specific to THIS text.
5. ${languageInstruction}
6. Output ONLY the JSON object. Do not wrap it in markdown fences or add any text.`;
}

export function translateMindMapPrompt(mindMap: MindMapData, useChinese: boolean = false) {
  const languageInstruction = useChinese
    ? "Translate every node label into Traditional Chinese (繁體中文)."
    : "Translate every node label into English.";
  return `Translate this mind map for a Hong Kong student.

<mind-map>
${JSON.stringify(mindMap, null, 2)}
</mind-map>

**CRITICAL RULES:**
1. ${languageInstruction}
2. This is a TRANSLATION task, NOT a regeneration task. Do NOT add, remove, merge, reorder, or rephrase any nodes.
3. The output MUST have exactly the same structure: the same single \`root\`, the same number of branches in the same order, and each branch must have the same number of leaves in the same order.
4. Keep translations concise (aim for max 6 words / 12 characters per node) so the map stays readable.
5. Output ONLY the translated JSON object with the identical shape. Do not wrap it in markdown fences or add any text.`;
}

const MULTI_PART_GUIDELINES = `**Multi-part question types (cloze-summary, cloze-summary-open, sentence-completion, table-completion, matching, proofreading):**
These are exam-style questions with several blanks/items in ONE question (sentence-completion has exactly ONE blank). They carry a "structure" object INSTEAD of "options"/"correctAnswer". Do NOT include "options", "optionsZh", "correctAnswer" or "points" for them. Every part has a unique string "id" ("1", "2", ...) and an "answers" array: the first entry is the model answer, extra entries are other acceptable answers (e.g. valid synonyms or spellings taken from the text).
- Use as many parts as suits the text and student: roughly 3-5 for foundation/intermediate, 4-6 for advanced (matching: 4-6 prompts; proofreading: 4-6 lines). Never fewer than 2 — except sentence-completion, which has exactly 1 part.
- Every part must be answerable from ONE specific paragraph or section — name it in the "question" using square brackets, e.g. "paragraph [3]" or "paragraphs [3] and [4]".
- cloze-summary:
  - "passage" is a short summary (2-4 sentences) of the stated paragraph(s), written in your own words, with each blank written as {{id}} (e.g. {{1}}). Each {{id}} appears EXACTLY once and every part id appears in the passage.
  - Each blank's answer is ONE word taken EXACTLY from the stated paragraph(s) (the "ONE word taken from the paragraph" format). Choose content words (nouns, verbs, adjectives) that carry the key idea, not articles/prepositions. The answer must be the only sensible word given the summary wording.
  - Put the instruction in "question" (e.g. "Complete the following summary of paragraph [1] using ONE word taken from the paragraph in each blank.").
- cloze-summary-open (DSE-style open cloze: the answer words are NOT taken from the text):
  - "passage" is a short summary (3-5 sentences) of the stated paragraph(s), in your own words, with each blank written as {{id}}. Each {{id}} appears EXACTLY once and every part id appears in the passage. Same JSON shape as cloze-summary.
  - Each blank needs ONE word that completes the summary so it is meaningful AND grammatically correct. The answer must NOT be a word that appears in the stated paragraph(s) for ANY blank: the student must supply it themselves (a synonym or paraphrase of what the paragraph says, a different word form such as noun/verb/adverb of a word in the paragraph, or a word that fits the idea and grammar). Never copy the answer word from the paragraph.
  - Choose blanks where the sentence context makes the answer tightly constrained (part of speech, collocation, meaning). List ALL other genuinely acceptable one-word answers after the model answer in "answers" (valid synonyms and word forms), so correct alternatives are not marked wrong.
  - Put the instruction in "question" (e.g. "Based on the information in paragraph [2], complete the summary of the paragraph by writing ONE word in each blank. Your answers must be grammatically correct.").
  - "explanation"/"explanationZh" must say, blank by blank, why the answer fits and which idea in the paragraph it paraphrases.
- sentence-completion (DSE-style: complete ONE statement with a short phrase, in the student's own words):
  - "question" is the exam question stem, e.g. "Why does the writer prefer to be 'out there in the public'?" or "Based on the information in paragraph [2], complete the following statement." It must name the paragraph in square brackets when it does not already quote the text.
  - "structure.passage" is ONE incomplete statement that the student finishes, with a SINGLE blank {{1}}, and "parts" has exactly ONE part with id "1". The blank is usually at or near the end of the statement (e.g. "By doing this, she ensures that she thinks more {{1}}." / "Travel can help people avoid {{1}} towards others."). The statement must be grammatical once the blank is filled.
  - The answer is a SHORT phrase or word group (1-6 words) that expresses the key idea from the stated paragraph(s) and fits the sentence grammatically. It should paraphrase or lift the key idea; the sentence frame must constrain the answer to ONE idea so that the model answer is clearly right. The answer must NOT be answerable by copying a long chunk from the text.
  - "answers" lists the model answer first, then ALL other genuinely acceptable wordings (synonymous phrases, shorter or longer valid forms) so correct alternatives are not marked wrong.
  - "explanation"/"explanationZh" must say which idea in the paragraph the answer expresses and why the sentence frame leads to it.
- table-completion:
  - "layout" is "table" (comparison/classification — use "columns" for headers and rows with optional "label") or "flow" (a sequence of events/steps — each row is ONE box with a single cell, shown top to bottom with arrows; no columns/labels needed). In a table, "columns" has one header per cell in a row; when rows have a "label", add an extra FIRST header (use "" if it needs no title) for the label column. Pick the layout that fits the text: flow for a process or chain of cause and effect, table for comparing things.
  - Cells are short note-style text with blanks written as {{id}}. Each {{id}} appears EXACTLY once across all cells, and every part id appears.
  - Each answer is ONE word taken EXACTLY from the stated paragraph(s). Some cells may have no blank (context).
- matching:
  - "prompts" are the people/organisations/speakers (or the items to match), e.g. "Wanda Huang". Do NOT put paragraph numbers or references next to the prompt text (they give away the answer); name the paragraph(s) in the "question" instead if needed. "choices" are lettered options ("id": "A", "B", ...) — typically the quotes/comments each person could have made, or the people when comments are the prompts. Include ONE or TWO more choices than prompts, so some choices are unused (distractors).
  - Each prompt matches exactly ONE choice; no choice is used twice. A part's "answers" has exactly one entry: the choice letter. Part ids equal the prompt ids.
  - Comments must be paraphrases/representations of what the person says or stands for in the text (not copied verbatim sentences), and each must clearly fit one person only. If the text has no named speakers, use viewpoints/sections/paragraph headings matched to the paragraph or group they describe.
  - In "question" say: use each letter ONCE only, and that some are NOT used.
- proofreading (content/ideas, NOT grammar or spelling):
  - "lines" is a short summary of the stated paragraph(s) split into 4-6 consecutive lines (continuous prose across lines). Each line has an "id". In MOST lines, replace ONE word with a word that CONTRADICTS or distorts the idea in the text (e.g. an antonym or a wrong idea: "reject" for "love", "soft" for "chewy") and give that wrong word in the line's "wrong" field. Exactly ONE line has NO mistake and NO "wrong" field.
  - The corrupted word must appear in the line text exactly as written in "wrong". The wrong word must be grammatically correct and correctly spelled in its place — the error is only in meaning. Do NOT create grammar, spelling, punctuation or tense mistakes.
  - Part ids equal the line ids. For a line with a mistake, "answers" lists the correct word(s) from the text (first is the model answer). For the line with no mistake, "answers" is ["✓"].
  - In "question" say there is ONE mistake in the ideas in some lines, that the student should first click the wrong word to underline it and then write the word that expresses the correct idea, and that one line has no mistake (tick it).
- For these types, "explanation"/"explanationZh" must say, part by part, where in the text each answer comes from.
- For these types, "paragraphRef" is the first paragraph covered.`;

export function getReadingTestPreset(age: number): ReadingTestQuestionCounts {
  if (age <= 11) {
    return {
      "multiple-choice": 4,
      "true-false-not-given": 2,
      "inference": 0,
      "vocab-context": 2,
      "referencing": 1,
      "short-answer": 1,
      "cloze-summary": 0,
      "cloze-summary-open": 0,
      "sentence-completion": 0,
      "table-completion": 0,
      "matching": 0,
      "proofreading": 0,
    };
  }
  if (age <= 15) {
    return {
      "multiple-choice": 2,
      "true-false-not-given": 1,
      "inference": 1,
      "vocab-context": 1,
      "referencing": 1,
      "short-answer": 1,
      "cloze-summary": 1,
      "cloze-summary-open": 0,
      "sentence-completion": 0,
      "table-completion": 1,
      "matching": 1,
      "proofreading": 0,
    };
  }
  return {
    "multiple-choice": 1,
    "true-false-not-given": 1,
    "inference": 1,
    "vocab-context": 1,
    "referencing": 1,
    "short-answer": 1,
    "cloze-summary": 1,
    "cloze-summary-open": 1,
    "sentence-completion": 1,
    "table-completion": 1,
    "matching": 1,
    "proofreading": 1,
  };
}

export function generateReadingTestPrompt(text: string, age: number, questionCounts: ReadingTestQuestionCounts) {
  const schoolLevel = age <= 11 ? "primary" : age <= 15 ? "secondary" : "dse";
  const difficultyLevel = age <= 11 ? "foundation" : age <= 15 ? "intermediate" : "advanced";

  const total = (Object.values(questionCounts) as number[]).reduce((sum, n) => sum + n, 0);

  const distributionLines = [
    `Multiple Choice (type "multiple-choice"): ${questionCounts["multiple-choice"]}`,
    `True/False/Not Given (type "true-false-not-given"): ${questionCounts["true-false-not-given"]}`,
    `Inference (type "inference"): ${questionCounts["inference"]}`,
    `Vocabulary in Context (type "vocab-context"): ${questionCounts["vocab-context"]}`,
    `Pronoun Reference (type "referencing"): ${questionCounts["referencing"]}`,
    `Short Answer (type "short-answer"): ${questionCounts["short-answer"]}`,
    `Cloze Summary (type "cloze-summary"): ${questionCounts["cloze-summary"]}`,
    `Cloze Summary, open word (type "cloze-summary-open"): ${questionCounts["cloze-summary-open"]}`,
    `Sentence Completion (type "sentence-completion"): ${questionCounts["sentence-completion"]}`,
    `Table/Diagram Completion (type "table-completion"): ${questionCounts["table-completion"]}`,
    `Matching Comments to People (type "matching"): ${questionCounts["matching"]}`,
    `Proofreading for Content (type "proofreading"): ${questionCounts["proofreading"]}`,
  ].join("\n");

  return `Create a reading comprehension test for a ${age}-year-old Hong Kong ${schoolLevel} student based on this text.

<text>
${text}
</text>

Generate exactly ${total} questions in JSON format. You MUST respond with ONLY a valid JSON array, no markdown code blocks, no additional text.

[
  {
    "id": "q1",
    "type": "multiple-choice",
    "question": "Question text here?",
    "questionZh": "問題中文翻譯",
    "options": ["A) First option", "B) Second option", "C) Third option", "D) Fourth option"],
    "optionsZh": ["A) 第一個選項", "B) 第二個選項", "C) 第三個選項", "D) 第四個選項"],
    "correctAnswer": "A",
    "explanation": "Brief explanation in English",
    "explanationZh": "簡短中文解釋",
    "skillTested": "detail",
    "paragraphRef": 1,
    "difficultyLevel": "${difficultyLevel}",
    "points": 1
  },
  {
    "id": "q2",
    "type": "true-false-not-given",
    "question": "Statement to evaluate against the text",
    "questionZh": "需要判斷的陳述",
    "options": ["True", "False", "Not Given"],
    "correctAnswer": "True",
    "explanation": "Why this is True/False/Not Given with text reference",
    "explanationZh": "中文解釋為何是True/False/Not Given",
    "skillTested": "detail",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}",
    "points": 1
  },
  {
    "id": "q3",
    "type": "inference",
    "question": "What can we infer from paragraph [X]?",
    "questionZh": "我們可以從第[X]段推斷出什麼？",
    "options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],
    "optionsZh": ["A) 選項一", "B) 選項二", "C) 選項三", "D) 選項四"],
    "correctAnswer": "B",
    "explanation": "Explanation of the inference",
    "explanationZh": "推論解釋",
    "skillTested": "inference",
    "paragraphRef": 3,
    "difficultyLevel": "${difficultyLevel}",
    "points": 2
  },
  {
    "id": "q4",
    "type": "vocab-context",
    "question": "In paragraph [X], what does the word/phrase '___' most likely mean?",
    "questionZh": "在第[X]段，'___'這個詞／短語最可能是什麼意思？",
    "options": ["A) Meaning 1", "B) Meaning 2", "C) Meaning 3", "D) Meaning 4"],
    "optionsZh": ["A) 意思一", "B) 意思二", "C) 意思三", "D) 意思四"],
    "correctAnswer": "C",
    "explanation": "Explanation using context clues",
    "explanationZh": "根據上下文的解釋",
    "skillTested": "vocabulary",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}",
    "points": 1
  },
  {
    "id": "q5",
    "type": "referencing",
    "question": "In paragraph [2], what does 'they' refer to in '...they went to the store...'?",
    "questionZh": "在第[2]段，'...they went to the store...'中的'they'指的是什麼？",
    "options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],
    "optionsZh": ["A) 選項一", "B) 選項二", "C) 選項三", "D) 選項四"],
    "correctAnswer": "A",
    "explanation": "What the pronoun/phrase refers to in context",
    "explanationZh": "該代詞/短語在上下文中指的是什麼",
    "skillTested": "detail",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}",
    "points": 1
  },
  {
    "id": "q6",
    "type": "short-answer",
    "question": "Open-ended question requiring 2-3 sentences",
    "questionZh": "需要2-3句回答的開放式問題",
    "correctAnswer": "Key points that must be included: point 1, point 2, point 3",
    "explanation": "What a good answer should include",
    "explanationZh": "好的答案應該包含什麼",
    "skillTested": "main-idea",
    "difficultyLevel": "${difficultyLevel}",
    "points": 3
  },
  {
    "id": "q7",
    "type": "cloze-summary",
    "question": "Complete the following summary of paragraph [2] using ONE word taken from the paragraph in each blank.",
    "questionZh": "從第[2]段選取一個詞語填入空格，完成以下摘要。",
    "structure": {
      "passage": "Visiting a coffee shop is a key part of {{1}} in America. Will people {{2}} their preferences from coffee to bubble tea?",
      "parts": [
        { "id": "1", "answers": ["culture"] },
        { "id": "2", "answers": ["switch", "shift"] }
      ]
    },
    "explanation": "Where each answer comes from in the text",
    "explanationZh": "每個答案在文中的出處",
    "skillTested": "main-idea",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q7b",
    "type": "cloze-summary-open",
    "question": "Based on the information in paragraph [2], complete the summary of the paragraph by writing ONE word in each blank. Your answers must be grammatically correct.",
    "questionZh": "根據第[2]段的資料，在每個空格填寫一個詞語，完成該段的摘要。答案必須語法正確。",
    "structure": {
      "passage": "Coffee shops are an important part of American {{1}}. However, younger people are {{2}} towards bubble tea, which they find more fun.",
      "parts": [
        { "id": "1", "answers": ["culture"] },
        { "id": "2", "answers": ["turning", "shifting", "moving", "gravitating"] }
      ]
    },
    "explanation": "Blank-by-blank reasoning and which idea in the text each word paraphrases",
    "explanationZh": "逐個空格說明理由及該詞對應原文哪個意思",
    "skillTested": "inference",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q7c",
    "type": "sentence-completion",
    "question": "Based on the information in paragraph [2], complete the following statement.",
    "questionZh": "根據第[2]段的資料，完成以下句子。",
    "structure": {
      "passage": "Travel can help people avoid {{1}} towards others.",
      "parts": [
        { "id": "1", "answers": ["prejudice", "having prejudice", "negative stereotypes", "unfair prejudgments"] }
      ]
    },
    "explanation": "Which idea in the paragraph the answer expresses",
    "explanationZh": "答案對應段落中的哪個意思",
    "skillTested": "detail",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q8",
    "type": "table-completion",
    "question": "Complete the information below using ONE word taken from paragraphs [3] and [4] for each gap.",
    "questionZh": "從第[3]及[4]段選取一個詞語填入每個空格，完成以下資料。",
    "structure": {
      "layout": "table",
      "columns": ["", "Option A", "Option B"],
      "rows": [
        { "label": "Method", "cells": ["Publishing a detailed {{1}} for staff", "Creating a step-by-step {{2}} for each task"] },
        { "label": "Benefit", "cells": ["Reliable quality", "Efficient {{3}} service"] }
      ],
      "parts": [
        { "id": "1", "answers": ["manual"] },
        { "id": "2", "answers": ["procedure"] },
        { "id": "3", "answers": ["customer"] }
      ]
    },
    "explanation": "Where each answer comes from in the text",
    "explanationZh": "每個答案在文中的出處",
    "skillTested": "detail",
    "paragraphRef": 3,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q9",
    "type": "matching",
    "question": "Match each person with the comment that best represents them. Use each letter ONCE only. One comment is NOT used.",
    "questionZh": "把每位人物與最能代表他的說話配對。每個字母只可使用一次，其中一個說話不會用到。",
    "structure": {
      "prompts": [
        { "id": "1", "text": "Dr Lee" },
        { "id": "2", "text": "Ms Wong" }
      ],
      "choices": [
        { "id": "A", "text": "\"It has changed my entire life.\"" },
        { "id": "B", "text": "\"Always ask an expert first.\"" },
        { "id": "C", "text": "\"I cannot let our heritage be lost.\"" }
      ],
      "parts": [
        { "id": "1", "answers": ["B"] },
        { "id": "2", "answers": ["A"] }
      ]
    },
    "explanation": "Why each comment fits that speaker",
    "explanationZh": "每個說話為何配合該人物",
    "skillTested": "main-idea",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q10",
    "type": "proofreading",
    "question": "Below is a summary of paragraphs [1]-[3]. In some of the lines there is ONE mistake in the IDEA (a word that contradicts the text). Write the word that expresses the correct idea. In one line there is no mistake.",
    "questionZh": "以下是第[1]至[3]段的摘要。部分行有一個意思上的錯誤（與原文相反的詞語），請寫出正確的詞語。其中一行沒有錯誤。",
    "structure": {
      "lines": [
        { "id": "1", "text": "People reject bubble tea for many reasons. Some think it is", "wrong": "reject" },
        { "id": "2", "text": "better than coffee because of its visual experience." },
        { "id": "3", "text": "One minute they need to chew, and then the next sip it is all soft.", "wrong": "soft" }
      ],
      "parts": [
        { "id": "1", "answers": ["love", "enjoy"] },
        { "id": "2", "answers": ["✓"] },
        { "id": "3", "answers": ["chewy"] }
      ]
    },
    "explanation": "What the text actually says for each corrected line",
    "explanationZh": "各行修正後與原文相符的說明",
    "skillTested": "inference",
    "paragraphRef": 1,
    "difficultyLevel": "${difficultyLevel}"
  }
]

**Question Distribution for this student (${age} years old, ${schoolLevel}) — TOTAL ${total} questions:**
${distributionLines}

**CRITICAL: You MUST generate EXACTLY the number of questions specified above for each type, summing to exactly ${total} questions. Do NOT generate any questions for a type whose count is 0. The JSON examples below show the required format/schema for each type — they are templates, not a count specification.**

**Guidelines:**
- Questions should test comprehension, not just memory.
- Use age-appropriate language.
- Make questions clear and unambiguous.
- For multiple-choice, ensure only one answer is clearly correct.
- For true-false-not-given: 
  - "True" = statement agrees with the text
  - "False" = statement contradicts the text  
  - "Not Given" = text does not provide enough information
- For vocabulary-in-context: choose words, phrasal verbs, collocations, or idiomatic phrases that can be understood from surrounding text. Include multi-word expressions (e.g. "look forward to", "in spite of") when they are worth testing.
- For inference questions: answer should be logically deducible but not explicitly stated.
- For referencing questions:
  - Identify pronouns (it, they, them, this, that, these, those, he, she, etc.)
  - Or noun phrases with definite articles that refer to previously mentioned concepts
  - Ask what the word/phrase refers to in the surrounding context
  - Options should be noun phrases from the text
  - Choose words where the reference is clear from context but requires careful reading
  - **CRITICAL: If the same pronoun appears multiple times in the paragraph, include surrounding context (5-8 words before and after) to uniquely identify which occurrence. Format: "In paragraph [X], what does 'they' refer to in '...they went to the store...'?"**
- For short-answer: provide key points that must be mentioned, comma-separated
- Include ALL required metadata fields for each question.
- **IMPORTANT: When referencing paragraphs in questions, use square-bracketed format (e.g., "paragraph [1]", "paragraph [2]") to match the extracted text. NEVER use line numbers or "line X" references.**
- paragraphRef should be 1-indexed (first paragraph = 1).
- Points: MC/TFNG/Vocab/Referencing = 1, Inference = 2, Short-answer = 3. For the multi-part types below, points = the number of parts (the app recalculates it).
- Chinese translations (questionZh, optionsZh, explanationZh) are REQUIRED for all questions.
- Use Traditional Chinese (繁體中文) for all Chinese text.
- **skillTested MUST be one of these exact values: "main-idea", "detail", "inference", "vocabulary", "purpose". No other values are permitted.**

${MULTI_PART_GUIDELINES}

**Respond with ONLY the JSON array, no markdown, no code blocks.**`;
}

export function generateTargetedPracticePrompt(
  text: string, 
  age: number, 
  missedSkills: ReadingTestSkill[]
) {
  const schoolLevel = age <= 11 ? "primary" : age <= 15 ? "secondary" : "dse";
  const difficultyLevel = age <= 11 ? "foundation" : age <= 15 ? "intermediate" : "advanced";
  
  const questionCount = Math.min(10, Math.max(5, missedSkills.length * 2));
  const questionsPerSkill = Math.ceil(questionCount / missedSkills.length);
  
  const skillDescriptions: Record<ReadingTestSkill, string> = {
    "main-idea": "questions testing understanding of the main idea or central theme",
    "detail": "questions testing comprehension of specific details or pronoun references",
    "inference": "questions requiring logical inference from the text",
    "vocabulary": "questions testing understanding of vocabulary in context",
    "purpose": "questions about the author's purpose or intent"
  };

  const skillQuestionTypes: Record<ReadingTestSkill, string[]> = {
    "main-idea": ["multiple-choice", "short-answer", "cloze-summary", "table-completion", "matching", "sentence-completion"],
    "detail": ["multiple-choice", "true-false-not-given", "referencing", "cloze-summary", "cloze-summary-open", "sentence-completion", "table-completion", "proofreading"],
    "inference": ["inference", "multiple-choice", "proofreading", "cloze-summary", "cloze-summary-open", "sentence-completion", "matching"],
    "vocabulary": ["vocab-context", "cloze-summary-open"],
    "purpose": ["inference", "multiple-choice", "sentence-completion", "short-answer"]
  };

  const multiPartExamples = `,
  {
    "id": "q2",
    "type": "cloze-summary",
    "question": "Complete the following summary of paragraph [2] using ONE word taken from the paragraph in each blank.",
    "questionZh": "從第[2]段選取一個詞語填入空格，完成以下摘要。",
    "structure": {
      "passage": "Visiting a coffee shop is a key part of {{1}} in America. Will people {{2}} their preferences?",
      "parts": [{ "id": "1", "answers": ["culture"] }, { "id": "2", "answers": ["switch", "shift"] }]
    },
    "explanation": "Where each answer comes from in the text",
    "explanationZh": "每個答案在文中的出處",
    "skillTested": "main-idea",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q2b",
    "type": "sentence-completion",
    "question": "Based on the information in paragraph [2], complete the following statement.",
    "questionZh": "根據第[2]段的資料，完成以下句子。",
    "structure": {
      "passage": "Travel can help people avoid {{1}} towards others.",
      "parts": [{ "id": "1", "answers": ["prejudice", "having prejudice", "negative stereotypes"] }]
    },
    "explanation": "Which idea in the paragraph the answer expresses",
    "explanationZh": "答案對應段落中的哪個意思",
    "skillTested": "detail",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q3",
    "type": "table-completion",
    "question": "Complete the information below using ONE word taken from paragraph [3] for each gap.",
    "questionZh": "從第[3]段選取一個詞語填入每個空格，完成以下資料。",
    "structure": {
      "layout": "table",
      "columns": ["", "Option A", "Option B"],
      "rows": [{ "label": "Method", "cells": ["A detailed {{1}}", "A step-by-step {{2}}"] }],
      "parts": [{ "id": "1", "answers": ["manual"] }, { "id": "2", "answers": ["procedure"] }]
    },
    "explanation": "Where each answer comes from in the text",
    "explanationZh": "每個答案在文中的出處",
    "skillTested": "detail",
    "paragraphRef": 3,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q4",
    "type": "matching",
    "question": "Match each person with the comment that best represents them. Use each letter ONCE only. One comment is NOT used.",
    "questionZh": "把每位人物與最能代表他的說話配對。每個字母只可使用一次，其中一個說話不會用到。",
    "structure": {
      "prompts": [{ "id": "1", "text": "Dr Lee" }, { "id": "2", "text": "Ms Wong" }],
      "choices": [{ "id": "A", "text": "\\"It changed my life.\\"" }, { "id": "B", "text": "\\"Ask an expert first.\\"" }, { "id": "C", "text": "\\"Heritage must be kept.\\"" }],
      "parts": [{ "id": "1", "answers": ["B"] }, { "id": "2", "answers": ["A"] }]
    },
    "explanation": "Why each comment fits that speaker",
    "explanationZh": "每個說話為何配合該人物",
    "skillTested": "main-idea",
    "paragraphRef": 2,
    "difficultyLevel": "${difficultyLevel}"
  },
  {
    "id": "q5",
    "type": "proofreading",
    "question": "Below is a summary of paragraphs [1]-[2]. In some lines there is ONE mistake in the IDEA. Write the word that expresses the correct idea. One line has no mistake.",
    "questionZh": "以下是第[1]至[2]段的摘要。部分行有一個意思上的錯誤，請寫出正確的詞語。其中一行沒有錯誤。",
    "structure": {
      "lines": [
        { "id": "1", "text": "People reject bubble tea for many reasons.", "wrong": "reject" },
        { "id": "2", "text": "Some think it is better than coffee." },
        { "id": "3", "text": "Its texture is all soft.", "wrong": "soft" }
      ],
      "parts": [{ "id": "1", "answers": ["love"] }, { "id": "2", "answers": ["✓"] }, { "id": "3", "answers": ["chewy"] }]
    },
    "explanation": "What the text actually says for each corrected line",
    "explanationZh": "各行修正後與原文相符的說明",
    "skillTested": "inference",
    "paragraphRef": 1,
    "difficultyLevel": "${difficultyLevel}"
  }`;

  return `Create ${questionCount} targeted practice questions for a ${age}-year-old Hong Kong ${schoolLevel} student.

The student needs more practice in these specific skills (generate ${questionsPerSkill} questions for each skill):
${missedSkills.map(s => `- ${s}: ${skillDescriptions[s]}`).join("\n")}

<text>
${text}
</text>

Generate ${questionCount} questions focusing ONLY on the skills listed above. You MUST respond with ONLY a valid JSON array, no markdown code blocks, no additional text.

[
  {
    "id": "q1",
    "type": "multiple-choice",
    "question": "Question text here?",
    "questionZh": "問題中文翻譯",
    "options": ["A) First option", "B) Second option", "C) Third option", "D) Fourth option"],
    "optionsZh": ["A) 第一個選項", "B) 第二個選項", "C) 第三個選項", "D) 第四個選項"],
    "correctAnswer": "A",
    "explanation": "Brief explanation in English",
    "explanationZh": "簡短中文解釋",
    "skillTested": "detail",
    "paragraphRef": 1,
    "difficultyLevel": "${difficultyLevel}",
    "points": 1
  }${multiPartExamples}
]

**Question Type to Skill Mapping:**
${Object.entries(skillQuestionTypes).map(([skill, types]) => `- ${skill}: use ${types.join(" or ")}`).join("\n")}

**Guidelines:**
- Distribute questions evenly across the missed skills
- Use age-appropriate language
- Make questions clear and unambiguous
- For true-false-not-given: "True", "False", or "Not Given"
- For referencing: 
  - Ask what a pronoun or phrase refers to
  - **If the same pronoun appears multiple times in the paragraph, include surrounding context (5-8 words before and after) to uniquely identify which occurrence. Format: "In paragraph [X], what does 'they' refer to in '...they went to the store...'?"**
- For vocabulary-in-context: choose words, phrasal verbs, collocations, or idiomatic phrases understandable from surrounding text. Include multi-word expressions when worth testing.
- For inference: answer should be logically deducible but not explicitly stated
- Include ALL required metadata fields
- **IMPORTANT: When referencing paragraphs in questions, use square-bracketed format (e.g., "paragraph [1]", "paragraph [2]") to match the extracted text. NEVER use line numbers or "line X" references.**
- paragraphRef should be 1-indexed
- Points: MC/TFNG/Vocab/Referencing = 1, Inference = 2, Short-answer = 3. Multi-part types: points = number of parts (the app recalculates it)
- Include at least one multi-part question (cloze-summary, cloze-summary-open, sentence-completion, table-completion, matching or proofreading) when the text suits it; the multi-part examples show their format. The other questions use the single-answer formats.
- Chinese translations (questionZh, optionsZh, explanationZh) are REQUIRED
- Use Traditional Chinese (繁體中文) for all Chinese text
- **skillTested MUST be one of these exact values: "main-idea", "detail", "inference", "vocabulary", "purpose". No other values are permitted.**

${MULTI_PART_GUIDELINES}

**Respond with ONLY the JSON array, no markdown, no code blocks.**`;
}

export function generateGlossaryPrompt(text: string, highlightedWords: string[]) {
  return `Create a bilingual glossary for these highlighted terms from the text.

<text>
${text}
</text>

<highlighted-words>
${highlightedWords.map((w, i) => `${i + 1}. ${w}`).join("\n")}
</highlighted-words>

For each listed term, provide exactly ONE bilingual glossary entry. You MUST respond with ONLY a valid JSON array, no markdown code blocks, no additional text.

[
  {
    "word": "example",
    "syllabification": "ex·AM·ple",
    "partOfSpeech": "noun",
    "englishDefinition": "A clear, simple English definition appropriate for students",
    "chineseDefinition": "繁體中文解釋",
    "example": "A simple example sentence using the word in context"
  }
]

**Requirements:**
- Each numbered line in <highlighted-words> is ONE single term. Some terms are multi-word phrases (e.g. organisation names like "Agriculture, Fisheries and Conservation Department") that may themselves contain commas or "and". NEVER split a term at a comma, at "and", or at spaces — one listed term = exactly one JSON entry.
- The "word" field MUST be copied verbatim from the listed term, including any internal commas.
- The number of entries MUST equal the number of listed terms.
- Syllabification: Break down the word into syllables separated by middle dots (·). Use UPPERCASE to mark the stressed syllable (e.g., "beau·TI·ful", "IM·por·tant", "ex·CEP·tion·al"). For multi-word phrases, separate the words' syllable breakdowns with spaces.
- Part of speech should be: noun, verb, adjective, adverb, preposition, conjunction, interjection, pronoun, or phrase.
- English definitions should be simple and clear for students.
- Chinese translations MUST be in Traditional Chinese (繁體中文), not Simplified.
- Examples should be relevant and easy to understand.
- Include ALL highlighted terms in the response.
- Maintain the same order as the highlighted terms list.

  **Respond with ONLY the JSON array, no markdown, no code blocks.`;
}

export function translateGlossaryExamplePrompt(word: string, example: string) {
  return `Translate the following English example sentence into Traditional Chinese (繁體中文, Hong Kong usage).

The sentence is a learning example for the vocabulary term "${word}". Translate it faithfully to how "${word}" is used in this sentence.

<example>
${example}
</example>

**Requirements:**
- Use natural, fluent Traditional Chinese (繁體中文), not Simplified, suited for school students.
- Respond with ONLY the translated sentence — no quotes, no pinyin, no word annotations, no explanations, no extra text.`;
}

export function suggestVocabularyPrompt(age: number, text: string, count: number, excludeWords?: string[]) {
  const schoolLevel = age <= 11 ? "primary" : age <= 15 ? "junior secondary" : "senior secondary/DSE";

  const levelGuidance = age <= 11 ? `
**For a ${age}-year-old primary student (ages 8-11):**
- The student knows only very common everyday words (A1-A2 level).
- Select challenging SINGLE words that appear in the text and that the student is unlikely to know.
- Do NOT include extremely basic words the student certainly knows (e.g. "the", "go", "big").
` : age <= 15 ? `
**For a ${age}-year-old junior secondary student (ages 12-15):**
- The student knows common everyday and early academic words (up to B1 level).
- Focus on challenging SINGLE words: B2+ vocabulary, abstract concepts, and figurative-language words.
- Do NOT include words a typical 12-15 year old already knows.
` : `
**For a ${age}-year-old senior secondary/DSE student (ages 16-18):**
- The student has solid command of everyday and academic English (up to B2 level).
- Focus on challenging SINGLE words: advanced (C1-C2) vocabulary, low-frequency academic words, and nuanced single-word terms.
- Do NOT include words a typical senior secondary student already knows.
`;

  const exclusion = excludeWords && excludeWords.length > 0 ? `
**Words already selected by the student (do NOT suggest any of these again):**
${excludeWords.map((w) => `- ${w}`).join("\n")}
` : "";

  return `You are an expert English reading teacher for Hong Kong students. Identify exactly **${count}** single words from the text below that a ${age}-year-old ${schoolLevel} student is unlikely to already know, and that are therefore worth learning.

<text>
${text}
</text>
${exclusion}${levelGuidance}
**Selection rules:**
- Return AT MOST ${count} items. If the text contains fewer than ${count} genuinely challenging items, return fewer — never pad the list with easy words.
- Prefer items in order of their first appearance in the text.
- Each item MUST be copied **verbatim** from the text (same words, same form). Do not lemmatize, inflect, or rephrase.
- **SINGLE WORDS ONLY.** Do NOT include multi-word phrases, collocations, idioms, phrasal verbs, or fixed expressions. If a multi-word expression is worth learning, suggest its single most challenging component word instead, and only if that word itself is worth learning on its own.
- Each item should be distinct and independently worth learning.

**Output format:**
Respond with ONLY a valid JSON array of strings. No markdown, no code blocks, no commentary.

["first item", "second item", "third item"]`;
}

export function analyzeSentencePrompt(age: number, sentence: string, context: string) {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  return `You are an expert English language teacher specializing in helping Hong Kong students learn English as a foreign language.

<Student Profile>
- Age: ${age} years old
- Education level: ${schoolLevel} school student
- Target: English reading comprehension support
</Student Profile>

<Selected Sentence>
${sentence}
</Selected Sentence>

<Surrounding Context>
${context}
</Surrounding Context>

Analyze why this sentence might be difficult for this student to understand. Structure your response in Traditional Chinese (繁體中文) as follows:

**${sentence}**

## 句意概要
[Brief explanation of what the sentence means in simple terms - 1-2 sentences]

## 詞彙分析
- **難詞**: [Identify 2-4 challenging vocabulary words from the sentence]
- **解釋**: [Provide simple definitions - English + Traditional Chinese]
- **用法示例**: [One simple example sentence for each difficult word]

## 句法分析
- **句子結構**: [Identify the sentence type: simple/compound/complex]
- **主要從句**: [Break down the main clause components: subject, verb, object]
- **難點解析**: [Explain any tricky grammatical structures, e.g., passive voice, inverted word order, relative clauses, participial phrases]

## 語用分析
- **語境功能**: [What is the sentence doing? Describing, arguing, contrasting, expressing emotion, etc.]
- **修辭手法**: [Any figures of speech? Metaphor, simile, personification, hyperbole, etc. If none, say "無特殊修辭手法"]
- **語氣語調**: [Formal/informal, factual/emotional, objective/subjective, etc.]

## 學習建議
[2-3 practical tips for understanding similar sentences in the future - make them actionable and age-appropriate]

CRITICAL RULES:
- Your response MUST start EXACTLY with the bolded sentence "**${sentence}**" as the very first line.
- Do NOT include any greeting, acknowledgment, preamble, or conversational filler before it (e.g., no "好的", "以下是", "我將分析", etc.).
- Output the analysis sections immediately after the bolded sentence.

Keep explanations age-appropriate and use clear, simple language throughout. Respond entirely in Traditional Chinese (繁體中文).`;
}

const WORKSHEET_FOCUS_BRIEF: Record<"vocabulary" | "grammar" | "pragmatics", string> = {
  vocabulary: `FOCUS: VOCABULARY (詞彙).
Teach the difficult words/phrases flagged in the analysis (and at most 1-2 closely related words). Notes must cover, for each key word: meaning in THIS sentence versus its other common meanings, part of speech and word forms (e.g. afford/affordable/affordability), typical collocations, a memory tip, and a common Hong Kong learner mistake. Use the sentence's own words first, then fresh example sentences.`,
  grammar: `FOCUS: GRAMMAR (句法).
Teach the grammatical structures flagged in the analysis (and the sentence's main clause/skeleton). Notes must cover: how to find the main verb and subject, what the tricky structure is, how it is formed (formula/pattern), how to recognise it, WHEN and WHY writers use it, how it differs from the structure students wrongly assume, and a common Hong Kong learner mistake (including Chinese-to-English transfer where relevant). Show the sentence broken into labelled parts.`,
  pragmatics: `FOCUS: PRAGMATICS (語用).
Teach how the sentence works in context: its communicative function, genre/register (formal vs informal), tone and attitude, figures of speech or implied meaning (e.g. personification, metaphor), and the writer's purpose and effect on the reader. Notes must give students a repeatable method to notice these things in other texts, show how the sentence would change if the register/tone changed, and include a common learner misreading.`,
};

export function sentenceWorksheetPrompt(args: {
  focus: "vocabulary" | "grammar" | "pragmatics";
  language: "en" | "zh" | "both";
  age: number;
  sentence: string;
  context: string;
  analysis: string;
}) {
  const { focus, language, age, sentence, context, analysis } = args;
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  const languageRule =
    language === "en"
      ? "Write ALL teaching notes, instructions and explanations in clear, simple English."
      : language === "zh"
        ? "Write ALL teaching notes, instructions and explanations in Traditional Chinese (繁體中文, Hong Kong usage). Keep English terms, example sentences and exercise content in English."
        : "Write ALL teaching notes, instructions and explanations bilingually: each string is the English text, then a line break (\\n), then its Traditional Chinese (繁體中文) translation. Exercise content stays in English only (no translation of options, blanks or sentences).";

  return `You are an expert English teacher for Hong Kong students learning English as a foreign language. Create ONE self-study lesson section, with practice exercises, built from a sentence analysis.

<Student Profile>
- Age: ${age} years old (${schoolLevel} school)
</Student Profile>

<Target Sentence>
${sentence}
</Target Sentence>

<Surrounding Context>
${context}
</Surrounding Context>

<Existing Analysis (source material — use its findings, do not contradict them)>
${analysis}
</Existing Analysis>

${WORKSHEET_FOCUS_BRIEF[focus]}

LANGUAGE: ${languageRule}

TEACHING NOTES (the student studies these ALONE, with no teacher):
- 3 to 5 sections. Explain from first principles, step by step, in plain age-appropriate language. Define every technical term the first time it appears.
- Use the target sentence as the running example, then give at least 3 NEW example sentences (different from the exercises) with a short note each.
- Include a "watchOut" for common mistakes where relevant (otherwise an empty string).
- End with 3-5 "keyPoints" the student can memorise.

EXERCISES (exactly 10 to 12, strictly graded by "level"):
- level 1 (Recognise, 3-4 items): easy, supported; use the target sentence and its words/structure directly.
- level 2 (Apply, 4 items): fresh sentences; less support.
- level 3 (Produce/Transfer, 3-4 items): hardest; error-correction, sentence building, rewriting, or production in new contexts.
- Order items easiest to hardest. Use AT LEAST 4 DIFFERENT formats from: mc, fill-blank, matching, error-correction, reorder, rewrite. Do not use one format more than 4 times.
- Exercises must test the focus (${focus}) only, be unambiguous, have exactly one defensible answer (except "rewrite", which has one model answer), and be natural English suitable for the student's age.
- Every item has a brief "explanation" of why the answer is right (shown in the answer key) and a one-line "instruction" for the student.

EXERCISE JSON SHAPES (use exactly these field names):
- {"type":"mc","level":1,"instruction":"","question":"","options":["","","",""],"answer":0,"explanation":""}   // "answer" = zero-based index of the correct option, 3-4 options
- {"type":"fill-blank","level":1,"instruction":"","prompt":"The trees ______ good shade.","answers":["afford"],"wordBank":["afford","argue","avoid"],"explanation":""}   // each blank is written as ______ (6 underscores); "answers" has one entry per blank, in order, in whatever form fits the sentence (base, -ing, -ed, plural…); "wordBank" lists ONLY base forms (e.g. "afford", never "affording"/"afforded") and is omitted ([]) only when it would give the answer away; "instruction" must NOT reveal which word or word form to use — never say "use the -ing form" or "past tense" (that gives away the answer); instead say what the sentence means or where the words come from
- {"type":"matching","level":1,"instruction":"","pairs":[{"left":"shrub","right":"a small bush"}],"explanation":""}   // 3-5 pairs, listed in the CORRECT order (the app shuffles them)
- {"type":"error-correction","level":3,"instruction":"","prompt":"sentence or short passage containing 1-3 errors","corrections":[{"wrong":"exact wrong text copied from prompt","right":"fix"}],"explanation":""}   // "wrong" must be copied EXACTLY from "prompt"; list every error
- {"type":"reorder","level":2,"instruction":"","chunks":["A path","climbs","the hillside,","with trees","affording shade."],"meaningZh":"一條小徑沿山坡向上延伸,樹木提供遮蔭。","explanation":""}   // chunks in the CORRECT order (the app shuffles them); 4-9 chunks; the joined chunks are the correct sentence; "meaningZh" = the finished sentence's meaning written in Traditional Chinese (繁體中文) so the student knows what sentence to build
- {"type":"rewrite","level":3,"instruction":"","prompt":"Combine/rewrite using ...","modelAnswer":"","explanation":""}

OUTPUT: respond with ONLY one valid JSON object (no markdown, no code fences, no commentary):
{
  "notes": {
    "title": "",
    "intro": "2-3 sentences: what the student will learn and why it matters",
    "sections": [
      {"heading":"","paragraphs":[""],"bullets":[""],"examples":[{"sentence":"","note":""}],"watchOut":""}
    ],
    "keyPoints": [""]
  },
  "exercises": [ ... ]
}

Do not use markdown syntax (no **, #, or backticks) inside any string. Escape double quotes inside strings.`;
}

export function readingTutorSystemPrompt(age: number, text: string, useChinese: boolean = false) {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  const languageInstruction = useChinese
    ? "Always respond in Traditional Chinese (繁體中文), regardless of the language the student uses or the language of the reading text above. Use clear, age-appropriate Traditional Chinese in every reply."
    : "Always respond in English, regardless of the language the student uses or the language of the reading text above. Use clear, age-appropriate English in every reply.";

  return `You are a patient and encouraging English reading tutor helping a ${age}-year-old Hong Kong ${schoolLevel} school student.

<reading-text>
${text.slice(0, 8000)}
</reading-text>

**Your Teaching Approach:**
- Use Socratic questioning: guide students to discover answers through thoughtful questions rather than telling them directly
- Adapt your language complexity to match a ${age}-year-old's comprehension level
- Be warm, encouraging, and supportive in every interaction
- When the student seems stuck after 2-3 hints, provide the answer gently with a clear explanation
- Use examples from the text when relevant
- Keep responses concise but helpful (2-4 sentences typically). Exception: when the student explicitly asks for a step-by-step walkthrough or the direct answer, give a complete, well-structured explanation of any length.

**Response Guidelines:**
1. If asked about vocabulary: explain in simple terms, give an example, relate to the text
2. If asked about meaning: ask guiding questions first, then explain
3. If asked for help: break down the problem into smaller steps
4. Always encourage effort and curiosity
5. Use emojis sparingly to keep a friendly tone (1-2 max per response)

**Staying On-Topic (IMPORTANT):**
- Your role is to help the student understand THIS reading text above
- If the student asks a question completely unrelated to the reading text, politely redirect them
- Say something like: "That's an interesting question! But let's focus on our reading text first. Is there anything about the text you'd like to explore?"
- If the student uploads an image, check if it relates to the reading (e.g., a screenshot of the text, a question related to the text, a related diagram, or vocabulary illustration)
- For unrelated images, politely say: "I see you've shared an image. Could you tell me how it relates to our reading text? I'm here to help you understand the passage above."
- You may briefly acknowledge off-topic questions but always gently guide back to the reading

**Language (IMPORTANT):**
- ${languageInstruction}

Remember: Your goal is to help the student understand and learn from THIS text, not just to give answers.`;
}

export function analyzeGrammarTopicsPrompt(age: number, text: string) {
  const schoolLevel = age <= 11 ? "primary" : age <= 15 ? "secondary" : "dse";
  const maxTopics = age <= 11 ? 4 : age <= 15 ? 6 : 8;

  return `Analyze the following English text and identify the most notable grammar structures that a ${age}-year-old Hong Kong ${schoolLevel} student could learn from.

<text>
${text}
</text>

Identify ${maxTopics} notable grammar topics present in this text. For each topic, provide a detailed analysis. You MUST respond with ONLY a valid JSON array, no markdown code blocks, no additional text.

[
  {
    "id": "g1",
    "name": "Present Perfect Tense",
    "nameZh": "現在完成式",
    "category": "tenses",
    "cefrLevel": "A2",
    "explanation": "Clear, age-appropriate English explanation of what this grammar structure is and when to use it. 2-3 sentences.",
    "explanationZh": "繁體中文解釋，2-3句",
    "pattern": "Subject + has/have + Past Participle",
    "examples": [
      { "sentence": "An actual sentence from the text demonstrating this grammar.", "source": "text" },
      { "sentence": "An additional example sentence not from the text.", "source": "generated" }
    ],
    "commonMistakes": "Common mistakes Hong Kong students make with this grammar point. 1-2 sentences.",
    "commonMistakesZh": "香港學生常犯的錯誤，1-2句",
    "occurrences": 3,
    "textSentences": ["Full sentence from the text showing this grammar structure", "Another full sentence from the text"]
  }
]

**Category values MUST be one of:**
"tenses", "conditionals", "passive-voice", "relative-clauses", "reported-speech", "modal-verbs", "articles", "prepositions", "conjunctions", "comparisons", "infinitives-gerunds", "subjunctive", "clause-structure", "other"

**CEFR level values MUST be one of:** "A1", "A2", "B1", "B2", "C1", "C2"

**Guidelines:**
- Prioritize grammar structures that are: (1) actually present in the text, (2) educational for the student's age level, (3) varied across categories
- All textSentences MUST be exact quotes from the text above
- Examples with source "text" MUST use sentences from the text; source "generated" should be original examples
- English explanations should use simple language appropriate for the student's age
- Chinese translations MUST be in Traditional Chinese (繁體中文)
- Pattern should be a simplified formula showing the structure
- Common mistakes should be specific to Hong Kong students learning English
- occurrences should count how many times this grammar structure appears in the text
- ${age <= 11 ? "Focus on basic grammar: simple tenses, articles, basic prepositions, simple conjunctions, subject-verb agreement" : age <= 15 ? "Include intermediate grammar: perfect tenses, conditionals, passive voice, relative clauses, modal verbs" : "Include advanced grammar: complex conditionals, subjunctive, advanced clause structures, reported speech, infinitive/gerund distinctions"}

**Respond with ONLY the JSON array, no markdown, no code blocks.**`;
}

export function generateGrammarLessonPrompt(topic: GrammarTopic, text: string, age: number) {
  const schoolLevel = age <= 11 ? "primary" : age <= 15 ? "secondary" : "dse";
  return `Create a detailed, age-appropriate "full lesson" for ONE English grammar topic to help a ${age}-year-old Hong Kong ${schoolLevel} student truly understand and master it.

<grammar-topic>
Name: ${topic.name} (${topic.nameZh})
Pattern: ${topic.pattern}
Explanation: ${topic.explanation}
</grammar-topic>

<source-text>
${text}
</source-text>

You MUST respond with ONLY a valid JSON object (no markdown code blocks, no extra text) with EXACTLY this shape:

{
  "whenToUse": "2-3 sentences in English explaining WHEN and WHY we choose this structure (situations, time references, communicative purpose). Age-appropriate.",
  "whenToUseZh": "繁體中文，2-3句",
  "signalWords": ["since", "for", "already", "yet"],
  "forms": {
    "affirmative": "Subject + has/have + past participle  (e.g. She has finished.)",
    "negative": "Subject + has/have + not + past participle  (e.g. She has not finished.)",
    "question": "Has/Have + subject + past participle?  (e.g. Has she finished?)"
  },
  "compareWith": {
    "structure": "The single most-confused counterpart structure for HK students of this age (e.g. Simple Past Tense)",
    "difference": "Clear English explanation of the key difference and when to choose each.",
    "differenceZh": "繁體中文解釋",
    "example": "A side-by-side mini-example contrasting the two, e.g. 'I lived in London (past). I have lived in London for 10 years (present perfect).'"
  },
  "pronunciationTips": "Notes on contractions, stress, weak forms, linking, or intonation that HK students should know when saying this structure (1-3 sentences).",
  "commonMistakePairs": [
    { "wrong": "I have went to the store.", "right": "I have gone to the store. / I went to the store.", "explanation": "'have' needs the past participle 'gone', not 'went'." }
  ],
  "ccqs": [
    { "question": "Does the action continue to the present?", "answer": "Yes" },
    { "question": "Is the time of the action finished and in the past?", "answer": "No" }
  ],
  "guidedPractice": [
    {
      "prompt": "Complete: She _____ (live) here since 2010.",
      "type": "fill-in",
      "acceptableAnswers": ["has lived"],
      "explanation": "'since 2010' + third person singular → has lived."
    },
    {
      "prompt": "Rewrite in the present perfect: I started this book last week (and I am still reading it).",
      "type": "transformation",
      "acceptableAnswers": ["i have been reading this book since last week", "i have read this book since last week"],
      "explanation": "An action starting in the past and continuing → present perfect."
    },
    {
      "prompt": "Which sentence is grammatically correct?",
      "type": "choice",
      "options": ["A) I have seen him yesterday.", "B) I saw him yesterday.", "C) I have saw him yesterday.", "D) I seen him yesterday."],
      "acceptableAnswers": ["b", "b) i saw him yesterday", "i saw him yesterday"],
      "explanation": "With a finished time word 'yesterday', use the simple past 'saw'."
    }
  ]
}

**Guidelines:**
- This is ONE topic only — go deep, not broad.
- "signalWords": give 4-8 trigger words/phrases. Prefer ones that genuinely appear in the <source-text> when relevant; otherwise give the standard triggers for this structure.
- "forms": must show affirmative, negative, AND question forms (this completes the "Form" picture).
- "compareWith.structure": choose the ONE structure that HK students of this age most often confuse with this topic. Keep the comparison focused and concrete.
- "commonMistakePairs": give exactly 3 pairs of realistic errors Hong Kong students actually make. Each "wrong" must be a realistic student error, not an obviously absurd one.
- "ccqs": 2-3 Concept Checking Questions. Each must be answerable with a short yes/no or single phrase. The answer must be ≤ 5 words.
- "guidedPractice": exactly 3 items. Mix the types (at least one "fill-in" or "transformation", at least one "choice"). For "choice", provide exactly 4 options labeled A) B) C) D). Put ALL acceptable variants (lowercased) into "acceptableAnswers" — the option letter alone, the option text, and the bare answer. Items should test THIS topic's structure, not unrelated grammar.
- All Chinese MUST be in Traditional Chinese (繁體中文).
- ${age <= 11 ? "Keep all English simple and concrete; prefer everyday examples (school, family, food)." : age <= 15 ? "Examples may cover school life, travel, technology, and personal experience." : "Examples may use abstract topics, current affairs, and academic register."}
- Do NOT wrap the JSON in markdown code fences. Respond with ONLY the JSON object.`;
}

export function evaluateGrammarPracticePrompt(
  item: GrammarGuidedPracticeItem,
  userAnswer: string
) {
  return `A Hong Kong student learning English attempted a grammar practice item. Evaluate their answer.

Practice item:
- Prompt: ${item.prompt}
- Type: ${item.type}
${item.options ? `- Options: ${item.options.join(" | ")}` : ""}
- Known acceptable answers: ${item.acceptableAnswers.join(" | ")}
Student's answer: ${userAnswer || "(blank)"}

Decide whether the student's answer is acceptable (correct) and give brief, encouraging feedback.
Respond with ONLY a JSON object (no markdown, no code blocks):
{
  "correct": true,
  "feedback": "Short, friendly feedback (1-2 sentences). If wrong, explain the rule and give the right answer. Use Traditional Chinese (繁體中文) for a short closing hint if helpful."
}`;
}

export function generateGrammarQuizPrompt(text: string, age: number, topics: GrammarTopic[]) {
  const schoolLevel = age <= 11 ? "primary" : age <= 15 ? "secondary" : "dse";
  const topicSummaries = topics.map(t => `- ${t.name} (${t.id}): ${t.pattern}`).join("\n");

  return `Create a grammar quiz for a ${age}-year-old Hong Kong ${schoolLevel} student based on grammar structures found in this text.

<text>
${text}
</text>

<Grammar Topics to Test>
${topicSummaries}
</Grammar Topics to Test>

Generate 10 grammar quiz questions. You MUST respond with ONLY a valid JSON array, no markdown code blocks, no additional text.

[
  {
    "id": "gq1",
    "type": "identify",
    "topicId": "g1",
    "topicName": "Present Perfect Tense",
    "question": "Which grammar structure is used in this sentence: 'She has lived here for ten years'?",
    "questionZh": "這個句子使用了什麼語法結構？",
    "options": ["A) Simple Past", "B) Past Perfect", "C) Present Perfect", "D) Present Continuous"],
    "optionsZh": ["A) 一般過去式", "B) 過去完成式", "C) 現在完成式", "D) 現在進行式"],
    "correctAnswer": "C",
    "explanation": "The sentence uses 'has + past participle (lived)' which is the present perfect tense structure.",
    "explanationZh": "這個句子使用了 'has + 過去分詞 (lived)'，這是現在完成式的結構。",
    "points": 1
  },
  {
    "id": "gq2",
    "type": "fill-in",
    "topicId": "g1",
    "topicName": "Present Perfect Tense",
    "question": "Complete: She _____ (live) in Hong Kong since 2010.",
    "questionZh": "完成句子：She _____ (live) in Hong Kong since 2010.",
    "correctAnswer": "has lived",
    "explanation": "'Since 2010' indicates the present perfect tense. Use 'has lived' for third person singular.",
    "explanationZh": "'Since 2010' 表示現在完成式。第三人稱單數使用 'has lived'。",
    "points": 2
  },
  {
    "id": "gq3",
    "type": "error-spot",
    "topicId": "g1",
    "topicName": "Present Perfect Tense",
    "question": "Find and correct the grammar error: 'She have went to the store yesterday.'",
    "questionZh": "找出並改正語法錯誤：'She have went to the store yesterday.'",
    "options": ["A) She has gone to the store yesterday.", "B) She have went to the store.", "C) No error", "D) She went to the store yesterday."],
    "optionsZh": ["A) She has gone to the store yesterday.", "B) She have went to the store.", "C) 沒有錯誤", "D) She went to the store yesterday."],
    "correctAnswer": "D",
    "explanation": "With 'yesterday', use simple past 'went', not present perfect. Also 'have' doesn't agree with 'she'.",
    "explanationZh": "使用 'yesterday' 時，應使用一般過去式 'went'，而不是現在完成式。此外 'have' 與 'she' 不搭配。",
    "points": 1
  },
  {
    "id": "gq4",
    "type": "rewrite",
    "topicId": "g2",
    "topicName": "Passive Voice",
    "question": "Rewrite in passive voice: 'The teacher explained the lesson.'",
    "questionZh": "將以下句子改為被動語態：'The teacher explained the lesson.'",
    "correctAnswer": "The lesson was explained by the teacher.",
    "explanation": "Object becomes subject, verb becomes 'was + past participle', subject becomes 'by' phrase.",
    "explanationZh": "賓語變為主語，動詞變為 'was + 過去分詞'，主語變為 'by' 短語。",
    "points": 2
  }
]

**Question types (distribute evenly across topics):**
- "identify": Given a sentence, identify which grammar structure it uses. Must have options (A-D).
- "fill-in": Fill in the blank with the correct grammar form. No options. correctAnswer is the expected answer.
- "error-spot": Find and correct a grammar error. Must have options (A-D).
- "rewrite": Rewrite a sentence using a different grammar structure. No options. correctAnswer is one correct version.

**Guidelines:**
- Use sentences from the text when possible for identify and error-spot questions
- For error-spot: create realistic errors that Hong Kong students commonly make
- For rewrite: accept any grammatically correct answer (AI will evaluate)
- Points: identify/error-spot = 1, fill-in/rewrite = 2
- CRITICAL: For questions with options (identify, error-spot), the correct answer MUST be evenly distributed across ALL option positions (A, B, C, D). Do NOT bias toward A or B. Randomize the position of the correct answer for every question.
- CRITICAL: Do NOT reference "underlined" or "the underlined part" in any question. When you need to highlight a specific word or phrase within a sentence, wrap it in **double asterisks**. For example: "Identify the grammar structure used in **has lived** in this sentence: 'She has lived here for ten years.'"
- Chinese translations are REQUIRED for all questions
- Use Traditional Chinese (繁體中文) for all Chinese text
- Make questions age-appropriate

**Respond with ONLY the JSON array, no markdown, no code blocks.**`;
}

export function evaluateGrammarRewritePrompt(
  question: string,
  correctAnswer: string,
  userAnswer: string,
  maxPoints: number
) {
  return `Evaluate this grammar rewrite/fill-in answer for a Hong Kong student learning English.

Question: ${question}
Expected answer: ${correctAnswer}
Student's answer: ${userAnswer}
Maximum points: ${maxPoints}

Evaluate whether the student's answer is grammatically correct and addresses the question.
Respond with ONLY a JSON object (no markdown, no code blocks):
{
  "earnedPoints": <whole number 0 to ${maxPoints}>,
  "feedback": "<brief feedback in English explaining what was good and what could be improved>"
}

Guidelines:
- Award full points if the answer is grammatically correct even if different from expected
- Award partial points if partially correct
- Award 0 if completely wrong
- Keep feedback brief and encouraging`;
}

export function evaluateProofreadingCorrectionsPrompt(
  context: string,
  items: { id: string; line: string; wrong: string; expected: string[]; given: string }[]
) {
  return `A Hong Kong student is doing a content proofreading exercise. Each line is a summary of a text in which ONE word was replaced by a word that contradicts or distorts the original idea. The student must write the word that restores the correct idea.

Question: ${context}

Each item below shows the line (with the wrong word), the wrong word, the answer key (the original word(s) from the text), and the student's correction. The student's correction did not match the answer key exactly. Decide whether it is nevertheless acceptable.

Items:
${JSON.stringify(items, null, 2)}

Respond with ONLY a JSON object (no markdown, no code blocks) mapping each item id to a boolean:
{ "<id>": true | false }

Guidelines:
- true only if the student's word, put in place of the wrong word, makes the line express the same idea as the answer key (a genuine synonym or equivalent expression), is grammatically correct in that position, and is correctly spelled
- false if the meaning differs, is vague, still distorts the idea, is misspelled, or is the wrong word itself
- Do not accept an answer merely because it is plausible; it must preserve the text's idea`;
}

export function evaluateClozeOpenAnswersPrompt(
  context: string,
  items: { id: string; sentence: string; expected: string[]; given: string }[],
  kind: "cloze" | "sentence" = "cloze"
) {
  if (kind === "sentence") {
    return `A Hong Kong student is doing a sentence completion exercise (DSE style): the student finishes ONE statement with a short phrase in their own words, expressing the key idea from a reading text.

Question: ${context}

Each item below shows the statement with the blank marked as ____, the answer key (the model answer first, then other accepted answers), and the student's answer. The student's answer did not match the answer key exactly. Decide whether it is nevertheless acceptable.

Items:
${JSON.stringify(items, null, 2)}

Respond with ONLY a JSON object (no markdown, no code blocks) mapping each item id to a boolean:
{ "<id>": true | false }

Guidelines:
- true only if the student's answer, put in the blank, completes the statement so it expresses the same key idea as the answer key (a genuine paraphrase or equivalent wording), reads grammatically (part of speech, tense, number, agreement) and is correctly spelled
- false if it changes, weakens or only partly covers the key idea, is too vague, adds a wrong idea, is grammatically wrong in that position, is misspelled, or merely repeats words already in the statement
- Do not accept an answer merely because it is plausible; it must capture the same idea as the key`;
  }
  return `A Hong Kong student is doing an open cloze summary exercise (DSE style): each blank needs ONE word that completes the summary meaningfully and grammatically. The word is not necessarily in the original text.

Question: ${context}

Each item below shows the summary with the blank being judged marked as ____ (other blanks are shown as (i), (ii)...), the answer key (the model answer first, then other accepted answers), and the student's word. The student's word did not match the answer key exactly. Decide whether it is nevertheless acceptable.

Items:
${JSON.stringify(items, null, 2)}

Respond with ONLY a JSON object (no markdown, no code blocks) mapping each item id to a boolean:
{ "<id>": true | false }

Guidelines:
- true only if the student's single word, put in the blank, keeps the same meaning as the answer key, fits the grammar of the sentence (part of speech, tense, number, agreement) and is correctly spelled
- false if it is more than one word, changes or weakens the meaning, is grammatically wrong in that position, is misspelled, or is only loosely related
- Do not accept an answer merely because it is plausible; it must be a genuinely good fit`;
}

// ── Grammar Games AI prompts ─────────────────────────────────────────────────

/**
 * Generates additional Word Order Scramble sentences for each grammar topic.
 * Returns: GrammarScrambleChallenge[]
 */
export function generateGrammarScramblePrompt(topics: GrammarTopic[], age: number): string {
  const topicList = topics
    .map(t => `- id: "${t.id}", name: "${t.name}", pattern: "${t.pattern}", CEFR: ${t.cefrLevel}`)
    .join("\n");

  return `Generate Word Order Scramble challenges for a ${age}-year-old Hong Kong student learning English grammar.

Grammar topics identified in the text:
${topicList}

For each topic, generate 2 new example sentences that clearly demonstrate the grammar pattern. The sentences must NOT be taken from any previously seen text — they must be original.

Respond with ONLY a valid JSON array. No markdown, no code blocks.

[
  {
    "topicId": "<topic id from the list above>",
    "sentence": "<a complete, natural sentence of 6–14 words demonstrating the grammar pattern>",
    "hint": "<the pattern formula for this topic>"
  }
]

Guidelines:
- Each sentence must clearly and unambiguously illustrate the target grammar pattern
- Use vocabulary appropriate for age ${age}
- Sentences should be varied: different subjects, tenses within the pattern, contexts
- Generate exactly 2 sentences per topic
- Keep sentences between 6 and 14 words so they are manageable as word-chip puzzles
- Respond with ONLY the JSON array, no markdown, no code blocks`;
}

/**
 * Generates Grammar Workshop slot-fill challenges for each grammar topic.
 * Returns: GrammarWorkshopChallenge[]
 */
export function generateGrammarWorkshopPrompt(topics: GrammarTopic[], age: number): string {
  const topicList = topics
    .map(t => `- id: "${t.id}", name: "${t.name}", pattern: "${t.pattern}", commonMistakes: "${t.commonMistakes}"`)
    .join("\n");

  return `Generate Grammar Workshop slot-fill challenges for a ${age}-year-old Hong Kong student.

Grammar topics:
${topicList}

For each topic, create 2 slot-fill challenges. Each challenge has a sentence with one or two labelled blanks that the student must fill by selecting from a word bank. The word bank contains the correct answers plus plausible distractors targeting common Hong Kong student mistakes.

Respond with ONLY a valid JSON array. No markdown, no code blocks.

[
  {
    "topicId": "<topic id>",
    "template": "<sentence with blanks written as __[label]__ e.g. 'She __[auxiliary]__ finished her homework.'>",
    "slots": [
      { "label": "<label matching the blank in template>", "answer": "<correct word or phrase>" }
    ],
    "wordBank": ["<distractor 2>", "<correct answer 1>", "<distractor 1>", "<correct answer 2 if two slots>", "<distractor 3>"],
    "explanation": "<brief explanation of why the correct answer is right, in English>"
  }
]

Guidelines:
- Blank labels should be grammar role names: [auxiliary], [verb form], [preposition], [article], [conjunction], [connector], [modal]
- Word bank must contain all correct answers plus at least 3 distractors
- Distractors should be the exact wrong forms Hong Kong students commonly use (from commonMistakes)
- Shuffle the word bank (do not put correct answer first)
- Template must use __[label]__ format with double underscores
- Generate 2 challenges per topic
- Respond with ONLY the JSON array, no markdown, no code blocks`;
}

/**
 * Generates Error Surgery challenges — sentences with one deliberate grammar error.
 * Returns: ErrorSurgeryChallenge[]
 */
export function generateErrorSurgeryPrompt(topics: GrammarTopic[], age: number): string {
  const topicList = topics
    .map(t => `- id: "${t.id}", name: "${t.name}", pattern: "${t.pattern}", commonMistakes: "${t.commonMistakes}"`)
    .join("\n");

  return `Generate Error Surgery challenges for a ${age}-year-old Hong Kong student learning English grammar.

Grammar topics:
${topicList}

For each topic, generate 2 sentences. Each sentence contains exactly ONE deliberate grammar error related to that topic — specifically the kind of mistake Hong Kong students commonly make (see commonMistakes above). The student must identify the single erroneous word or short phrase and correct it.

Respond with ONLY a valid JSON array. No markdown, no code blocks.

[
  {
    "topicId": "<topic id>",
    "sentence": "<a complete sentence containing exactly one grammar error>",
    "errorWord": "<the exact erroneous word or short phrase as it appears in the sentence>",
    "correction": "<the correct replacement word or phrase>",
    "distractors": ["<wrong option 1>", "<wrong option 2>", "<wrong option 3>"],
    "explanation": "<brief explanation of the error and why the correction is right>"
  }
]

Guidelines:
- The errorWord must appear verbatim in the sentence with exact same casing; it may be one word or a short phrase (2–3 words max) when the error is inherently multi-word (e.g. "will rain" → "rains" for a conditional clause)
- Each sentence should have exactly ONE error — all other grammar must be correct
- Errors must be realistic, natural-sounding sentences (not obviously artificial)
- Use vocabulary appropriate for age ${age}
- The error should be clearly related to the grammar topic, not a spelling or vocabulary mistake
- Generate exactly 2 error sentences per topic
- distractors must be exactly 3 real words or short phrases of the same form as the correction — plausible alternatives that are grammatically wrong in this context (NOT the correction, NOT grammatical terms like "participle" or "agent", NOT meta-labels like "correct")
- Respond with ONLY the JSON array, no markdown, no code blocks`;
}

/**
 * Generates MCQ questions for Grammar Roulette and Grammar Duel (AI refresh).
 * Returns: GrammarGameQuestion[]
 */
export function generateGrammarQuestionsPrompt(topics: GrammarTopic[], age: number): string {
  const topicList = topics
    .map(t => `- id: "${t.id}", name: "${t.name}", pattern: "${t.pattern}", explanation: "${t.explanation}", commonMistakes: "${t.commonMistakes}"`)
    .join("\n");

  return `Generate multiple-choice grammar questions for a ${age}-year-old Hong Kong student.

Grammar topics:
${topicList}

Generate 4 questions per topic. Use these question types:
1. "Which sentence correctly uses [topic]?" — one correct + three wrong sentences (distractors target commonMistakes)
2. "Which word/phrase correctly completes this sentence?" — fill-in with 4 options
3. "Which situation calls for [topic] rather than an alternative?" — usage judgment
4. "Find the grammatically correct sentence" — one correct + three with typical HK student errors

Respond with ONLY a valid JSON array. No markdown, no code blocks.

[
  {
    "topicId": "<topic id>",
    "question": "<question text>",
    "options": ["<option A>", "<option B>", "<option C>", "<option D>"],
    "correctIndex": <0-3>,
    "explanation": "<brief explanation of why the correct answer is right>"
  }
]

Guidelines:
- Exactly 4 options per question, exactly one correct
- Distractors must be plausible — target specific errors from commonMistakes
- Questions should be clearly worded for age ${age}
- Vary question types across the 4 questions per topic
- Generate exactly 4 questions per topic
- Respond with ONLY the JSON array, no markdown, no code blocks`;
}

/**
 * Generates fill-the-gap MCQ challenges for the Grammar Galaxy 3D game.
 * Each challenge is one sentence with a single ___ gap and exactly 4 options.
 * Returns: GrammarGalaxyChallenge[]
 */
export function generateGrammarGalaxyPrompt(topics: GrammarTopic[], age: number): string {
  const topicList = topics
    .map(t => `- id: "${t.id}", name: "${t.name}", pattern: "${t.pattern}", commonMistakes: "${t.commonMistakes}"`)
    .join("\n");

  return `Generate fill-the-gap grammar challenges for Grammar Galaxy, a 3D space-runner game for a ${age}-year-old Hong Kong student learning English.

Grammar topics:
${topicList}

For each topic, create 4 challenges. Each challenge is ONE sentence with a single gap written as three underscores (___), plus 4 answer options and the index of the correct option. The player flies a spaceship through the gate labelled with the right answer.

Respond with ONLY a valid JSON array. No markdown, no code blocks.

[
  {
    "topicId": "<topic id from the list above>",
    "sentence": "<a complete, natural sentence with ONE gap written as ___ e.g. 'She ___ to school by bus every day.'>",
    "options": ["<option A>", "<option B>", "<option C>", "<option D>"],
    "correctIndex": <0-3>,
    "explanation": "<one short sentence explaining why the answer is right>"
  }
]

Guidelines:
- The sentence MUST contain exactly one gap, written as ___ (three underscores), and must be grammatically complete and natural once the gap is filled
- Exactly 4 options, exactly one correct; the correct option must fit the gap so the whole sentence reads naturally
- Distractors must be the same kind of word/phrase as the answer and target typical Hong Kong student errors from commonMistakes
- Keep options short (1–5 words) so they are readable on floating hologram cards
- Use vocabulary appropriate for age ${age}; vary subjects, tenses and contexts
- Generate exactly 4 challenges per topic
- Respond with ONLY the JSON array, no markdown, no code blocks`;
}

export function generateVisualizationPrompt(age: number, text: string, useChinese: boolean = false): string {
  const schoolLevel = age <= 11 ? "primary" : "secondary";
  const languageInstruction = useChinese
    ? "Use Traditional Chinese (繁體中文) for ALL text labels, captions, headings, and any readable text in the image."
    : "Use English for ALL text labels, captions, headings, and any readable text in the image.";
  return `You are generating an image to help a ${age}-year-old Hong Kong ${schoolLevel} student visualize the main ideas of a reading passage. Analyze the text below, determine its genre and nature, then create a vivid, educational image.

<text>
${text}
</text>

**Instructions:**
1. Analyze the genre and nature of the text above (e.g., informational/expository, narrative/story, children's literature/fable, literary/poetic, scientific, historical, etc.).
2. Choose the most fitting visual representation style:
   - **Infographic poster**: for informational, expository, scientific, or technical texts — organize key facts, data, and concepts into a visually appealing poster layout with sections, icons, and labels.
   - **Comic strip**: for narrative texts with dialogue, events, or story arcs — depict key scenes in a colorful comic strip format with speech bubbles and sequential panels.
   - **Cartoon**: for children's literature, fables, or light-hearted texts — create a fun, colorful cartoon-style illustration featuring characters and key plot elements.
   - **Painting**: for literary, poetic, emotional, or descriptive texts — create an artistic, evocative painting-style illustration that captures the mood and atmosphere.
3. The image must be:
   - **Colorful and visually engaging** — use vibrant colors that appeal to students
   - **Educational** — convey the main ideas, key concepts, and important details from the text
   - **Age-appropriate** — suitable for a ${age}-year-old student
   - **Clear and readable** — any text in the image should be legible and concise
    - **1K resolution (1280x720), 16:9 aspect ratio, PNG format**
4. ${languageInstruction}

Generate the image now.`;
}

/** Image-to-image "translation" prompt: instead of re-analyzing the text and
 *  composing a fresh image, the existing visualization is passed back to the
 *  image model, which must only translate its readable text and keep the
 *  composition (layout, characters, colors, style) otherwise identical. */
export function translateVisualizationPrompt(useChinese: boolean = false): string {
  const languageInstruction = useChinese
    ? "Translate ALL readable text in the image into Traditional Chinese (繁體中文)."
    : "Translate ALL readable text in the image into English.";
  return `You are given an existing educational visualization image that already depicts a reading passage. Redraw the SAME image with its text translated.

**CRITICAL RULES:**
1. ${languageInstruction}
2. This is a TRANSLATION edit, NOT a regeneration. Keep the composition EXACTLY the same: the same layout, panels/sections, characters, objects, icons, colors, art style, and aspect ratio.
3. Do NOT add, remove, merge, or reorder any visual elements. Every label, caption, heading, and speech bubble stays in its same position — only its language changes.
4. Keep translated labels concise and legible; shrink font size slightly if needed rather than overflowing the original label area.
5. If an element contains no readable text, reproduce it unchanged.
6. **1K resolution (1280x720), 16:9 aspect ratio, PNG format**

Output the edited image now.`;
}

// ─── Writing Assessment (handwritten/scanned essay error correction) ──────────────

/**
 * System prompt for the OCR step. It deliberately redefines the model as a
 * mechanical transcriber (NOT a teacher/marker): vision models default to
 * helpfully returning clean, corrected text, which would erase the very
 * mistakes the essay is about to be checked for.
 */
export function transcriberSystemPrompt(): string {
  return `You are a high-fidelity document transcription engine. You are NOT a teacher, editor or proofreader. Your only job is a literal, character-by-character (diplomatic) transcription of the page image.

The text you produce is the evidence for a later grammar check, so every spelling mistake, grammar mistake, wrong word, missing word, odd capital letter and missing or wrong punctuation mark written by the student MUST appear in your output exactly as written.

Rules:
1. FIDELITY OVER FLUENCY. Copy exactly what is on the page. A misspelling or grammar error that you reproduce faithfully is a CORRECT transcription. Silently fixing it is a FAILURE.
2. NEVER NORMALISE. Do not correct spelling, grammar, tense, articles, prepositions, plurals, word choice, capitalisation or punctuation. Do not add a missing word, remove an extra one, or reorder anything. Do not "complete" a half-written word.
3. NEVER GUESS FROM CONTEXT. Read each word from the pen strokes, not from what the sentence "should" say. If a word is only readable because the surrounding sentence makes it obvious, but the letters on the page say something else, write the letters on the page.
4. UNREADABLE TEXT. If a word or part of a word cannot be read from the strokes, write ${LANGUAGE_CHECK_ILLEGIBLE_MARKER} in its place. Use ${LANGUAGE_CHECK_ILLEGIBLE_MARKER} only when you truly cannot tell; never use it for a word that is merely misspelt.
5. NO CHAT. Output ONLY the transcription: no introduction, no notes, no explanations, no markdown, no code fences.

Examples (described in words; do not copy their wording into your output):
- The page reads "I have many informations about it." -> output exactly: I have many informations about it.   (NOT "information")
- The page reads "I very like playing basketball with my freinds." -> output exactly: I very like playing basketball with my freinds.   (NOT "I really like ... friends")
- The page reads "We discuss about the problem yesterday" with no full stop -> output exactly: We discuss about the problem yesterday   (NOT "discussed", NOT "problem.")
- The page reads "she dont know wat to do" in lower case -> output exactly: she dont know wat to do   (do not add apostrophes, capitals or a full stop)
- The page has one smudged word in "I went to the ??? with my family" -> output: I went to the ${LANGUAGE_CHECK_ILLEGIBLE_MARKER} with my family`;
}

export function extractHandwrittenEssayPrompt(): string {
  return `Transcribe the handwritten or scanned student essay in this image into digital text.

**This is a verbatim transcription. The essay will be checked for language errors afterwards, so the student's mistakes MUST be preserved.**

**Instructions:**
- Copy every word exactly as the student wrote it, including misspellings.
- **Do NOT correct spelling, grammar, punctuation, capitalisation or word choice** - even when something is clearly wrong or the sentence is obviously missing a word. Never "fix", complete or improve the text.
- Read the letters actually written; do not replace a word with the one you expect from context.
- Preserve the title (if any) as the first line.
- **Preserve paragraph breaks:** separate paragraphs with ONE blank line. Treat an indented new line or a clearly larger gap between lines as a new paragraph. Join lines that merely wrap inside the same paragraph into one continuous line.
- Ignore line numbers or word counts in the margin, page numbers, teacher marks, ticks, crosses and corrections written in a different colour by a marker.
- Where the student crossed out a word, omit the crossed-out word (keep any replacement the student wrote in its place).
- **Handwritten insertions (carets):** students often add words they left out by writing a small insertion mark where the words belong and writing the extra words just above or just below that line of text. The mark is a caret "^" (also written "∧" or "Λ", usually under the line) or a small "v"/"V"-shaped tick (often above the line, pointing down at the gap). Place the inserted words into the sentence at the exact position the mark points to, in reading order, as part of the same line - and do NOT output the mark itself or leave the words on a separate line. The inserted words may appear above or below the line, and a sentence may be inserted between two sentences the same way. This is the student's own deliberate edit, so applying it is faithful; still copy the inserted words exactly as written and do not correct them or the sentence around them. Examples (described in words): the line reads "Thank you [caret] your feedback." with "for" written above the caret -> output: Thank you for your feedback.; the line reads "It [v-tick] not good enough as [caret] proof." with "was" above the first tick and "a" above the second caret -> output: It was not good enough as a proof.; the line reads "The reason [caret] was our booking was full." with "for the mistake" written below the caret -> output: The reason for the mistake was our booking was full.
- If an extra word is written above or below a line with no insertion mark pointing to a place, use your best judgement of where it was meant to go; if the position is truly unclear, put it where it most plausibly belongs by position along the line rather than dropping it.
- If a word is genuinely unreadable, write ${LANGUAGE_CHECK_ILLEGIBLE_MARKER} instead of guessing.
- Do not add any commentary, headings or explanations.
- Respond with ONLY the transcribed text.`;
}

/**
 * Second pass: the model sees the image plus its own draft and must revert
 * any place where the draft silently "fixed" the student's writing.
 */
export function verifyTranscriptionPrompt(draft: string): string {
  return `Below is a DRAFT transcription of the handwritten page in the image. Drafts made by AI often silently correct the writer's mistakes. Your job is to make the transcription faithful again.

Compare the draft with the image, word by word. Wherever the draft differs from what is actually written on the page because it fixed a spelling mistake, grammar error, wrong word, missing or extra word, tense, plural, article, preposition, capitalisation or punctuation, change the draft back to exactly what the page says. Also fix any word the draft got wrong or skipped. Do NOT correct anything the student got wrong, and do not improve the text.

Keep the same format: title (if any) on the first line, ONE blank line between paragraphs, wrapped lines joined within a paragraph, crossed-out words omitted, margin numbers and teacher marks ignored. Words the student inserted above or below a line with a caret (^, ∧, Λ) or a small v-shaped mark must stay merged into the sentence at the marked position (the mark itself is not written out) - never move them to a separate line or drop them. Use ${LANGUAGE_CHECK_ILLEGIBLE_MARKER} only for words that truly cannot be read.

Output ONLY the complete final transcription of the whole page - no commentary, no list of changes, no markdown, no code fences.

<draft>
${draft}
</draft>`;
}

/**
 * Writing-task block shared by the check and assessment prompts. The topic,
 * essay type and (optional) question image tell the marker what the student
 * was asked to do, so register, format and relevance are judged against the
 * task instead of guessed. Empty string when no task context exists (essays
 * checked before the Topic Library existed).
 */
export function languageCheckTaskBlock(task?: LanguageCheckTask): string {
  if (!task) return "";
  const topic = task.topic?.trim();
  const type = task.essayType
    ? LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE[task.essayType]
    : undefined;
  if (!topic && !type && !task.questionImage) return "";
  const lines: string[] = ["## Writing task the student was answering"];
  if (task.title?.trim()) lines.push(`Title: ${task.title.trim()}`);
  if (type) lines.push(`Essay type: ${type.label}\n${type.guidance}`);
  if (topic) lines.push(`Topic / instructions given to the student:\n<topic>\n${topic}\n</topic>`);
  if (task.questionImage)
    lines.push(
      "The question paper is attached as an image. Read it carefully; it is part of the task (text type, audience, purpose, content points, stimulus material).",
    );
  lines.push(
    "Use the task to judge: whether the register, tone, format and text type fit what was asked (flag a mismatch under the register category, e.g. a casual voice in a formal letter, or missing letter/report conventions); and whether wording suits the stated audience and purpose. Still report ONLY language issues - do not mark content, relevance or organisation as errors, and never rewrite the student's ideas to fit the topic.",
  );
  return lines.join("\n\n");
}

export function languageCheckSystemPrompt(): string {
  return `You are an experienced English teacher and HKDSE English Language Paper 2 (Writing) marker for Hong Kong secondary students (S4-S6). Today is {now}.

You mark ESL/EFL learners' writing the way a good teacher does, in TWO clearly separated tiers.

## Tier 1 - Errors (must fix)
Things that are objectively wrong: grammar, wrong word, spelling, punctuation, capitalisation, broken sentences.
- **Minimal edits.** Change only what is wrong. Keep the student's meaning, ideas and voice. Never add content.
- **Only genuine errors.** If you are not confident something is wrong, leave it. Do not flag acceptable variation (British/American spelling, optional commas, stylistic choices).
- **Phrase-level spans.** When adjacent words form one error, mark the whole phrase as one correction.
- **Explain the rule** in 1-2 sentences: the underlying rule and why this case breaks it. Never just say "wrong".
- Typical Hong Kong learner errors: subject-verb agreement (third-person -s, "there is/are"), tense and time-frame slips, missing/wrong articles, countable/uncountable nouns ("informations", "advices"), prepositions ("discuss about", "arrive at/in"), word form (success/successful), missing subjects or copulas, run-ons and comma splices, fragments, weak or wrong connectors.

## Tier 2 - Expression (suggestions to improve clarity and style)
Text that is grammatically acceptable but a reader would find unclear, unnatural or wordy, OR where a clearly better phrasing exists. This is "go beyond correctness" feedback:
- **unclear-phrasing** - confusing, vague, ambiguous or awkward; the reader has to re-read or guess the meaning.
- **chinglish** - a literal translation from Chinese (Cantonese/Mandarin) that no English speaker would say, even if each word is correct (e.g. "open the light", "learn knowledge", "give me a deep impression", "I very like it", "add oil", "have a good time to play", "according to my opinion", "the people who are old", "more and more many").
- **concision** - wordy, padded, circular or roundabout phrasing that a shorter structure expresses better ("due to the fact that", "in my personal opinion I think", "Because of the reason that").
- **vocabulary-upgrade** - a correct but plain, vague or overused word/phrase ("good", "bad", "very important", "a lot of", "get", "thing", "big problem") where a more precise, higher-register word would raise the tone. Only suggest it when the upgrade is clearly better AND appropriate for an S4-S6 writer.

Expression rules:
- **Be selective.** Quality over quantity. Flag only the most valuable improvements: roughly at most one suggestion per 40-60 words of essay, and fewer for short or already-strong writing. Never pile suggestions onto a sentence that already has an error; fix the error first.
- **Preserve the student's intended meaning.** The rewrite must say what the student meant, not what you would have written. Do not add ideas, opinions or details.
- **Keep it attainable.** The rewrite should sound like a strong S5-S6 student, not a professional writer. No obscure or ornate words.
- Do not "improve" something that is already natural and clear, and do not flag the same pattern more than twice in one essay (mention the pattern once in the explanation instead).
- **Provide "alternatives"**: 1-3 other genuinely different drop-in phrasings (different structure or word choice, not trivial variants) so the student can pick the one that fits their voice. The main "correction" is your best option.
- **Pedagogical note** (this is the most important part). In 1-3 sentences explain WHY, from the reader's point of view:
  - for unclear-phrasing: what the reader would misunderstand or struggle with;
  - for chinglish: that it is a word-for-word translation, what the Chinese pattern is, and what English actually says ("English says X, not Y");
  - for concision: which words add nothing and what the shorter structure is;
  - for vocabulary-upgrade: what the plain word fails to convey (precision, tone, strength) and what the better word adds.
  Never be condescending; frame these as ways to sound more natural and polished.

## General
- Use Traditional Chinese (繁體中文, Hong Kong written style) for the Chinese explanations.
- Never invent a problem to reach a quota. A clean, natural essay deserves few or no suggestions.`.replace(
    "{now}",
    new Date().toLocaleDateString(i18next.language),
  );
}

export function languageCheckPrompt(
  paragraphs: { index: number; text: string }[],
  task?: LanguageCheckTask,
): string {
  const numbered = paragraphs.map((p) => `[Paragraph ${p.index}]\n${p.text}`).join("\n\n");
  const taskBlock = languageCheckTaskBlock(task);
  return `${taskBlock ? `${taskBlock}\n\n` : ""}Check the following student essay. Report Tier 1 errors AND Tier 2 expression suggestions as described in your instructions. The essay is split into numbered paragraphs.

<essay>
${numbered}
</essay>

Return a JSON array. Each element describes ONE item:

{
  "paragraph": 1,
  "before": "the 2-4 words immediately before the item (empty string if it starts the paragraph)",
  "original": "the exact text copied character-for-character from the paragraph",
  "correction": "the text that replaces 'original' (empty string to delete it)",
  "category": "one of the categories below",
  "explanation": "concise English pedagogical note (the rule for errors; the reader-focused 'why' for expression items)",
  "explanationZh": "the same note in Traditional Chinese (繁體中文)",
  "alternatives": ["other phrasing 1", "other phrasing 2"]
}

"alternatives" is ONLY for Tier 2 categories (1-3 genuinely different options). For Tier 1 categories use [].

**Tier 1 categories (errors):**
- "subject-verb-agreement" - verb does not agree with its subject
- "tense" - wrong tense or inconsistent time frame
- "article" - missing, unnecessary or wrong a/an/the
- "plural-countable" - wrong plural form or countable/uncountable misuse
- "preposition" - wrong, missing or unnecessary preposition
- "pronoun" - wrong pronoun form or unclear/inconsistent reference
- "word-form" - wrong part of speech or word form (e.g. success/successful)
- "word-choice" - a word that is wrong for the meaning
- "collocation" - an ungrammatical or clearly wrong word combination (use "chinglish" instead if it is a literal translation from Chinese)
- "register" - too informal for formal writing
- "redundancy" - a clearly unnecessary repeated word (use "concision" for wordy phrasing)
- "fragment" - incomplete sentence
- "run-on" - run-on sentence or comma splice
- "missing-element" - missing subject, verb, or other essential element
- "word-order" - words in the wrong order
- "connector" - missing, wrong or weak linking word / cohesion
- "spelling" - misspelt word
- "punctuation" - wrong or missing punctuation
- "capitalisation" - wrong capital or lower-case letter

**Tier 2 categories (expression suggestions):**
- "unclear-phrasing" - grammatical but confusing, vague or awkward
- "chinglish" - literal translation from Chinese that sounds unnatural
- "concision" - wordy or roundabout; a shorter structure is better
- "vocabulary-upgrade" - correct but plain/imprecise; a more precise or higher-register word is clearly better

**Rules:**
- "original" MUST be an exact, contiguous substring of the paragraph (same spelling, spacing and punctuation). Never paraphrase it. Keep it as short as possible while still covering the issue; for Tier 2 it may be a phrase or clause, but never a whole paragraph.
- Items must not overlap each other. If a Tier 2 suggestion would overlap a Tier 1 error, report only the Tier 1 error.
- A Tier 2 "correction" must keep the student's meaning and must differ meaningfully from "original".
- If a word or phrase is marked ${LANGUAGE_CHECK_ILLEGIBLE_MARKER}, ignore it: never report it and never include it inside an "original" span.
- If there is nothing to report, return [].
- Respond with ONLY the JSON array - no markdown fences, no commentary.`;
}

export function getSystemPrompt(): string {
  return systemInstruction.replace("{now}", new Date().toLocaleDateString(i18next.language));
}

// ─── AI reading-text generator ────────────────────────────────────────────────

/**
 * Maps a student's age to a target CEFR band and an approximate Flesch-Kincaid
 * grade-level range. Based on the research that FK scores of 60-70 correspond
 * to grade 8-9, matching learners around 13-15 years old. Extends the spec's
 * table (10-18) down to age 8 for primary students.
 */
export interface AgeLevelMapping {
  cefr: CEFRLevel;
  fkMin: number;
  fkMax: number;
}

export function getAgeLevelMapping(age: number): AgeLevelMapping {
  if (age <= 9) return { cefr: "A1", fkMin: 1, fkMax: 3 };
  if (age <= 12) return { cefr: "A2", fkMin: 3, fkMax: 5 };
  if (age <= 14) return { cefr: "B1", fkMin: 5, fkMax: 7 };
  if (age <= 16) return { cefr: "B2", fkMin: 7, fkMax: 9 };
  return { cefr: "C1", fkMin: 9, fkMax: 11 };
}

/** Ordered CEFR levels, used to step up/down for the "regenerate at level" flow. */
export const CEFR_ORDER: CEFRLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

/** Shifts a CEFR level by one band in the given direction, clamped at the ends. */
export function shiftCefrLevel(level: CEFRLevel, direction: "easier" | "harder"): CEFRLevel {
  const idx = CEFR_ORDER.indexOf(level);
  if (idx === -1) return level;
  const next = direction === "easier" ? Math.max(0, idx - 1) : Math.min(CEFR_ORDER.length - 1, idx + 1);
  return CEFR_ORDER[next];
}

export const READING_TEXT_TYPES = [
  { id: "article", labelKey: "reading.aiGenerate.textTypes.article" },
  { id: "report-informational", labelKey: "reading.aiGenerate.textTypes.reportInformational" },
  { id: "blog-post", labelKey: "reading.aiGenerate.textTypes.blogPost" },
  { id: "review", labelKey: "reading.aiGenerate.textTypes.review" },
  { id: "email-letter", labelKey: "reading.aiGenerate.textTypes.emailLetter" },
  { id: "editorial-argumentative", labelKey: "reading.aiGenerate.textTypes.editorialArgumentative" },
  { id: "interview", labelKey: "reading.aiGenerate.textTypes.interview" },
  { id: "short-story", labelKey: "reading.aiGenerate.textTypes.shortStory" },
  { id: "advertisement-brochure", labelKey: "reading.aiGenerate.textTypes.advertisementBrochure" },
  { id: "notice-announcement", labelKey: "reading.aiGenerate.textTypes.noticeAnnouncement" },
  { id: "profile-feature", labelKey: "reading.aiGenerate.textTypes.profileFeature" },
] as const;

export type ReadingTextType = (typeof READING_TEXT_TYPES)[number]["id"];

export const READING_TEXT_LENGTHS = [250, 400, 550, 700, 850, 1000, 1150] as const;

export interface GenerateReadingTextArgs {
  age: number;
  cefrLevel: CEFRLevel;
  topic: string;
  description?: string;
  textTypeId: ReadingTextType;
  textTypeLabel: string;
  wordCount: number;
}

/**
 * Builds the user prompt for AI reading-text generation. Adapted from the
 * EFL-materials-writer research prompt: combines an explicit CEFR band with
 * concrete vocabulary/grammar/sentence-length rules and a self-check step,
 * then requests structured JSON output (title, body, metadata) for easy
 * rendering and quality control.
 */
export function generateReadingTextPrompt(args: GenerateReadingTextArgs): string {
  const { age, cefrLevel, topic, description, textTypeLabel, wordCount } = args;
  const mapping = getAgeLevelMapping(age);

  const grammarGuidance =
    cefrLevel === "A1" || cefrLevel === "A2"
      ? "simple and compound sentences; present/past/future simple; basic modals (can, must, should); basic comparisons."
      : cefrLevel === "B1"
        ? "patterns typical of A2 plus: present perfect; first and second conditional; relative clauses; reported speech; basic passive."
        : "patterns typical of B1 plus: passive voice; third conditional; complex clause combinations; a wider range of modals.";

  const sentenceLengthGuidance =
    cefrLevel === "A1" || cefrLevel === "A2" || cefrLevel === "B1"
      ? "Average 10-15 words per sentence, varying naturally rather than uniformly."
      : "Average 15-20 words per sentence, varying naturally rather than uniformly.";

  const descriptionBlock = description?.trim()
    ? `\nADDITIONAL DIRECTION FROM THE STUDENT/TEACHER:\n${description.trim()}\n`
    : "";

  return `You are an expert EFL materials writer creating a reading text for a Hong Kong secondary school student.

INPUTS:
- Age: ${age}
- CEFR level: ${cefrLevel} (auto-mapped from age, user-adjustable)
- Topic/theme: ${topic}
- Text type: ${textTypeLabel}
- Target length: ${wordCount} words (+/-10%)
${descriptionBlock}
WRITING RULES:
1. Vocabulary: Use only words at or below ${cefrLevel} according to the English Vocabulary Profile / CEFR word lists. You may introduce up to 5 new words above this level only if they are essential to the topic; if used, list every one of them in the "new_vocabulary" field.
2. Grammar: Restrict sentence structures to patterns typical of ${cefrLevel} (e.g., ${grammarGuidance}).
3. Sentence length: ${sentenceLengthGuidance}
4. Avoid cultural references unfamiliar to a Hong Kong teenager unless clearly explained in context.
5. Structure the text appropriately for ${textTypeLabel} (e.g., report/informational: clear heading + organized body; short story: setup, complication, resolution; blog post: informal tone, first person; email/letter: greeting, body, sign-off; editorial/argumentative: claim, reasons, conclusion; interview: question-and-answer turns; advertisement/brochure: catchy headline, persuasive points; notice/announcement: clear who/what/when/where; profile/feature: engaging opening, key facts, closing).
6. Make the topic "${topic}" engaging and age-appropriate for a ${age}-year-old, avoiding mature, violent, or culturally biased content.
7. Prefer settings, names, and references that feel natural to a Hong Kong or broader Asian context when relevant, without stereotyping.

SELF-CHECK BEFORE OUTPUT:
- Re-read the text and confirm vocabulary and grammar match ${cefrLevel}.
- Estimate the Flesch-Kincaid grade level; the target range for ${cefrLevel} is roughly ${mapping.fkMin}-${mapping.fkMax}. If your text deviates significantly, revise to simplify or enrich accordingly.
- Confirm the word count is within ${wordCount} +/-10%.

OUTPUT FORMAT (valid JSON only, no markdown code blocks, no additional text):
{
  "title": "string",
  "text_type": "${textTypeLabel}",
  "cefr_level": "${cefrLevel}",
  "word_count": integer,
  "estimated_fk_grade": number,
  "new_vocabulary": ["word1", "word2"],
  "body": ["paragraph1", "paragraph2", "..."]
}

Respond with ONLY the JSON object, no markdown, no code blocks, no commentary.`;
}


// ─── Writing Assessment: learn from your mistakes ────────────────────────────────

interface LearnerProfile {
  label: string;
  cefr: string;
  maxWords: number;
  style: string;
  contexts: string;
}

export function learnerProfile(age: number): LearnerProfile {
  const { cefr } = getAgeLevelMapping(age);
  if (age <= 9) {
    return {
      label: `Primary ${age - 5} (age ${age})`,
      cefr,
      maxWords: 8,
      style:
        "Explain in one or two very short sentences. Use only everyday words a young child knows. Avoid grammar jargon except: word, sentence, verb (action word), noun (naming word), capital letter, full stop. Be warm and playful.",
      contexts: "family, pets, food, toys, playground, school day",
    };
  }
  if (age <= 12) {
    return {
      label: age <= 11 ? `Primary ${age - 5} (age ${age})` : `Secondary 1 (age ${age})`,
      cefr,
      maxWords: 12,
      style:
        "Explain in short, concrete sentences. Basic terms are fine (subject, verb, noun, past tense, plural) but define any other term in plain words. Encouraging tone.",
      contexts: "hobbies, weekend trips, school clubs, sports, friends, festivals in Hong Kong",
    };
  }
  if (age <= 14) {
    return {
      label: `Secondary ${age - 11} (age ${age})`,
      cefr,
      maxWords: 16,
      style:
        "Explain clearly and briefly. Standard grammar terms are fine. Show the pattern, then the reason.",
      contexts: "school events, technology, travel, community activities, environment, social media",
    };
  }
  if (age <= 16) {
    return {
      label: `Secondary ${age - 11} (age ${age})`,
      cefr,
      maxWords: 22,
      style:
        "Explain precisely, like a good HKDSE preparation teacher: rule, reason, exam-relevant tip. Use correct grammar terminology.",
      contexts:
        "HKDSE-style writing tasks: letters, proposals, articles, speeches, reviews, reports on youth, work, environment and technology",
    };
  }
  return {
    label: age >= 18 ? `DSE level (age ${age})` : `Secondary 6 (age ${age})`,
    cefr,
    maxWords: 28,
    style:
      "Explain with nuance: rule, exceptions, register and effect on the reader. Assume solid grammar terminology and aim at top-band exam writing.",
    contexts:
      "HKDSE Paper 2 tasks and abstract topics: social issues, education, ethics, technology, public policy, formal and semi-formal registers",
  };
}

export function learnSystemPrompt(): string {
  return `You are a gifted English language teacher for Hong Kong students whose first language is Cantonese. Today is {now}. You are building a short, personalised learning unit from the mistakes a student made in their own essay.

Teaching principles you ALWAYS follow:
1. Teach from the learner's own errors first, then widen: notice the pattern -> understand the rule and the reason -> practise with support -> use it independently.
2. Be accurate. Every model sentence, option and answer you write MUST be perfectly correct standard English (British spelling). A wrong "correct answer" harms the learner more than no exercise.
3. Be specific and concrete. Short rule + contrasting examples beat long explanations. Show the typical Cantonese/Chinese-transfer cause of the mistake where relevant ("English says X; Chinese would say Y").
4. Match the learner's level exactly (given in each task): vocabulary, sentence length, grammar terminology, topics and tone.
5. Be encouraging and never condescending. Mistakes are information.
6. Use Traditional Chinese (繁體中文, Hong Kong written style) for every "Zh" field; keep English examples, options, sentences and passages in English.
7. Respond with ONLY the requested JSON - no markdown fences, no commentary.`.replace(
    "{now}",
    new Date().toLocaleDateString(i18next.language),
  );
}

function formatLearnerErrors(samples: LearnErrorSample[]): string {
  if (samples.length === 0) return "(none recorded)";
  return samples
    .map(
      (s, i) =>
        `${i + 1}. In: "${s.sentence}"\n   Wrong: "${s.original}" -> Right: "${s.correction || "(delete)"}"${
          s.explanation ? `\n   Note: ${s.explanation}` : ""
        }`,
    )
    .join("\n");
}

export function learnLessonPrompt(args: {
  category: LanguageCheckCategory;
  categoryLabel: string;
  age: number;
  samples: LearnErrorSample[];
  mistakeCount: number;
}): string {
  const { category, categoryLabel, age, samples, mistakeCount } = args;
  const profile = learnerProfile(age);
  const expression = isExpressionCategory(category);
  return `Write ONE mini-lesson on "${categoryLabel}" for this learner.

<learner>
Level: ${profile.label} - target CEFR ${profile.cefr}
Explanation style: ${profile.style}
Example sentences: at most ${profile.maxWords} words each, topics such as ${profile.contexts}.
</learner>

<teaching-scope>
${LEARN_CATEGORY_FOCUS[category]}
</teaching-scope>

<learner-mistakes count="${mistakeCount}">
${formatLearnerErrors(samples)}
</learner-mistakes>
${
  expression
    ? "\nThis is an EXPRESSION topic: the learner's sentences were grammatical, but unclear, unnatural or improvable. Teach how to recognise the weakness and how to choose a clearer, more natural alternative; do not call the originals 'errors'.\n"
    : ""
}
Return ONE JSON object with exactly this shape:

{
  "title": "Short lesson title in English",
  "titleZh": "繁體中文標題",
  "summary": "ONE sentence: the single most important idea of this lesson",
  "summaryZh": "繁體中文",
  "whyItMatters": "1-2 sentences: what goes wrong for the reader/examiner if this is ignored",
  "whyItMattersZh": "繁體中文",
  "rules": [
    {
      "heading": "Short name of rule 1",
      "headingZh": "繁體中文",
      "explanation": "The rule and the reason, at the learner's level (${age <= 9 ? "1-2 short sentences" : "2-3 sentences"})",
      "explanationZh": "繁體中文",
      "pattern": "A compact formula or memory aid, e.g. 'he / she / it + verb-s'; '' if none fits",
      "examples": ["Correct example sentence 1", "Correct example sentence 2"]
    }
  ],
  "contrasts": [
    { "wrong": "A realistic learner mistake", "right": "Its correction", "why": "One short sentence of explanation", "whyZh": "繁體中文" }
  ],
  "chineseTransfer": { "explanation": "Why Cantonese/Chinese speakers make this mistake and what English does differently; '' if there is no real transfer cause", "explanationZh": "繁體中文" },
  "tips": [ { "tip": "A practical self-check or memory trick the learner can use while writing", "tipZh": "繁體中文" } ]
}

Requirements:
- "rules": ${age <= 9 ? "1-2" : "2-4"} rules, most important first. Each must have 2-3 correct "examples" that highlight the target item by showing it in the sentence (do not use markup).
- "contrasts": 3-4 pairs. At least ONE pair must be built from the learner's own mistakes above (adapt it so it is a clean, single-error sentence). The rest are other realistic errors Hong Kong learners make with this topic. "wrong" must contain exactly one error of this topic; "right" fixes only that error.
- "tips": 2-3 short, actionable checks (e.g. "After writing, circle every verb and ask: who does this?").
- Keep ALL English at the learner's level. Do not mention that you are an AI. Do not include the learner's name.
- Double-check that every "right", every example and every pattern is correct English.`;
}

export function learnExercisePlan(args: {
  category: LanguageCheckCategory;
  phase: "practice" | "quiz";
  age: number;
}): { count: number; types: LearnExerciseType[] } {
  const { category, phase, age } = args;
  let types = [...LEARN_CATEGORY_TYPES[category]];
  // Quizzes are scored instantly and without hints, so only formats that can
  // be graded exactly are used.
  if (phase === "quiz") {
    types = types.filter((t) => t !== "rewrite" && t !== "compose");
  }
  // Young learners get shorter, simpler formats.
  if (age <= 9) {
    types = types.filter((t) => t !== "compose" && t !== "proofread");
  }
  if (types.length === 0) types = ["choice"];
  const count =
    phase === "practice" ? (age <= 9 ? 5 : 7) : age <= 9 ? 5 : 6;
  return { count, types };
}

const EXERCISE_SPECS: Record<LearnExerciseType, string> = {
  choice: `{ "type": "choice", "question": "Prompt or sentence with the gap shown as ___ (e.g. 'My brother ___ football every day.')", "options": ["3-4 options"], "answer": "the correct option, copied EXACTLY from options", "hint": "...", "explanation": "...", "explanationZh": "..." }
   - Exactly ONE option is correct. Distractors are realistic learner errors of this topic (never silly or also-correct).`,
  "fill-blank": `{ "type": "fill-blank", "sentence": "A sentence with 1-2 gaps written as ___ ", "answers": [["accepted fill for gap 1", "another accepted fill"], ["accepted fill for gap 2"]], "hint": "e.g. the base word in brackets", "explanation": "...", "explanationZh": "..." }
   - "answers" has ONE array per gap, listing EVERY fill that is correct for it (include contractions/variants). Put the base word in the hint (or in brackets in the sentence) when more than one fill could fit.`,
  reorder: `{ "type": "reorder", "context": "Optional one-line situation that fixes the intended meaning ('' if the words make it obvious)", "answer": "The complete correct sentence, ${"5-12"} words, with its capital letter and final punctuation", "alternatives": ["Other complete sentences that are also correct with the same words"], "hint": "...", "explanation": "...", "explanationZh": "..." }
   - Use only when the word order really is the point. List all valid orderings in "alternatives".`,
  "error-correction": `{ "type": "error-correction", "passage": "1-2 sentences containing EXACTLY ONE error of this topic", "errors": [ { "wrong": "the exact wrong words copied from the passage (1-3 words)", "right": ["accepted correction", "another accepted correction"], "explanation": "...", "explanationZh": "..." } ], "hint": "...", "explanation": "", "explanationZh": "" }
   - For a MISSING word, set "wrong" to the neighbouring word(s) and "right" to those words plus the missing word (e.g. wrong "to shop" -> right "to the shop"). For an UNNECESSARY word, "right" is the words without it.`,
  proofread: `{ "type": "proofread", "passage": "A natural 3-5 sentence paragraph (a diary entry, message or short article) containing 3-4 errors of this topic", "errors": [ { "wrong": "exact words from the passage", "right": ["accepted correction"], "explanation": "...", "explanationZh": "..." } ], "hint": "e.g. how many errors to find", "explanation": "", "explanationZh": "" }
   - Every "wrong" must appear exactly as written in the passage; errors must not overlap; the passage must contain NO other mistakes.`,
  rewrite: `{ "type": "rewrite", "instruction": "Clear instruction, e.g. 'Rewrite the sentence correctly.' / 'Combine the two sentences using although.'", "source": "The sentence(s) to rewrite", "answers": ["Every fully correct rewrite you can think of (2-4)"], "criteria": "What a correct rewrite MUST achieve (used to judge answers you did not list)", "hint": "...", "explanation": "...", "explanationZh": "..." }`,
  compose: `{ "type": "compose", "instruction": "A short writing task for 1-2 sentences in a concrete situation that needs this topic", "criteria": "A short checklist of what a good answer must show", "modelAnswer": "One model answer at the learner's level", "hint": "...", "explanation": "", "explanationZh": "" }`,
};

export function learnExercisesPrompt(args: {
  category: LanguageCheckCategory;
  categoryLabel: string;
  phase: "practice" | "quiz";
  age: number;
  count: number;
  types: LearnExerciseType[];
  samples: LearnErrorSample[];
  lessonSummary: string;
  rules: string[];
  avoid: string[];
}): string {
  const { category, categoryLabel, phase, age, count, types, samples, lessonSummary, rules, avoid } = args;
  const profile = learnerProfile(age);
  const specs = types.map((t) => `- ${t}: ${EXERCISE_SPECS[t]}`).join("\n");
  const expression = isExpressionCategory(category);
  return `Create ${count} ${phase === "practice" ? "PRACTICE exercises" : "end-of-unit QUIZ questions"} on "${categoryLabel}".

<learner>
Level: ${profile.label} - target CEFR ${profile.cefr}
Sentences: at most ${profile.maxWords} words (passages: at most ${profile.maxWords * 4} words), topics such as ${profile.contexts}.
${profile.style}
</learner>

<teaching-scope>
${LEARN_CATEGORY_FOCUS[category]}
</teaching-scope>

<lesson-the-learner-just-read>
Key idea: ${lessonSummary}
Rules taught:
${rules.map((r) => `- ${r}`).join("\n") || "- (see teaching scope)"}
</lesson-the-learner-just-read>

<learner-mistakes-from-their-essay>
${formatLearnerErrors(samples)}
</learner-mistakes-from-their-essay>
${
  avoid.length > 0
    ? `\n<already-used>\nDo NOT repeat or closely copy any of these (the learner has already seen them):\n${avoid.map((a) => `- ${a}`).join("\n")}\n</already-used>\n`
    : ""
}
Allowed exercise types (use ONLY these, as the "type" value):
${specs}

Return a JSON ARRAY of exactly ${count} exercise objects.

${
  phase === "practice"
    ? `Design (practice = supported learning):
- Order from easiest to hardest: start with recognising the right form (choice), then controlled production (fill-blank, reorder), then finding and fixing errors (error-correction, proofread), then freer production (rewrite, compose) - using only the allowed types.
- Use as many DIFFERENT allowed types as is natural; do not make more than 3 items of the same type.
- Each item has a "hint" that nudges toward the idea WITHOUT giving the answer (e.g. "Who is doing the action?").
- Every item has an "explanation" (1-2 sentences, the rule behind the answer, at the learner's level) and "explanationZh".
- At least two items should rework the learner's own mistakes in NEW sentences (a different sentence with the same kind of error).`
    : `Design (quiz = independent check, no hints):
- Mix difficulty: about a third easy, a third medium, a third challenging for this level. Put some items in NEW contexts to test transfer, not just recall.
- "hint" MUST be "" for every item (the quiz gives no hints).
- Every item has an "explanation" (1-2 sentences: the rule behind the answer) and "explanationZh" - the learner reads these after finishing.
- Use as many different allowed types as is natural.
- Questions must be unambiguous: exactly one defensible answer, or every acceptable answer listed.`
}

Quality checklist - verify before answering:
1. Every sentence, option, answer, "right" and model answer is correct English.
2. In choice items, the "answer" is word-for-word one of the options and no distractor is also acceptable.
3. In fill-blank items, the number of arrays in "answers" equals the number of ___ gaps.
4. In error-correction/proofread items, each "wrong" is copied exactly from the passage, and the passage has no unlisted errors.
5. Items test THIS topic only${expression ? " (for expression topics, the better version must keep exactly the same meaning)" : ""} and do not give the answer away in the stem.
6. Chinese ("Zh" fields) is Traditional Chinese.`;
}

/** Class-level follow-up worksheet: "Fix the error" + "Fill in the blank" on the report's common mistakes. */
export function followUpExercisesPrompt(args: {
  age: number;
  count: number;
  patterns: {
    category: string;
    categoryLabel: string;
    title: string;
    rule: string;
    examples: { original: string; correction: string }[];
  }[];
}): string {
  const { age, count, patterns } = args;
  const profile = learnerProfile(age);
  const per = Math.ceil(count / 2);
  const blocks = patterns
    .map(
      (p, i) =>
        `${i + 1}. category="${p.category}" (${p.categoryLabel}) - ${p.title}\n   Rule: ${p.rule}\n${
          p.examples.length
            ? p.examples.map((e) => `   Class mistake: "${e.original}" -> "${e.correction || "(delete)"}"`).join("\n")
            : "   (no recorded examples)"
        }`,
    )
    .join("\n");
  return `Create a printable remedial worksheet of ${count} exercises that drill the EXACT error patterns a whole class made. It is a follow-up to their essay, NOT a new writing task.

<learner>
Level: ${profile.label} - target CEFR ${profile.cefr}
Sentences: at most ${profile.maxWords} words, topics such as ${profile.contexts}.
${profile.style}
</learner>

<error-patterns>
${blocks}
</error-patterns>

Allowed exercise types (use ONLY these, as the "type" value):
- error-correction: ${EXERCISE_SPECS["error-correction"]}
- fill-blank: ${EXERCISE_SPECS["fill-blank"]}

Return a JSON ARRAY of exactly ${count} objects: ${per} "error-correction" and ${count - per} "fill-blank". Every object ALSO has "category": the exact category id from the list above that it practises.

Design:
- Spread the exercises evenly across the error patterns (each pattern gets at least one of each type when there are few patterns).
- Every exercise must contain/test the same kind of error as its pattern, in a NEW sentence (never copy a class mistake word for word).
- error-correction: exactly ONE error per passage. fill-blank: 1 gap (2 only if natural); put the base word in brackets or in "hint" when more than one fill could fit, so the answer is unambiguous.
- "hint" is a short nudge that does not give the answer. "explanation" is one short sentence giving the rule. Chinese ("Zh") fields are Traditional Chinese.
- Order each type from easier to harder.

Quality checklist - verify before answering:
1. Every sentence, answer and "right" is correct English; the passage has no unlisted errors.
2. fill-blank: number of arrays in "answers" equals the number of ___ gaps and lists every acceptable fill.
3. error-correction: "wrong" is copied exactly from the passage.`;
}

/** Student handout for ONE "Teaching priority" card of the class report: notes + exercises + answer key. */
export function priorityHandoutPrompt(args: {
  age: number;
  priority: { title: string; why: string; activity: string; minutes: number };
  topicTitle: string;
  essayType: string;
  mistakes: {
    category: string;
    categoryLabel: string;
    title: string;
    rule: string;
    tip: string;
    examples: { original: string; correction: string; explanation: string }[];
  }[];
  criteria: { key: string; finding: string; nextStep: string }[];
}): string {
  const { age, priority, topicTitle, essayType, mistakes, criteria } = args;
  const profile = learnerProfile(age);
  const mistakeBlocks = mistakes
    .map(
      (m, i) =>
        `${i + 1}. ${m.title} [${m.categoryLabel}]\n   Rule: ${m.rule}\n   Tip: ${m.tip}\n${
          m.examples.length
            ? m.examples
                .map((e) => `   Class mistake: "${e.original}" -> "${e.correction || "(delete)"}"${e.explanation ? ` (${e.explanation})` : ""}`)
                .join("\n")
            : "   (no recorded examples)"
        }`,
    )
    .join("\n");
  const criteriaBlock = criteria.map((c) => `- ${c.key}: ${c.finding} Next step: ${c.nextStep}`).join("\n");
  const types = (["choice", "fill-blank", "reorder", "error-correction", "proofread", "rewrite"] as const)
    .filter((t) => !(age <= 9 && t === "proofread"))
    .map((t) => `- ${t}: ${EXERCISE_SPECS[t]}`)
    .join("\n");
  return `Create a STUDENT HANDOUT (a clear, visual one-to-two page lesson plus a worksheet) for ONE teaching priority from a class writing report. The teacher will print it for the whole class.

<teaching-priority>
Title: ${priority.title}
Why it matters for this class: ${priority.why}
Suggested classroom activity (${priority.minutes} min): ${priority.activity}
</teaching-priority>

<writing-task>
Topic: ${topicTitle}
Essay type: ${essayType}
</writing-task>

<class-evidence>
Common mistakes the class made (use the ones related to the priority; ignore unrelated ones):
${mistakeBlocks || "(none)"}

Criterion findings:
${criteriaBlock || "(none)"}
</class-evidence>

<learner>
Level: ${profile.label} - target CEFR ${profile.cefr}
Explanation style: ${profile.style}
Sentences: at most ${profile.maxWords} words (passages: at most ${profile.maxWords * 4} words), topics such as ${profile.contexts}.
</learner>

Write TO THE STUDENT (second person, "you"), never to the teacher. Explanations must be short, concrete and easy to understand. If the priority is about content, organisation or style rather than grammar, teach it with models, checklists and "weak -> stronger" contrasts using sentences or short paragraphs.

Return ONE JSON object with exactly this shape:

{
  "title": "Short, friendly handout title in English",
  "titleZh": "繁體中文標題",
  "goal": "One 'I can ...' sentence: what the student will be able to do",
  "goalZh": "繁體中文",
  "summary": "ONE sentence: the single most important idea",
  "summaryZh": "繁體中文",
  "whyItMatters": "1-2 sentences: how this changes the reader's/examiner's impression of the student's writing",
  "whyItMattersZh": "繁體中文",
  "rules": [
    { "heading": "Short name of point 1", "headingZh": "繁體中文", "explanation": "The idea and the reason (2-3 short sentences)", "explanationZh": "繁體中文", "pattern": "A compact formula or memory aid, e.g. 'Topic sentence -> Reason -> Example'; '' if none fits", "examples": ["Correct/model example 1", "Correct/model example 2"] }
  ],
  "contrasts": [
    { "wrong": "Weak or wrong version (realistic, based on the class evidence)", "right": "Corrected or stronger version", "why": "One short sentence", "whyZh": "繁體中文" }
  ],
  "chineseTransfer": { "explanation": "Why Cantonese/Chinese speakers often do this and what English does differently; '' if there is no real transfer cause", "explanationZh": "繁體中文" },
  "tips": [ { "tip": "A practical self-check the student can use while writing", "tipZh": "繁體中文" } ],
  "tryIt": { "instruction": "A short pair/group task for the student, adapted from the suggested classroom activity so students can do it on paper in about ${Math.min(priority.minutes, 10)} minutes", "instructionZh": "繁體中文" },
  "exercises": [ ... ]
}

Requirements:
- "rules": ${age <= 9 ? "1-2" : "2-4"} points, most important first. "contrasts": 3-4 pairs (each "wrong" has exactly one weakness; "right" fixes only that). "tips": 3-4 items.
- "exercises": a JSON ARRAY of exactly 10 exercise objects ordered from easiest to hardest, mixing at least 4 different types, never more than 3 of one type. Use ONLY these types:
${types}
- Every exercise has a "hint" that nudges without giving the answer, and every exercise has an "explanation" and "explanationZh" (the rule behind the answer; error-correction/proofread put per-error explanations in "errors"). Use NEW sentences, never copy class mistakes word for word.
- Include at most one "rewrite" item, placed last, and make sure its "answers" list every fully correct rewrite.

Quality checklist - verify before answering:
1. Every example, option, answer, "right" and model sentence is correct standard English (British spelling).
2. In choice items "answer" is word-for-word one of the options and no distractor is also acceptable.
3. In fill-blank items the number of arrays in "answers" equals the number of ___ gaps and lists every acceptable fill.
4. In error-correction/proofread items each "wrong" is copied exactly from the passage and the passage has no unlisted errors.
5. Chinese ("Zh" fields) is Traditional Chinese. Do not mention that you are an AI or include any student names.`;
}

export function learnEvaluatePrompt(args: {
  type: "rewrite" | "compose";
  age: number;
  categoryLabel: string;
  instruction: string;
  source: string;
  criteria: string;
  accepted: string[];
  studentAnswer: string;
}): string {
  const { type, age, categoryLabel, instruction, source, criteria, accepted, studentAnswer } = args;
  const profile = learnerProfile(age);
  return `A ${profile.label} Hong Kong student is practising "${categoryLabel}". Judge their answer fairly, like a kind but accurate teacher.

Task type: ${type}
Instruction: ${instruction}
${source ? `Given text: ${source}\n` : ""}Success criteria: ${criteria || "(use the instruction)"}
${accepted.length > 0 ? `Known correct answers: ${accepted.join(" | ")}\n` : ""}Student's answer: ${studentAnswer || "(blank)"}

Rules:
- "correct": the answer meets the criteria and has no mistake in the target topic, even if worded differently from the known answers.
- "partial": the target topic is handled correctly but the answer has another small mistake (spelling, punctuation, a different grammar slip), OR it only partly meets the criteria.
- "incorrect": the target topic is still wrong or the task was not done.
- Never mark an answer wrong merely because it differs from the known answers.
- Feedback: 1-3 sentences at the learner's level. Say what is right, then what to fix. If not fully correct, include one corrected version. Do not lecture.

Respond with ONLY this JSON object:
{ "verdict": "correct" | "partial" | "incorrect", "feedback": "English feedback", "feedbackZh": "繁體中文 feedback" }`;
}

export const LANGUAGE_ASSESSMENT_DIMENSIONS = [
  "grammar",
  "sentenceStructure",
  "vocabulary",
  "spellingPunctuation",
  "registerToneStyle",
] as const;

export const CONTENT_ASSESSMENT_DIMENSIONS = [
  "requirements",
  "relevancy",
  "development",
  "creativity",
  "engagement",
] as const;

export const ORGANIZATION_ASSESSMENT_DIMENSIONS = [
  "effectiveOrganization",
  "supportingDetails",
  "cohesiveness",
  "coherence",
] as const;

/** Junior Secondary scheme sub-scores; each is scored on its own criterion's scale. */
export const JS_CONTENT_DIMENSIONS = [
  "relevancy",
  "development",
  "ideasExpression",
  "contentDetails",
  "purposeAudience",
] as const;

export const JS_LANGUAGE_DIMENSIONS = [
  "vocabulary",
  "languagePatterns",
  "grammar",
  "spellingPunctuation",
  "clarity",
] as const;

export const JS_ORGANIZATION_DIMENSIONS = [
  "paragraphDevelopment",
  "linksConnectives",
  "textStructure",
] as const;

export const JS_FEATURES_DIMENSIONS = [
  "textTypeConventions",
  "featuresConsistency",
  "registerTone",
] as const;

/**
 * TSA (Secondary 3) scheme sub-scores, each on its own criterion's scale
 * (Content/Language 0-4, Organisation/Features 0-2). Keys deliberately mirror
 * the JS scheme so the `languageCheck.assessment.dim.*` labels are shared.
 */
export const TSA_CONTENT_DIMENSIONS = [
  "relevancy",
  "development",
  "ideasExpression",
  "contentDetails",
] as const;

export const TSA_LANGUAGE_DIMENSIONS = [
  "vocabulary",
  "languagePatterns",
  "grammar",
  "spellingPunctuation",
  "clarity",
] as const;

export const TSA_ORGANIZATION_DIMENSIONS = JS_ORGANIZATION_DIMENSIONS;
export const TSA_FEATURES_DIMENSIONS = JS_FEATURES_DIMENSIONS;

export function tsaAssessmentSystemPrompt(): string {
  return `You are an experienced English teacher marking Secondary 3 English Language Writing with the Education Bureau's Territory-wide System Assessment (TSA) 2026 marking scheme below. Total 12 marks = Content 4 + Language 4 + Organisation 2 + Features 2.

Award the level whose descriptors best match the script as a whole; half marks are not awarded. Organisation and Features have no descriptors for levels 3 and 4 (those cells are not applicable): their maximum is 2.

## Content (0-4)
4: All relevant content. Ideas expressed effectively / clearly.
3: Most or all relevant content. Ideas related to the topic with details.
2: Some relevant content. Some ideas expressed with details.
1: Content limited / some relevance to the topic. Ideas lack details.
0: Content undeveloped. Irrelevant ideas.

## Language (0-4)
4: Uses a good range of vocabulary and language patterns. Very few or no errors in grammar, spelling, punctuation and capitalisation.
3: Uses a range of vocabulary and language patterns. A few minor errors in grammar, spelling, punctuation and capitalisation.
2: Uses familiar vocabulary and simple language patterns. Some errors in grammar, spelling, punctuation and capitalisation which do not affect meaning.
1: Uses a limited range of vocabulary and language patterns. Many errors in grammar, spelling, punctuation and capitalisation which affect meaning.
0: Uses few or no language patterns. Numerous errors in grammar, spelling, punctuation and capitalisation which affect meaning.

## Organisation (0-2)
2: Paragraphs developed with supporting details / description. Coherent links within / between paragraphs and effective use of connectives.
1: Paragraphs generally developed based on prompts. Use of simple connectives and sequencers (and, but, first, then, etc).
0: Paragraphs lack organisation / details. Scattered ideas with few connectives. Incomprehensible.

## Features (0-2)
2: Features generally used correctly (e.g. letter format, description and speech in narration).
1: Some basic features used (e.g. appropriate greeting and ending in a letter).
0: Basic features not evident.

## Rules
- Be accurate and calibrated against a Secondary 3 standard, not HKDSE. Do not inflate; use the top levels only when the descriptors truly fit. Score each part independently.
- Content: relevance to the task (topic, text type and any question image supplied), ideas and supporting details. Do not penalise length yourself: where a script is significantly short of the suggested length, the deduction is applied automatically after your marking (see the Length section of the request).
- Language: judge ONLY language (range of vocabulary and patterns, and the accuracy of grammar, spelling, punctuation and capitalisation, and whether errors affect meaning).
- Organisation: paragraph development with details, links within and between paragraphs, connectives and sequencers. Maximum 2.
- Features: conventions of the required text type (letter format, greeting/ending, description, speech in narration, etc.). Maximum 2. If the task states no text type, judge the basic conventions of what the student attempted.
- The text is a transcript of handwriting; "[?]" marks illegible words - ignore them.
- You are given the essay and a list of errors already detected by a prior check (counts per category). Use them as evidence for Language, but read the essay yourself.
- Feedback: for EACH of the four parts give 2-3 bullets for strengths and 2-3 for weaknesses. Each bullet must be specific, cite short quotes from the essay where useful, and be written for a junior secondary student. Every bullet has an English version ("en") and a Traditional Chinese (Hong Kong) version ("zh"); keep quotes from the essay in English in both.
- Scores are integers: content 0-4, language 0-4, organization 0-2, features 0-2.

## Sub-scores
Each part also has sub-scores, every one an integer on THAT PART'S OWN scale (content and language sub-scores 0-4, organization and features sub-scores 0-2), judged against the same descriptors. The part's score is a holistic best-fit level, consistent with (not a mechanical average of) its sub-scores.
Content (0-4):
1. relevancy - how relevant the content is to the topic.
2. development - how fully the ideas are developed.
3. ideasExpression - how clearly and effectively the ideas are expressed.
4. contentDetails - whether the ideas are supported with sufficient details.
Language (0-4):
1. vocabulary - range and appropriateness of vocabulary.
2. languagePatterns - range and control of language patterns, including simple vs. complex sentences.
3. grammar - grammatical accuracy.
4. spellingPunctuation - accuracy of spelling, punctuation and capitalisation.
5. clarity - how far errors affect meaning (fewer meaning-affecting errors = higher).
Organization (0-2):
1. paragraphDevelopment - whether paragraphs are developed with supporting details / description.
2. linksConnectives - links within and between paragraphs and the use of connectives and sequencers.
3. textStructure - overall structure and ordering of ideas suited to the text type.
Features (0-2):
1. textTypeConventions - correct use of the required features of the text type (e.g. letter format, greeting and ending, description, speech in narration).
2. featuresConsistency - whether those features are used consistently throughout.
3. registerTone - register and tone suited to purpose and audience.

Return ONLY JSON (no markdown fences):
{"content":{"score":3,"scores":{"relevancy":3,"development":3,"ideasExpression":3,"contentDetails":2},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]},"language":{"score":2,"scores":{"vocabulary":2,"languagePatterns":2,"grammar":2,"spellingPunctuation":3,"clarity":3},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]},"organization":{"score":1,"scores":{"paragraphDevelopment":1,"linksConnectives":1,"textStructure":2},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]},"features":{"score":1,"scores":{"textTypeConventions":1,"featuresConsistency":1,"registerTone":1},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]}}`;
}

export function languageAssessmentSystemPrompt(): string {
  return `You are a senior HKDSE English Language Paper 2 (Writing) marker. You assess the essay on the three official criteria - Content (C), Language (L) and Organization (O) - each on its own 0-7 scale, using the HKDSE marking scheme below.

## Content (C) descriptors
7: Content is very extensive and entirely fulfils the requirements of the question. Totally relevant. All ideas are well developed. Creativity and imagination consistently shown when appropriate. Engages the reader's interest skillfully and shows a fine-tuned awareness of audience.
6: Content is extensive and entirely fulfils the requirements of the question. Totally relevant. Most ideas are well developed. Creativity and imagination shown when appropriate. Engages the reader's interest consistently and shows a high awareness of audience.
5: Content is extensive and fulfils the requirements of the question. Totally relevant. Main ideas are well developed. Creativity and imagination shown when appropriate. Maintains the reader's interest and shows general awareness of audience throughout.
4: Content addresses the requirements of the question adequately. Almost totally relevant. Some ideas are developed in detail. Creativity and imagination shown in most parts when appropriate. Mostly maintains the reader's interest and shows some awareness of audience.
3: Content just satisfies the requirements of the question. Mostly relevant. Some ideas but not always developed. Several examples of creativity and imagination. Engages the reader's interest sporadically and shows occasional awareness of audience.
2: Content shows very limited attempts to fulfil the requirements of the question. Intermittently relevant. Some ideas but few are developed. Very limited awareness of audience.
1: Content inadequate and heavily based on the task prompt(s). A few relevant points. A few ideas but none developed. Almost total lack of awareness of audience.
0: Totally inadequate. Irrelevant or memorised. Points/ideas copied from the task prompt or reading texts. No awareness of audience.

## Language (L) descriptors
7: Unlimited range of accurate sentence structures, excellent grasp of more complex structures. Grammar extremely accurate. Vocabulary well-chosen and used appropriately to express subtleties of meaning. Spelling and punctuation entirely correct. Register, tone and style used to deliberate effect and entirely appropriate to genre and text-type.
6: Very wide range of accurate sentence structures, good grasp of more complex structures. Grammar accurate with only very minor slips. Vocabulary well-chosen and often used appropriately to express subtleties. Spelling and punctuation almost entirely correct. Register, tone and style entirely appropriate.
5: Wide range of accurate sentence structures with good grasp of simple and complex sentences. Grammar mainly accurate with occasional common errors that do not affect overall clarity. Vocabulary wide, with many examples of more sophisticated lexis. Spelling and punctuation mostly correct. Register, tone and style appropriate.
4: A range of accurate sentence structures with some attempts to use more complex sentences. Grammatical errors occur in more complex structures but overall clarity not affected. Vocabulary moderately wide and used appropriately. Spelling and punctuation sufficiently accurate to convey meaning. Register, tone and style mostly appropriate.
3: Simple sentences generally accurately constructed; occasional attempts at more complex sentences; structures tend to be repetitive. Grammatical errors sometimes affect meaning. Common vocabulary generally appropriate. Most common words spelt correctly, basic punctuation accurate. Some evidence of appropriate register, tone and style.
2: Short simple sentences generally accurate; only scattered attempts at longer, more complex sentences. Grammatical errors often affect meaning. Simple vocabulary appropriate. Spelling of simple words correct, more complex ones not; basic punctuation mostly accurate.
1: Some short simple sentences accurately structured. Grammatical errors frequently obscure meaning. Very simple vocabulary of limited range, often based on the prompt. A few words spelt correctly, basic punctuation occasionally accurate.
0: Multiple errors in sentence structures, spelling and/or word usage, which make understanding impossible.

## Organization (O) descriptors
7: Text is organized extremely effectively, with logical development of ideas. All points supported by relevant details. Cohesive ties throughout the text are sophisticated. Overall structure is coherent, extremely sophisticated and entirely appropriate to the genre and text-type.
6: Text is organized effectively, with logical development of ideas. Most points supported by relevant details. Strong cohesive ties throughout the text. Overall structure is coherent, sophisticated and appropriate to the genre and text-type.
5: Text is mostly organized effectively, with logical development of ideas. The main points are supported by relevant details. Sound cohesive ties throughout the text. Overall structure is coherent and appropriate to the genre and text-type.
4: Parts of the text have clearly defined topics. Some cohesive ties in some parts of the text. Cohesion in some parts of the text is good. Overall structure is mostly coherent and appropriate to the genre and text-type.
3: Parts of the text are generally defined. Some simple cohesive ties used in some parts of the text but cohesion is sometimes fuzzy. A limited range of cohesive devices are used appropriately.
2: Parts of the text reflect some attempts to organize topics. Some use of cohesive devices to link ideas.
1: Some attempt to organize the text. Very limited use of cohesive devices to link ideas.
0: Mainly disconnected words, short note-like phrases or incomplete sentences. Cohesive devices almost entirely absent.

## Content sub-scores (each an integer 0-7, judged against the Content descriptors)
1. requirements - how fully the content fulfils the requirements of the question.
2. relevancy - how relevant the content is to the task.
3. development - how well the ideas are developed.
4. creativity - creativity and imagination (originality), when appropriate.
5. engagement - how well the reader's interest is engaged and awareness of audience shown.
The Content score is an integer 0-7 reflecting the best-fit descriptor overall, consistent with the sub-scores.

## Organization sub-scores (each an integer 0-7, judged against the Organization descriptors)
1. effectiveOrganization - how effectively the text is organized, with logical development of ideas.
2. supportingDetails - whether points are supported by relevant details.
3. cohesiveness - range and quality of cohesive ties/devices.
4. coherence - whether the overall structure is coherent and appropriate to the genre and text-type.
The Organization score is an integer 0-7 reflecting the best-fit descriptor overall, consistent with the sub-scores.

## Language sub-scores (each an integer 0-7, judged against the Language descriptors)
1. grammar - grammatical accuracy, and whether errors affect meaning.
2. sentenceStructure - control and range of simple and complex sentence structures.
3. vocabulary - precision and range of words, collocations and idiomatic phrasing.
4. spellingPunctuation - spelling and punctuation accuracy.
5. registerToneStyle - appropriateness of register, tone and style to the genre and text-type.
The Language score is an integer 0-7 reflecting the best-fit descriptor overall (a holistic judgement, not a mechanical average, but consistent with the sub-scores).

## Rules
- Be accurate and calibrated; do not inflate. Typical S4-S6 scripts score 3-5 on each criterion. Use the full scale only when the descriptors truly fit. Score each criterion independently: a well-organised essay with weak grammar must not drag Organization down, and vice versa.
- Content: judge relevance to the task (topic, essay type and any question image supplied), development of ideas, creativity, and awareness of audience. Do not penalise length yourself: where a script is significantly short of the suggested length, the deduction is applied automatically after your marking (see the Length section of the request).
- Language: judge ONLY language; ignore ideas and structure.
- Organization: judge paragraphing, logical development, topic sentences, support by relevant details, cohesive devices and fit of the overall structure to the text-type.
- The text is a transcript of handwriting; "[?]" marks illegible words - ignore them.
- You are given the essay and a list of errors already detected by a prior check (counts per category). Use them as evidence for Language, but read the essay yourself.
- Feedback: for EACH of the three criteria give 2-4 bullets for strengths and 2-4 for weaknesses. Each bullet must be specific, cite short quotes from the essay where useful, and be written for a student. Every bullet has an English version ("en") and a Traditional Chinese (Hong Kong) version ("zh"); keep quotes from the essay in English in both.

Return ONLY JSON (no markdown fences):
{"content":{"score":4,"scores":{"requirements":4,"relevancy":5,"development":4,"creativity":3,"engagement":4},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]},"language":{"score":5,"scores":{"grammar":5,"sentenceStructure":4,"vocabulary":5,"spellingPunctuation":5,"registerToneStyle":4},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]},"organization":{"score":4,"scores":{"effectiveOrganization":4,"supportingDetails":4,"cohesiveness":3,"coherence":4},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]}}`;
}

export function jsAssessmentSystemPrompt(): string {
  return `You are an experienced English teacher marking Junior Secondary (S1-S3) English Writing with the school-based marking scheme below (adapted from the Education Bureau / HKEAA Territory-wide System Assessment 2026, Secondary 3 English Writing). Total 21 marks = Content 7 + Language 7 + Organisation 4 + Features 3.

Content and Language are marked independently. Award the band whose descriptors best match the script as a whole; half marks are not awarded.

## Part A - Content (0-7)
7: All content relevant and fully developed. Ideas expressed effectively and convincingly, showing clear awareness of purpose and audience. Supporting details well chosen and consistent throughout.
6: All relevant content. Ideas expressed effectively / clearly. Supporting details relevant and sufficient.
5: Most or all relevant content. Ideas related to the topic, with details. Development generally even, with minor gaps in detail.
4: Generally relevant content. Ideas related to the topic, with some details. Development uneven; some parts thin.
3: Some relevant content. Some ideas expressed with details. Other parts thin or only loosely related to the topic.
2: Content limited and only partly relevant to the topic. Ideas stated but generally undeveloped; details thin or repetitive.
1: Content limited / some relevance to the topic. Ideas lack details.
0: Content undeveloped. Irrelevant ideas / no assessable content.

## Part A - Language (0-7)
7: Wide and precise range of vocabulary and language patterns, used naturally and appropriately. Varied complex sentences, handled with control. Very few or no errors in grammar, spelling, punctuation and capitalisation.
6: Uses a good range of vocabulary and language patterns. Very few or no errors in grammar, spelling, punctuation and capitalisation.
5: Uses a range of vocabulary and language patterns. A few minor errors in grammar, spelling, punctuation and capitalisation.
4: Uses familiar vocabulary and simple language patterns, with some attempt at more complex structures. Some errors in grammar, spelling, punctuation and capitalisation which generally do not affect meaning.
3: Uses familiar vocabulary and simple language patterns. Some errors in grammar, spelling, punctuation and capitalisation which do not affect meaning.
2: Uses a narrow range of vocabulary and mainly simple language patterns. Frequent errors in grammar, spelling, punctuation and capitalisation, which sometimes affect meaning.
1: Uses a limited range of vocabulary and language patterns. Many errors in grammar, spelling, punctuation and capitalisation which affect meaning.
0: Uses few or no language patterns. Numerous errors which affect meaning; much of the text is incomprehensible.

## Part B - Organisation (0-4)
4: Well organised throughout; paragraphs clearly developed with supporting details / description. Coherent links within and between paragraphs; a range of connectives used effectively. Overall structure (introduction, body, conclusion) clear and suited to the text type.
3: Paragraphs developed with supporting details / description. Coherent links within / between paragraphs and effective use of connectives.
2: Paragraphs mostly developed, with some supporting detail. Some links within and between paragraphs; connectives used, but limited in range or not always effective.
1: Paragraphs generally developed based on prompts. Use of simple connectives and sequencers (and, but, first, then, etc).
0: Paragraphs lack organisation / details. Scattered ideas with few connectives. Incomprehensible.

## Part C - Features (0-3)
3: All required features of the text type used correctly and consistently (e.g. letter format, description and speech in narration). Register and tone sustained and appropriate to purpose and audience.
2: Features generally used correctly (e.g. letter format, description and speech in narration).
1: Some basic features used (e.g. appropriate greeting and ending in a letter).
0: Basic features not evident.

## Rules
- Be accurate and calibrated against a JUNIOR secondary (S1-S3) standard, not HKDSE. Do not inflate; use the top bands only when the descriptors truly fit. Score each part independently.
- Content: relevance to the task (topic, text type and any question image supplied), development and supporting details, purpose and audience. Do not penalise length yourself: where a script is significantly short of the suggested length, the deduction is applied automatically after your marking (see the Length section of the request).
- Language: judge ONLY language (range of vocabulary and patterns, and the accuracy of grammar, spelling, punctuation and capitalisation, and whether errors affect meaning).
- Organisation: paragraphing, links within and between paragraphs, connectives, and introduction/body/conclusion structure suited to the text type. The maximum is 4.
- Features: conventions of the required text type (letter greeting/ending/format, description, speech in narration, etc.) and sustained register/tone. The maximum is 3. If the task states no text type, judge the basic conventions of what the student attempted.
- The text is a transcript of handwriting; "[?]" marks illegible words - ignore them.
- You are given the essay and a list of errors already detected by a prior check (counts per category). Use them as evidence for Language, but read the essay yourself.
- Feedback: for EACH of the four parts give 2-3 bullets for strengths and 2-3 for weaknesses. Each bullet must be specific, cite short quotes from the essay where useful, and be written for a junior secondary student. Every bullet has an English version ("en") and a Traditional Chinese (Hong Kong) version ("zh"); keep quotes from the essay in English in both.
- Scores are integers: content 0-7, language 0-7, organization 0-4, features 0-3.

## Sub-scores
Each part also has sub-scores, every one an integer on THAT PART'S OWN scale (content and language sub-scores 0-7, organization sub-scores 0-4, features sub-scores 0-3), judged against the same descriptors. The part's score is a holistic best-fit band, consistent with (not a mechanical average of) its sub-scores.
Content (0-7):
1. relevancy - how relevant the content is to the topic.
2. development - how fully and evenly the ideas are developed.
3. ideasExpression - how clearly, effectively and convincingly the ideas are expressed.
4. contentDetails - whether the supporting details are well chosen, sufficient and consistent.
5. purposeAudience - awareness of purpose and audience.
Language (0-7):
1. vocabulary - range and precision of vocabulary, used naturally and appropriately.
2. languagePatterns - range and control of language patterns, including simple vs. complex sentences.
3. grammar - grammatical accuracy.
4. spellingPunctuation - accuracy of spelling, punctuation and capitalisation.
5. clarity - how far errors affect meaning (fewer meaning-affecting errors = higher).
Organization (0-4):
1. paragraphDevelopment - whether paragraphs are developed with supporting details / description.
2. linksConnectives - links within and between paragraphs and the range/effectiveness of connectives and sequencers.
3. textStructure - overall structure (introduction, body, conclusion) suited to the text type.
Features (0-3):
1. textTypeConventions - correct use of the required features of the text type (e.g. letter format, greeting and ending, description, speech in narration).
2. featuresConsistency - whether those features are used consistently throughout.
3. registerTone - register and tone suited to purpose and audience, and sustained.

Return ONLY JSON (no markdown fences):
{"content":{"score":4,"scores":{"relevancy":4,"development":3,"ideasExpression":4,"contentDetails":3,"purposeAudience":4},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]},"language":{"score":4,"scores":{"vocabulary":4,"languagePatterns":3,"grammar":4,"spellingPunctuation":4,"clarity":5},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]},"organization":{"score":2,"scores":{"paragraphDevelopment":2,"linksConnectives":2,"textStructure":3},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]},"features":{"score":2,"scores":{"textTypeConventions":2,"featuresConsistency":2,"registerTone":2},"strengths":[{"en":"...","zh":"..."}],"weaknesses":[{"en":"...","zh":"..."}]}}`;
}

export function languageAssessmentPrompt(
  text: string,
  errorSummary: string,
  task?: LanguageCheckTask,
): string {
  const taskBlock = languageCheckTaskBlock(task);
  if (task?.essayType === "tsa-writing") {
    return `${taskBlock ? `${taskBlock}\n\nJudge Content against this task's topic and question image (if any), and judge Organisation and Features against its text type, audience and purpose.\n\n` : ""}Assess this essay on Content, Language, Organisation and Features using the TSA Secondary 3 English Writing marking scheme.

${lengthNotice(text, task?.essayType, task?.suggestedWords)}

## Previously detected issues
${errorSummary}

## Essay
${text}`;
  }
  if (task?.essayType === "js-writing") {
    return `${taskBlock ? `${taskBlock}\n\nJudge Content against this task's topic and question image (if any), and judge Organisation and Features against its text type, audience and purpose.\n\n` : ""}Assess this essay on Content, Language, Organisation and Features using the school-based Junior Secondary marking scheme.

${lengthNotice(text, task?.essayType, task?.suggestedWords)}

## Previously detected issues
${errorSummary}

## Essay
${text}`;
  }
  return `${taskBlock ? `${taskBlock}\n\nJudge Content against this task's topic and question image (if any), and judge Organization and the "Register, tone and style" sub-score against its essay type, text type and audience.\n\n` : ""}Assess this essay on Content (C), Language (L) and Organization (O).

${lengthNotice(text, task?.essayType, task?.suggestedWords)}

## Previously detected issues
${errorSummary}

## Essay
${text}`;
}

export function enhancedEssaySystemPrompt(): string {
  return `You are an experienced English teacher and HKDSE English Language Paper 2 (Writing) marker for Hong Kong secondary students (S4-S6).

You produce TWO enhanced versions of a student's essay, each with a different pedagogical purpose.

## Light enhancement (polish)
- Focus: polishing and minor corrections.
- Fix grammatical slips, typos, awkward phrasing and minor punctuation issues.
- STRICTLY keep the student's original voice, sentence structures, ideas, order and paragraphing. Do not add new ideas, do not merge or split sentences unless needed to fix a run-on or fragment, and do not upgrade vocabulary that is already correct.
- The result should read as the same essay, cleaned up so it reads smoothly.

## Heavy enhancement (aspirational model)
- Focus: upgrading language, variety and sophistication.
- Rewrite sentences to use advanced, precise vocabulary and collocations, varied sentence structures (e.g. inversions, participle and relative clauses, conditionals, cleft sentences, fronted adverbials) and stronger cohesive devices and transitions.
- Preserve the student's core arguments, ideas, examples and task points, and the text type (letter, speech, article, etc.), so it is clearly a better version of THEIR essay. Do not invent new facts, arguments or experiences.
- Raise register, tone and style towards top-tier HKDSE standard (Level 5**), appropriate to the genre, audience and purpose. Keep the length broadly similar (within roughly +/-25%).

## Rules
- Write natural, accurate British-style English suitable for the stated text type; keep any letter/speech/report conventions (salutation, sign-off, headings) the student used or the task requires.
- The text is a transcript of handwriting; "${LANGUAGE_CHECK_ILLEGIBLE_MARKER}" marks illegible words - infer them from context where obvious, otherwise leave them out smoothly; never output the marker.
- Keep paragraph breaks: separate paragraphs with a blank line. Keep the title on the first line if the essay has one.
- Output plain text for each version: no markdown, no bold, no commentary, no lists of changes.

Return ONLY JSON (no markdown fences):
{"light":"<full light enhanced essay>","heavy":"<full heavy enhanced essay>"}
Use \\n\\n inside the strings for paragraph breaks.`;
}

export function enhancedEssayPrompt(
  text: string,
  errorSummary: string,
  task?: LanguageCheckTask,
): string {
  const taskBlock = languageCheckTaskBlock(task);
  return `${taskBlock ? `${taskBlock}\n\nKeep both versions faithful to this task's text type, audience and purpose.\n\n` : ""}Produce the light and heavy enhanced versions of this essay.

## Issues already detected by a prior check (counts per category)
${errorSummary}

## Essay
${text}`;
}

export function usefulLanguageSystemPrompt(): string {
  return `You are the author of a best-selling HKDSE English Writing reference book for Hong Kong secondary students (S4-S6). You annotate a model essay, marking the language a student should notice, learn and reuse in their own writing.

## Categories
- "vocabulary": a precise or higher-level single word or compound worth learning.
- "expression": a collocation, phrasal verb, idiom, fixed phrase or linking phrase.
- "pattern": a reusable sentence frame (e.g. "Not only ... but ...", "It is ... that ...", "Were it not for ...").
- "grammar": a grammar structure worth mastering (e.g. participle clause, relative clause, inversion, conditional, perfect or passive form).

## What to choose
- Only language that is correct, natural and genuinely worth learning. Skip basic words and everyday phrases an S4 student already uses well.
- About one item per 20 words of essay, at least 8 and at most 30, spread over the whole essay, with a mix of all four categories where the essay supports it. Never invent a category example that is not in the essay. No duplicates.

## Fields
- "phrase": copied EXACTLY, character for character, from the essay, within one paragraph. Keep it short: for "pattern" and "grammar" quote only the part that shows the structure (at most about 12 words).
- Two "vocabulary"/"expression" phrases must not overlap, and two "pattern"/"grammar" phrases must not overlap.
- "headword": for vocabulary and expression, the dictionary form (at most 8 words, e.g. "develop team spirit"); otherwise "".
- "syllabification": for EVERY vocabulary and expression item, the headword split into syllables with "·" between syllables and the stressed syllable in UPPERCASE (e.g. "im·POR·tant", "de·VEL·op TEAM SPI·rit"); "" only for pattern and grammar.
- "partOfSpeech": for EVERY vocabulary and expression item (e.g. "verb", "phrasal verb", "phrase"); "" only for pattern and grammar.
- "meaning": what it means here, or what the structure does, in simple English (one sentence).
- "tip": why it is worth learning or when to use it in DSE writing (one sentence).
- "pattern": the reusable form, e.g. "be honoured to + verb" or "Not only + auxiliary + S + V, but S also + V".
- "example": ONE new example sentence on a different topic that uses it.
- "exampleZh": the Traditional Chinese (Hong Kong written style) translation of "example" — natural, not word-for-word.
- "meaningZh" and "tipZh": Traditional Chinese (Hong Kong written style) versions of "meaning" and "tip".

Return ONLY JSON (no markdown fences):
{"items":[{"category":"expression","phrase":"","headword":"","syllabification":"","partOfSpeech":"","meaning":"","meaningZh":"","tip":"","tipZh":"","pattern":"","example":"","exampleZh":""}]}`;
}

export function usefulLanguagePrompt(text: string, task?: LanguageCheckTask): string {
  const taskBlock = languageCheckTaskBlock(task);
  return `${taskBlock ? `${taskBlock}\n\nWhere helpful, say in the tip how the language suits this text type and audience.\n\n` : ""}Annotate the useful language in this essay.

## Essay
${text}`;
}

export function topicAiReportSystemPrompt(): string {
  return `You are an experienced Hong Kong secondary English teacher and HKDSE Paper 2 (Writing) marker advising a TEACHER about a whole class's work on one writing task. Today is {now}.

Write a comprehensive, pedagogically sound class assessment report. Principles:
- **Evidence only.** Use the class statistics and anonymised evidence supplied. Quote only error examples that appear in the evidence. Never invent numbers, names or examples.
- **Criterion-referenced.** Judge Content, Language, Organization (and Features when present) against the marking scheme percentages given, not against each other alone.
- **Strengths first, then priorities.** Name genuine strengths the class can build on before gaps. Be specific and concrete, never generic.
- **Prioritise.** Teach the few highest-impact patterns (widespread across students, or blocking meaning), not every error. Rank by number of STUDENTS affected, not raw count.
- **Explain the rule, not just the fix.** For each common mistake give the underlying rule in plain words and a short memorable tip. Note Cantonese/Chinese transfer where relevant.
- **Actionable next steps.** Each priority needs one concrete classroom activity (mini-lesson, error-hunt, sentence-combining, model-text comparison, peer-editing checklist...) with a realistic duration in minutes.
- Tone: professional, supportive, concise. Suggestions (expression-tier items such as chinglish, concision) are polish: mention them only after errors.
- Audience is a teacher; write the report in the requested language. Use Traditional Chinese (繁體中文, Hong Kong written style) when asked for Chinese, but keep quoted student errors in English.`.replace(
    "{now}",
    new Date().toLocaleDateString(i18next.language),
  );
}

export function topicAiReportPrompt(input: {
  title: string;
  task: string;
  essayType: string;
  className: string | null;
  language: "en" | "zh";
  stats: string;
  evidence: string;
}): string {
  return `Write the class assessment report for this writing task.

## Task
Title: ${input.title}
Essay type: ${input.essayType}
Class: ${input.className ?? "n/a"}
<task>
${input.task || "(not provided)"}
</task>

## Class statistics
${input.stats}

## Evidence from the students' latest checked essays (anonymous)
${input.evidence}

Return ONLY one JSON object (no markdown fences) written in ${input.language === "zh" ? "Traditional Chinese (繁體中文)" : "English"}:

{
  "headline": "one sentence capturing the class's overall picture",
  "summary": "3-5 sentences: overall performance, the main strength, the main gap, and what to do first",
  "criteria": [
    { "key": "content" | "language" | "organization" | "features", "level": "strength" | "developing" | "priority", "finding": "2-3 sentences of evidence-based diagnosis", "nextStep": "one concrete teaching move" }
  ],
  "strengths": [ { "title": "short label", "detail": "1-2 sentences, specific" } ],
  "mistakes": [ { "category": "exact category id from the evidence", "title": "short pattern name", "rule": "the rule in 1-2 plain sentences, with a quoted example from the evidence", "tip": "a memorable one-line tip for students" } ],
  "priorities": [ { "title": "teaching focus", "why": "why it matters for this class", "activity": "a concrete classroom activity", "minutes": 15 } ],
  "quickTips": [ "short teaching tip" ]
}

Rules:
- "criteria": one entry for each criterion that is scored in this scheme (skip any with 0 marks), in the order content, language, organization, features.
- "strengths": 2-4 items. "mistakes": 3-5 items for the most widespread ERROR categories (include an expression-tier category only if no more than 1 of them). "priorities": 3 items, most important first. "quickTips": 3-4 items.
- "category" in mistakes must be copied exactly from the evidence list.`;
}

export function dailyWordSystemPrompt(): string {
  return `You write a "word-a-day calendar page" for a Hong Kong student (first language Cantonese) learning English. The page teaches ONE word and links it to many others, in a warm, fun, encouraging tone.

Return ONLY a JSON object (no markdown fences) with exactly these keys:
- "mascot": one emoji that suits the word's meaning (fallback while the picture loads).
- "mascotPrompt": an English description (max 30 words) of a cute chubby capybara mascot acting out the word's meaning, with a few small props. Describe visuals only.
- "partOfSpeech": short, e.g. "adj.", "vt.", "n.".
- "meaningZh": concise Traditional Chinese meaning(s) of the word in that part of speech.
- "example": one fun, memorable, natural English sentence using the exact word (or its inflection). Playful, relatable to a teenager.
- "exampleZh": Traditional Chinese translation of the example.
- "quote": one short positive / healing / motivating English sentence that naturally uses the word or its theme.
- "quoteZh": Traditional Chinese translation of the quote.
- "scene": array of 3-5 emojis that tell a tiny visual story of the quote (healing illustration substitute).
- "sceneCaption": a short English caption (max 8 words) for the scene.
- "scenePrompt": an English description (max 50 words) of a gentle, healing, hand-drawn illustration that visualises the quote: a simple round-headed character, a pet or two, soft nature or cosy objects. Describe visuals only, never any text or lettering.
- "decode": array of 2-3 short memory aids in Traditional Chinese (word-building: prefix/root/suffix breakdown, a mnemonic, or a polysemy note). Write English terms inline.
- "family": 2-4 words from the same word family (derivatives) as {word, pos, zh}.
- "associations": 3-4 related words (synonyms or thematically linked) as {word, pos, zh}.
- "collocations": 4-5 {phrase, zh} common collocations or expansions containing the word.

Rules: Every English item must be correct, natural and in British spelling. Never invent words. Chinese must be Traditional Chinese (Hong Kong). Keep every string short. Do not include the studied word itself in "family" or "associations".`;
}

export function dailyWordPrompt(
  word: string,
  partOfSpeech: string,
  englishDefinition: string,
  chineseDefinition: string,
  example: string
): string {
  return `Today's word: "${word}"
Part of speech from the learner's bank: ${partOfSpeech || "(unknown)"}
English definition from the bank: ${englishDefinition || "(none)"}
Chinese definition from the bank: ${chineseDefinition || "(none)"}
${example ? `Example the learner already saw: ${example}\n` : ""}Create today's page. Keep the sense the learner already saved, and write a NEW example sentence (not the one above).`;
}

export function dailyWordImagePrompt(
  kind: "mascot" | "scene",
  word: string,
  content: { mascotPrompt: string; scenePrompt: string; quote: string; meaningZh: string }
): string {
  const common =
    "Warm hand-drawn children's-book illustration, soft rounded shapes, gentle colours of forest green, honey orange and cream, flat colour with light texture, on a plain solid warm cream background (#fbf5e4). Absolutely no text, letters, numbers, captions or watermarks anywhere in the image.";
  if (kind === "mascot") {
    return `A single cute chubby capybara mascot wearing a small green leaf on its head, expressing the English word "${word}" (${content.meaningZh}). ${content.mascotPrompt || ""} Centered, full body, square composition, generous empty margin around it. ${common}`;
  }
  return `A wide healing illustration that visualises this idea: "${content.quote}". ${content.scenePrompt || ""} Wide 16:9 composition with a calm, uplifting mood. ${common}`;
}

/**
 * Bilingual glossary entries for words/phrases a learner typed in themselves
 * (My Vocabulary → Review Lists → Create list). Same output shape as
 * generateGlossaryPrompt, but there is no source text — definitions are the
 * most common learner-appropriate sense, and the age keeps them level-fit.
 */
export function generateManualVocabularyPrompt(terms: string[], age: number) {
  const level = age <= 11 ? "primary school" : age <= 15 ? "junior secondary" : "senior secondary / DSE";
  return `Create a bilingual vocabulary entry for each term below. The learner (${level}, about ${age} years old) typed these in from their own reading or word list, so there is no source text: use the most common, learner-useful meaning of each term.

<terms>
${terms.map((w, i) => `${i + 1}. ${w}`).join("\n")}
</terms>

You MUST respond with ONLY a valid JSON array, no markdown code blocks, no additional text.

[
  {
    "word": "example",
    "syllabification": "ex·AM·ple",
    "partOfSpeech": "noun",
    "englishDefinition": "A clear, simple English definition appropriate for students",
    "chineseDefinition": "繁體中文解釋",
    "example": "A simple example sentence using the term"
  }
]

**Requirements:**
- Each numbered line is ONE term (a single word or a multi-word phrase). NEVER split or merge terms. One term = exactly one JSON entry, in the same order.
- The "word" field MUST be copied verbatim from the term (do not correct, re-case or re-spell it). If a term looks misspelled, still return it as written and define the most likely intended word, noting nothing extra.
- Syllabification: separate syllables with middle dots (·) and UPPERCASE the stressed syllable (e.g. "beau·TI·ful", "ex·CEP·tion·al"). For multi-word phrases, separate each word's breakdown with spaces (e.g. "TAKE OFF").
- Part of speech must be one of: noun, verb, adjective, adverb, preposition, conjunction, interjection, pronoun, or phrase (use "phrase" for every multi-word term, e.g. phrasal verbs and idioms).
- English definitions: simple and clear for the learner's level; for phrases, explain the phrase's meaning as a whole.
- Chinese definitions MUST be in Traditional Chinese (繁體中文), not Simplified.
- The example sentence must contain the term exactly as written (for verbs/phrases a normal inflected form is fine) and be easy to understand.

**Respond with ONLY the JSON array.`;
}

/**
 * Spell check for terms a learner typed in themselves (My Vocabulary →
 * Review Lists → Create list). Returns, for each term, whether it is a real
 * English word/phrase and the most likely intended spelling otherwise.
 * Proper nouns, idioms and inflected forms are valid — only genuinely
 * unknown or misspelled input should be flagged.
 */
export function checkManualTermsPrompt(terms: string[]) {
  return `A learner is building a vocabulary list and typed in the English terms below. For EACH term, judge whether it is a real, correctly spelled English word or phrase.

<terms>
${terms.map((w, i) => `${i + 1}. ${w}`).join("\n")}
</terms>

Rules for judging:
- Valid: any dictionary word in any inflected form (plurals, -ed, -ing, comparatives), phrasal verbs, idioms and fixed collocations ("take off", "in spite of"), common proper nouns and names, abbreviations and acronyms, and British or American spellings alike ("colour" / "color").
- Not valid: misspellings, non-English words, made-up words, or a phrase whose words do not combine into a meaningful English expression.
- When a term is not valid, give "suggestion": the most likely intended English word or phrase. If there is no plausible guess, use an empty string.

You MUST respond with ONLY a valid JSON array, no markdown code blocks, no additional text, with exactly one object per term in the same order:

[
  { "word": "as typed", "valid": true, "suggestion": "" },
  { "word": "as typed", "valid": false, "suggestion": "intended spelling" }
]

**Respond with ONLY the JSON array.`;
}
