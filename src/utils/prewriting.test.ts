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
  unnumberedStructure,
  wordBox,
  type PrewritingWorksheet,
} from "@/utils/prewriting";
import { buildPrewritingDocx } from "@/utils/prewritingExport";
import { modelWords, prewritingSectionPrompt } from "@/constants/prewritingPrompts";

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

describe("same parts in the model text and the plan", () => {
  const brief = prewritingBriefSchema.parse(RAW_BRIEF);
  const names = brief.stages.map((s) => s.name);

  it("names both after the analysis", () => {
    const blocks = RAW.structure.blocks.map((b) => ({ ...b, label: "Other" }));
    const stages = RAW.plan.stages.map((s) => ({ ...s, heading: "Other" }));
    expect(parseSection("structure", { ...RAW.structure, blocks }, brief).blocks.map((b) => b.label)).toEqual(names);
    expect(parseSection("plan", { ...RAW.plan, stages }, brief).stages.map((s) => s.heading)).toEqual(names);
  });

  it("hides the body numbers in the model text labels", () => {
    const structure = parseSection("structure", RAW.structure);
    const labels = [
      ["Body 1: Views that agree", "正文一：贊成的觀點"],
      ["Body paragraph 2 - reasons", "主體段落2：原因"],
      ["Body 3", "正文三"],
      ["Body language", "身體語言"],
    ];
    const blocks = labels.map(([label, labelZh]) => ({ ...structure.blocks[0], label, labelZh }));
    expect(unnumberedStructure({ ...structure, blocks }).blocks.map((b) => [b.label, b.labelZh])).toEqual([
      ["Views that agree", "贊成的觀點"],
      ["Reasons", "原因"],
      ["Body", "正文"],
      ["Body language", "身體語言"],
    ]);
  });

  it("rejects a split or merged part", () => {
    const blocks = [...RAW.structure.blocks, RAW.structure.blocks[2]];
    const stages = RAW.plan.stages.slice(1);
    expect(() => parseSection("structure", { ...RAW.structure, blocks }, brief)).toThrow(SyntaxError);
    expect(() => parseSection("plan", { ...RAW.plan, stages }, brief)).toThrow(SyntaxError);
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
    expect(wordBox({ ...structure, blocks: [...structure.blocks, structure.blocks[0]] }).find((x) => x.label === "Restaurant details")?.count).toBe(2);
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

  it("sizes the model text to the student's writing target, capped when young", () => {
    // Essay-type default (S1-3: 150 words) and the topic's own suggested length.
    expect(modelWords(15, 150)).toBe("128-165");
    expect(modelWords(17, 400)).toBe("340-440");
    // Young learners keep a readable model even when the task asks for more.
    expect(modelWords(8, 400)).toBe("85-110");
    expect(modelWords(11, 150)).toBe("128-165");
    expect(modelWords(12, 400)).toBe("136-176");
    // A short task gets a short model.
    expect(modelWords(16, 60)).toBe("51-66");
  });

  it("gives the model no other length than the writing task's", () => {
    const brief = prewritingBriefSchema.parse(RAW_BRIEF);
    const prompt = (task: typeof TASK, age: number) =>
      prewritingSectionPrompt("structure", { task, settings: { ...SETTINGS, age }, hasImage: false }, brief);
    const long = prompt({ ...TASK, suggestedWords: 400 }, 17);
    expect(long).toContain("Suggested length: about 400 words");
    expect(long).toContain("model length: 340-440 words");
    expect(long).toContain("in EXACTLY 4 parts");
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
    for (const secret of [
      RAW.pat.purpose.explanation,
      RAW.structure.features[1].examples.join("; "),
      RAW.ideas.nodes[0].sampleNotes[0],
      RAW.plan.stages[1].sampleNotes[0],
      RAW.plan.stages[1].sampleDraft,
      RAW.language.patterns[0].frameAnswer,
    ]) {
      expect(teacher).toContain(secret);
      expect(student).not.toContain(secret);
    }
  });

  it("adds Chinese only when asked", async () => {
    const worksheet = makeWorksheet();
    const plain = await xml(worksheet, "teacher");
    expect(plain).not.toMatch(/\p{Script=Han}/u);
    const bilingual = await xml(worksheet, "student", true);
    for (const zh of ["美味的", RAW.language.patterns[0].exampleZh, RAW.language.phrases[0].itemsZh[1]]) {
      expect(bilingual).toContain(zh);
    }
    expect(plain).not.toContain(RAW.language.patterns[0].exampleZh);
  });

  it("renders an older worksheet saved without sample answers", async () => {
    const worksheet = makeWorksheet();
    const old = JSON.parse(JSON.stringify(worksheet));
    for (const node of old.sections.ideas.nodes) {
      delete node.sampleNotes;
    }
    for (const stage of old.sections.plan.stages) {
      delete stage.sampleNotes;
      delete stage.sampleDraft;
    }
    const { default: JSZip } = await import("jszip");
    for (const version of ["student", "teacher"] as const) {
      const zip = await JSZip.loadAsync(await Packer.toBuffer(buildPrewritingDocx({ worksheet: old, version, chinese: false })));
      const xml = await zip.file("word/document.xml")!.async("string");
      expect(xml).toContain("Restaurant review");
    }
  });

  it("accepts an older worksheet saved without sample answers", () => {
    const worksheet = makeWorksheet();
    const { sampleNotes: _i, ...node } = RAW.ideas.nodes[0];
    const { sampleNotes: _p, sampleDraft: _d, ...stage } = RAW.plan.stages[0];
    const old = {
      ...worksheet,
      sections: {
        ...worksheet.sections,
        ideas: { ...worksheet.sections.ideas!, nodes: [node, ...RAW.ideas.nodes.slice(1)] },
        plan: { ...worksheet.sections.plan!, stages: [stage, ...RAW.plan.stages.slice(1)] },
      },
    };
    const parsed = prewritingWorksheetSchema.parse(old);
    expect(parsed.sections.ideas!.nodes[0].sampleNotes).toEqual([]);
    expect(parsed.sections.plan!.stages[0].sampleDraft).toBe("");
    const { frameAnswer: _f, exampleZh: _e, ...pattern } = RAW.language.patterns[0];
    const { itemsZh: _z, ...phraseGroup } = RAW.language.phrases[0];
    const language = prewritingWorksheetSchema.parse({
      ...worksheet,
      sections: {
        ...worksheet.sections,
        language: { ...worksheet.sections.language!, patterns: [pattern], phrases: [phraseGroup] },
      },
    }).sections.language!;
    expect(language.patterns[0].frameAnswer).toBe("");
    expect(language.patterns[0].exampleZh).toBe("");
    expect(language.phrases[0].itemsZh).toEqual([]);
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
