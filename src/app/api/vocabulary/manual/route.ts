import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { addManualVocabulary } from "@/lib/vocabulary";
import { createReviewList } from "@/lib/review-lists";
import { logActivity, getWeekStart } from "@/lib/activity";
import {
  refreshWeeklyStatsForUser,
  refreshAllTimeStatsForUser,
} from "@/lib/leaderboard";
import {
  checkAndUnlockAchievements,
  type NewlyUnlockedAchievement,
} from "@/lib/achievements";
import { MANUAL_VOCABULARY_MAX_ITEMS } from "@/constants/vocabularyManual";
import { parseError } from "@/utils/error";

const bodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  words: z
    .array(
      z.object({
        word: z.string().trim().min(1).max(120),
        syllabification: z.string().max(300).optional().default(""),
        partOfSpeech: z.string().max(60).optional().default(""),
        englishDefinition: z.string().max(1000).optional().default(""),
        chineseDefinition: z.string().max(1000).optional().default(""),
        example: z.string().max(1000).optional().default(""),
      })
    )
    .min(1)
    .max(MANUAL_VOCABULARY_MAX_ITEMS),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Normalise + dedupe (case-insensitive) so the list and the bank agree.
    const seen = new Set<string>();
    const words: ReviewListWord[] = [];
    for (const w of parsed.data.words) {
      const word = w.word.replace(/\s+/g, " ").trim().toLowerCase();
      if (!word || seen.has(word)) continue;
      seen.add(word);
      words.push({
        ...w,
        word,
        entryType: word.includes(" ") ? "phrase" : "word",
      });
    }

    const result = await addManualVocabulary(userId, words);
    const list = await createReviewList(userId, parsed.data.name, words);

    const addedTotal = result.added.words + result.added.phrases;
    let newlyUnlocked: NewlyUnlockedAchievement[] = [];
    if (addedTotal > 0) {
      // Same activity the reading glossary logs → Vocabulary Collected
      // achievement, streak and leaderboard pick it up automatically.
      await logActivity(userId, "glossary_add", {
        details: { wordCount: addedTotal },
      });
      Promise.all([
        refreshWeeklyStatsForUser(userId, getWeekStart()),
        refreshAllTimeStatsForUser(userId),
      ]).catch((err) =>
        console.error("[vocabulary/manual] Failed to refresh stats:", err)
      );
      try {
        newlyUnlocked = await checkAndUnlockAchievements(userId, "glossary_add");
      } catch (err) {
        console.error("[vocabulary/manual] Achievement check failed (non-fatal):", err);
      }
    }

    return NextResponse.json(
      { list, added: result.added, skipped: result.skipped, newlyUnlocked },
      { status: 201 }
    );
  } catch (error) {
    console.error("Manual vocabulary POST error:", error);
    return NextResponse.json({ error: parseError(error) }, { status: 500 });
  }
}
