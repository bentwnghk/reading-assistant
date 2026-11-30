/** Max words/phrases a learner can put in one self-made review list. */
export const MANUAL_VOCABULARY_MAX_ITEMS = 100;

/** Max characters of a single typed word/phrase. */
export const MANUAL_VOCABULARY_MAX_LENGTH = 80;

/** Max words in one phrase (longer input is a sentence, not a vocabulary item). */
export const MANUAL_VOCABULARY_MAX_PHRASE_WORDS = 8;

/** Items per AI call — small batches keep JSON valid and let a failure retry cheaply. */
export const MANUAL_VOCABULARY_AI_BATCH = 15;
