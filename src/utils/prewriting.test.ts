import { describe, expect, it } from "vitest";
import { Packer } from "docx";
import { RAW, RAW_BRIEF, SETTINGS, TASK } from "@/utils/prewriting.fixture";
import {
  PREWRITING_SECTIONS,
  PREWRITING_SUPPORT_LEVELS,
  annotateBlocks,
  defaultAgeFor,
  draftLines,
  extractJson,
  mindMapRows,
  parseSection,
  prewritingBriefSchema,
  prewritingWorksheetSchema,
  splitFrame,
  taskChanged,
  taskSnapshot,
  wordBox,
  type PrewritingWorksheet,
} from "@/utils/prewriting";
import { buildPrewritingDocx } from "@/utils/prewritingExport";
import { prewritingSectionPrompt } from "@/constants/prewritingPrompts";

function makeWorksheet(): PrewritingWorksheet {
  return {
    settings: SETTINGS,
    task: TASK,
    brief: prewritingBriefSchema.parse(RAW_BRIEF),
    sections: {
      pat: parseSection("pat", RAW.pat),
      structure: parseSection("structure", RAW.structure),
      language: parseSection("language", RAW.language),
      ideas: parseSection("ideas", RAW.ideas),
      plan: parseSection("plan", RAW.plan),
    },
    model: "m",
    generatedAt: 1,
  };
}

describe("parsing", () => {
  it("reads JSON out of fences and stray prose", () => {
    expect(extractJson('Sure!\n```json\n{"a": 1}\n```\nEnjoy')).toEqual({ a: 1 });
    expect(() => extractJson("no")).toThrow(SyntaxError);
  });

  it("keeps a parsed worksheet unchanged when it is validated again on save", () => {
    const worksheet = makeWorksheet();
    expect(prewritingWorksheetSchema.parse(JSON.parse(JSON.stringify(worksheet)))).toEqual(worksheet);
  });

  it("rejects a question without exactly one right answer", () => {
    const options = RAW.pat.purpose.options.map((o) => ({ ...o, correct: true }));
    expect(() => parseSection("pat", { ...RAW.pat, purpose: { ...RAW.pat.purpose, options } })).toThrow();
  });

  it("drops invalid items one by one", () => {
    const practice = [...RAW.language.practice, { sentence: "No gap here.", answer: "x" }, { sentence: "___ and ___", answer: "x" }, null];
    expect(parseSection("language", { ...RAW.language, practice }).practice).toHaveLength(3);
  });

  it("drops feature examples that are not in the model text", () => {
    const features = [
      ...RAW.structure.features,
      { name: "passive voice", use: "to ...", examples: ["was eaten"] },
      { name: "nouns", use: "to ...", examples: ["cinema", "loud"] },
    ];
    const parsed = parseSection("structure", { ...RAW.structure, features });
    expect(parsed.features.map((f) => f.name)).not.toContain("passive voice");
    expect(parsed.features.find((f) => f.name === "nouns")?.examples).toEqual(["cinema"]);
  });
});

describe("annotateBlocks", () => {
  const structure = parseSection("structure", RAW.structure);

  it("never changes the model text", () => {
    const joined = annotateBlocks(structure, () => true).map((b) => b.map((s) => s.text).join(""));
    expect(joined).toEqual(structure.blocks.map((b) => b.text));
  });

  it("marks whole words only and only the visible features", () => {
    const marks = annotateBlocks(structure, (f) => f === 2).flat().filter((s) => s.feature !== undefined);
    expect(marks.map((m) => m.text).sort()).toEqual(["I", "us", "we"]);
  });
});

describe("layout helpers", () => {
  it("gives nothing away in the word box and counts repeated labels", () => {
    const structure = parseSection("structure", RAW.structure);
    const labels = wordBox(structure).map((x) => x.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
    expect(wordBox({ ...structure, blocks: [...structure.blocks, structure.blocks[0]] }).find((x) => x.label === "Title")?.count).toBe(2);
  });

  it("offers enough draft lines for the word target", () => {
    const plan = parseSection("plan", RAW.plan);
    const total = (task = TASK) => draftLines({ settings: SETTINGS, task }, plan).reduce((a, b) => a + b, 0);
    expect(total() * 9).toBeGreaterThanOrEqual(150);
    expect(total({ ...TASK, suggestedWords: 400 }) * 9).toBeGreaterThanOrEqual(400);
  });

  it("splits frames at gaps written as underscores or dots", () => {
    expect(splitFrame("I went ___ with ____.")).toEqual(["I went ", " with ", "."]);
    expect(splitFrame("The best dish was ...")).toEqual(["The best dish was ", ""]);
  });

  it("keeps mind maps at three boxes across", () => {
    for (const n of [3, 4, 5, 6]) {
      const { above, below } = mindMapRows(Array.from({ length: n }, (_, i) => i));
      expect(above.length).toBeGreaterThan(0);
      expect(below.length).toBeLessThanOrEqual(3);
      expect([...above, ...below]).toHaveLength(n);
    }
  });
});

describe("topic defaults", () => {
  it("reads the level from the class, else the essay type", () => {
    const age = (className: string | null, essayType = "dse-part-a") => defaultAgeFor({ className, essayType });
    expect(age("S5 · English · Gp1")).toBe(16);
    expect(age("Form 1 · English · A")).toBe(12);
    expect(age("P4 · English · A")).toBe(9);
    expect(age("P1 · English · A")).toBe(8);
    expect(age("Science 3")).toBe(16);
    expect(age(null, "js-writing")).toBe(13);
  });

  it("notices an edited topic", () => {
    const topic = { ...TASK, questionImage: "" } as unknown as LanguageCheckTopic;
    expect(taskChanged(taskSnapshot(topic), topic)).toBe(false);
    expect(taskChanged(TASK, { ...topic, topic: "Something else" })).toBe(true);
    expect(taskChanged(TASK, { ...topic, questionImage: "data:" })).toBe(true);
  });
});

describe("prompts", () => {
  it("changes with the amount of help and the model-text choice", () => {
    const brief = prewritingBriefSchema.parse(RAW_BRIEF);
    for (const section of ["language", "ideas", "plan"] as const) {
      const prompts = PREWRITING_SUPPORT_LEVELS.map((level) =>
        prewritingSectionPrompt(
          section,
          { task: TASK, settings: { ...SETTINGS, support: { ...SETTINGS.support, [section]: level } }, hasImage: false },
          brief,
        ),
      );
      expect(new Set(prompts).size).toBe(3);
    }
    const model = (modelTopic: "parallel" | "same") =>
      prewritingSectionPrompt("structure", { task: TASK, settings: { ...SETTINGS, modelTopic }, hasImage: false }, brief);
    expect(model("parallel")).toContain("PARALLEL");
    expect(model("same")).toContain("THE STUDENT'S OWN TASK");
  });
});

describe("Word export", () => {
  const xml = async (worksheet: PrewritingWorksheet, version: "student" | "teacher", chinese = false) => {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(await Packer.toBuffer(buildPrewritingDocx({ worksheet, version, chinese })));
    return zip.file("word/document.xml")!.async("string");
  };

  it("keeps answers out of the student version", async () => {
    const worksheet = makeWorksheet();
    const student = await xml(worksheet, "student");
    const teacher = await xml(worksheet, "teacher");
    expect(teacher).toContain("☑");
    expect(student).not.toContain("☑");
    for (const secret of [RAW.pat.purpose.explanation, RAW.structure.features[1].examples.join("; ")]) {
      expect(teacher).toContain(secret);
      expect(student).not.toContain(secret);
    }
  });

  it("adds Chinese only when asked", async () => {
    const worksheet = makeWorksheet();
    expect(await xml(worksheet, "teacher")).not.toMatch(/\p{Script=Han}/u);
    expect(await xml(worksheet, "student", true)).toContain("美味的");
  });

  it("builds with any section missing and with either organiser", async () => {
    for (const section of PREWRITING_SECTIONS) {
      const worksheet = makeWorksheet();
      worksheet.sections[section] = null;
      expect(await xml(worksheet, "student")).toContain("Restaurant review");
    }
    const worksheet = makeWorksheet();
    worksheet.sections.ideas!.organizer = "flowchart";
    expect(await xml(worksheet, "student")).toContain("▼");
  });
});
