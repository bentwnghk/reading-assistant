import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  HeightRule,
  LeaderType,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
  type ParagraphChild,
} from "docx";
import { saveAs } from "file-saver";
import { LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE } from "@/constants/languageCheck";
import {
  PREWRITING_ANSWER_COLOR as ANSWER,
  PREWRITING_CARD_COLORS as CARDS,
  PREWRITING_COLORS as COLORS,
  PREWRITING_HIGHLIGHTS as HIGHLIGHTS,
  PREWRITING_LABELS as L,
  PREWRITING_PAT_COLORS as PAT_COLORS,
  type PrewritingLabel,
} from "@/constants/prewritingLabels";
import { C, FONT, MARGIN, PAGE_WIDTH, WIDTH, gap, para, run } from "@/utils/languageCheckLearnExport";
import {
  annotateBlocks,
  draftLines,
  flowchartPages,
  isYoung,
  mindMapRows,
  planLines,
  splitFrame,
  unnumberedStructure,
  wordBox,
  wordTarget,
  type PrewritingIdeas,
  type PrewritingLanguage,
  type PrewritingPat,
  type PrewritingPlan,
  type PrewritingSection,
  type PrewritingStructure,
  type PrewritingWorksheet,
} from "@/utils/prewriting";

/**
 * Word version of the pre-writing worksheet. Built from ordinary tables and
 * paragraphs only (no drawings or text boxes), so teachers can edit all of it.
 * `PrewritingSheet.tsx` is the on-screen twin: keep the two in step.
 */

export interface PrewritingExportOptions {
  worksheet: PrewritingWorksheet;
  version: "student" | "teacher";
  chinese: boolean;
  schoolName?: string;
}

type Block = Paragraph | Table;

interface Ctx extends PrewritingExportOptions {
  teacher: boolean;
  /** Body size in half-points. */
  size: number;
}

const NONE = { style: BorderStyle.NONE, size: 0, color: "auto" } as const;
const edge = (color: string, size = 8) => ({ style: BorderStyle.SINGLE, size, color }) as const;
const RULE = "94A3B8";
const nbsp = (n: number) => "\u00A0".repeat(n);

// ─── Grid: rows of cells at arbitrary x-positions ────────────────────────────

interface Cell {
  from: number;
  to: number;
  children: Paragraph[];
  fill?: string;
  /** Colour of the whole outline. */
  outline?: string;
  outlineSize?: number;
  /** Colour of a thick left bar. */
  bar?: string;
  /** Left edge only: draws a connector line. */
  stub?: string;
  middle?: boolean;
  tight?: boolean;
}

interface Row {
  cells: Cell[];
  height?: number;
  splittable?: boolean;
}

/** Table whose columns are the union of all cell edges, so rows may differ in layout. */
function grid(rows: Row[], start = 0, end = WIDTH): Table {
  const stops = [...new Set([start, end, ...rows.flatMap((r) => r.cells.flatMap((c) => [c.from, c.to]))])].sort(
    (a, b) => a - b,
  );
  const span = (from: number, to: number) => stops.filter((s) => s >= from && s < to).length;
  const build = (cell: Cell) => {
    const outline = cell.outline ? edge(cell.outline, cell.outlineSize) : NONE;
    const padX = cell.tight ? 60 : 150;
    const padY = cell.tight ? 0 : 100;
    return new TableCell({
      children: cell.children.length ? cell.children : [gap(20)],
      columnSpan: span(cell.from, cell.to),
      width: { size: cell.to - cell.from, type: WidthType.DXA },
      shading: cell.fill ? { type: "clear", fill: cell.fill, color: "auto" } : undefined,
      borders: {
        top: outline,
        bottom: outline,
        right: outline,
        left: cell.bar ? edge(cell.bar, 36) : cell.stub ? edge(cell.stub, 12) : outline,
      },
      margins: { top: padY, bottom: padY, left: padX, right: padX },
      verticalAlign: cell.middle ? VerticalAlign.CENTER : VerticalAlign.TOP,
    });
  };
  return new Table({
    width: { size: end - start, type: WidthType.DXA },
    columnWidths: stops.slice(1).map((s, i) => s - stops[i]),
    layout: TableLayoutType.FIXED,
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
    rows: rows.map((row) => {
      const cells: Cell[] = [];
      let x = start;
      for (const cell of row.cells) {
        if (cell.from > x) cells.push({ from: x, to: cell.from, children: [], tight: true });
        cells.push(cell);
        x = cell.to;
      }
      if (x < end) cells.push({ from: x, to: end, children: [], tight: true });
      return new TableRow({
        cantSplit: !row.splittable,
        height: row.height ? { value: row.height, rule: HeightRule.ATLEAST } : undefined,
        children: cells.map(build),
      });
    }),
  });
}

const full = (children: Paragraph[], o: Partial<Cell> = {}): Table =>
  grid([{ cells: [{ from: 0, to: WIDTH, children, ...o }] }]);

/** Two cards side by side per row, with a gutter. */
function pairs(cards: Omit<Cell, "from" | "to">[]): Block[] {
  const gutter = 200;
  const half = (WIDTH - gutter) / 2;
  const out: Block[] = [];
  for (let i = 0; i < cards.length; i += 2) {
    const two = cards.slice(i, i + 2);
    out.push(
      grid([
        {
          cells: two.map((c, j) => ({
            ...c,
            from: j === 0 ? 0 : half + gutter,
            to: j === 0 && two.length > 1 ? half : WIDTH,
          })),
        },
      ]),
      gap(140),
    );
  }
  return out;
}

// ─── Text helpers ────────────────────────────────────────────────────────────

function gloss(ctx: Ctx, zh: string | undefined, size = ctx.size - 3): TextRun[] {
  return ctx.chinese && zh ? [run(`  ${zh}`, { color: C.muted, size })] : [];
}

const label = (ctx: Ctx, l: PrewritingLabel, o: Parameters<typeof run>[1] = {}): TextRun[] => [
  run(l.en, o),
  ...gloss(ctx, l.zh, o.size ? o.size - 3 : undefined),
];

const hint = (ctx: Ctx, l: PrewritingLabel) =>
  para([run(l.en, { italics: true, color: "475569", size: ctx.size }), ...gloss(ctx, l.zh)], {
    after: 140,
    keepNext: true,
  });

const subheading = (ctx: Ctx, l: PrewritingLabel, color: string) =>
  para(label(ctx, l, { bold: true, color, size: ctx.size + 4 }), { before: 140, after: 60, keepNext: true });

/** A ruled line from the end of `lead` to the right edge of a `width` wide area. */
function ruled(ctx: Ctx, width: number, lead: ParagraphChild[] = [], tail = "", keepNext = false): Paragraph {
  return new Paragraph({
    keepNext,
    tabStops: [{ type: TabStopType.RIGHT, position: width, leader: LeaderType.UNDERSCORE }],
    spacing: { before: isYoung(ctx.worksheet.settings) ? 240 : 170, after: 0, line: 290 },
    children: [
      ...lead,
      new TextRun({ children: ["\t"], color: RULE, size: ctx.size }),
      ...(tail ? [run(tail, { size: ctx.size })] : []),
    ],
  });
}

const ruledLines = (ctx: Ctx, width: number, count: number) =>
  Array.from({ length: Math.max(0, count) }, () => ruled(ctx, width));

/** A sentence frame; its last gap runs to the edge when only punctuation follows. */
function frameLine(ctx: Ctx, width: number, frame: string): Paragraph {
  const parts = splitFrame(frame);
  const last = parts[parts.length - 1].trim();
  const open = parts.length > 1 && last.length <= 2;
  const lead: ParagraphChild[] = [];
  parts.forEach((part, i) => {
    const isLast = i === parts.length - 1;
    if (isLast && open) return;
    lead.push(run(part, { size: ctx.size }));
    if (!isLast && !(open && i === parts.length - 2)) {
      lead.push(run(nbsp(22), { underline: true, color: RULE, size: ctx.size }));
    }
  });
  return open
    ? ruled(ctx, width, lead, last)
    : para(lead, { before: 170, after: 0, line: 340 });
}

const pageBreak = () =>
  new Paragraph({ pageBreakBefore: true, spacing: { before: 0, after: 0, line: 20, lineRule: "exact" }, children: [] });

function sectionHeading(ctx: Ctx, section: PrewritingSection, number: string, title: PrewritingLabel, newPage: boolean): Block[] {
  const color = COLORS[section];
  const badge = 760;
  return [
    ...(newPage
      ? [pageBreak()]
      : [gap(160)]),
    grid([
      {
        cells: [
          {
            from: 0,
            to: badge,
            fill: color.main,
            middle: true,
            children: [
              para([run(number, { bold: true, color: C.white, size: 34 })], {
                align: AlignmentType.CENTER,
                after: 0,
                keepNext: true,
              }),
            ],
          },
          {
            from: badge,
            to: WIDTH,
            fill: color.soft,
            middle: true,
            children: [
              new Paragraph({
                heading: HeadingLevel.HEADING_1,
                keepNext: true,
                spacing: { before: 0, after: 0 },
                children: label(ctx, title, { bold: true, color: color.main, size: 32 }),
              }),
            ],
          },
        ],
      },
    ]),
    gap(120),
  ];
}

// ─── Cover ───────────────────────────────────────────────────────────────────

function cover(ctx: Ctx): Block[] {
  const { worksheet, chinese } = ctx;
  const { task, brief } = worksheet;
  const field = (l: PrewritingLabel, from: number, to: number): Cell => ({
    from,
    to,
    tight: true,
    children: [
      ruled(ctx, to - from - 240, [
        run(`${l.en}${chinese ? ` ${l.zh}` : ""}: `, { bold: true, color: C.muted, size: 21 }),
      ]),
    ],
  });
  const meta = [
    LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE[task.essayType].label,
    `${brief.textType.charAt(0).toUpperCase()}${brief.textType.slice(1)}${chinese && brief.textTypeZh ? ` ${brief.textTypeZh}` : ""}`,
    `${wordTarget(task)} ${L.words.en}`,
  ].join("   |   ");
  return [
    ...(ctx.schoolName
      ? [para([run(ctx.schoolName, { bold: true, color: C.muted, size: 21 })], { after: 40 })]
      : []),
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { before: 0, after: 80 },
      children: [
        ...label(ctx, L.docTitle, { bold: true, color: C.ink, size: 46 }),
      ],
    }),
    ...(ctx.teacher
      ? [para([run(L.teacherVersion.en, { bold: true, color: ANSWER, size: 26 })], { after: 60 })]
      : []),
    grid([{ cells: [field(L.name, 0, 4800), field(L.class, 4800, 7100), field(L.date, 7100, WIDTH)] }]),
    gap(180),
    full(
      [
        para(label(ctx, L.task, { bold: true, color: C.sky, size: ctx.size }), { after: 40 }),
        para([run(task.title, { bold: true, color: C.ink, size: 28 })], { after: 60 }),
        ...task.topic
          .split(/\n+/)
          .filter((line) => line.trim())
          .map((line) => para([run(line, { size: ctx.size })], { after: 60 })),
        ...(task.imageSize > 0
          ? [para(label(ctx, L.seeImage, { italics: true, color: "475569", size: ctx.size - 1 }), { after: 60 })]
          : []),
        para([run(meta, { color: C.muted, size: ctx.size - 2 })], { before: 40, after: 0 }),
      ],
      { outline: C.skyLine, fill: C.skyBg },
    ),
  ];
}

// ─── 1 Purpose, audience, tone ───────────────────────────────────────────────

function patBlocks(ctx: Ctx, pat: PrewritingPat): Block[] {
  const out: Block[] = [hint(ctx, L.patHint)];
  for (const key of ["purpose", "audience", "tone"] as const) {
    const q = pat[key];
    const color = PAT_COLORS[key];
    const option = (o: (typeof q.options)[number]) => {
      const chosen = ctx.teacher && o.correct;
      return [
        run(chosen ? "☑" : "☐", { color: chosen ? ANSWER : C.muted, size: ctx.size + 4 }),
        run(`  ${o.text}`, { size: ctx.size, bold: chosen, color: chosen ? ANSWER : C.body }),
      ];
    };
    out.push(
      grid([
        {
          cells: [
            {
              from: 0,
              to: 1800,
              fill: color.main,
              middle: true,
              children: [
                para([run(L[key].en, { bold: true, color: C.white, size: ctx.size + 3 })], { after: 0 }),
                ...(ctx.chinese ? [para([run(L[key].zh, { color: C.white, size: ctx.size - 2 })], { after: 0 })] : []),
              ],
            },
            {
              from: 1800,
              to: WIDTH,
              fill: color.soft,
              children: [
                para([
                  run(q.question, { bold: true, color: C.ink, size: ctx.size }),
                  ...gloss(ctx, q.questionZh),
                  run(`  ${(key === "tone" ? L.tickMany : L.tickOne).en}`, { italics: true, color: C.muted, size: ctx.size - 2 }),
                ]),
                ...(key === "tone"
                  ? [
                      para(
                        q.options.flatMap((o, i) => [...(i ? [run("      ", { size: ctx.size })] : []), ...option(o)]),
                        { after: 40 },
                      ),
                    ]
                  : q.options.map((o) => para(option(o), { after: 40 }))),
                ...(ctx.teacher && q.explanation
                  ? [para([run(q.explanation, { italics: true, color: ANSWER, size: ctx.size - 2 })], { after: 0 })]
                  : []),
              ],
            },
          ],
        },
      ]),
      gap(110),
    );
  }
  if (pat.reminders.length) {
    out.push(
      full(
        [
          para(label(ctx, L.reminders, { bold: true, color: COLORS.pat.main, size: ctx.size }), { after: 60 }),
          ...pat.reminders.map((r) =>
            para([run("•  ", { color: COLORS.pat.main, size: ctx.size }), run(r.text, { size: ctx.size }), ...gloss(ctx, r.textZh)], {
              after: 40,
            }),
          ),
        ],
        { outline: COLORS.pat.line },
      ),
    );
  }
  return out;
}

// ─── 2 Text type ─────────────────────────────────────────────────────────────

function structureBlocks(ctx: Ctx, saved: PrewritingStructure): Block[] {
  const structure = unnumberedStructure(saved);
  const color = COLORS.structure;
  const { teacher } = ctx;
  // Students get the first feature highlighted as a worked example.
  const segments = annotateBlocks(structure, (f) => teacher || f === 0);
  const labelWidth = 2900;
  const box = wordBox(structure);
  const zhOf = (text: string) => structure.blocks.find((b) => b.label === text)?.labelZh;
  const out: Block[] = [];
  if (structure.intro) {
    out.push(para([run(structure.intro, { size: ctx.size }), ...gloss(ctx, structure.introZh)], { after: 100 }));
  }
  out.push(
    hint(ctx, L.labelHint),
    full(
      [
        para(
          [
            run(`${L.wordBox.en}:  `, { bold: true, color: color.main, size: ctx.size }),
            ...box.flatMap(({ label: text, count }, i) => [
              ...(i ? [run("    /    ", { color: color.line, size: ctx.size })] : []),
              run(count > 1 ? `${text} (×${count})` : text, { bold: true, size: ctx.size }),
              ...gloss(ctx, zhOf(text)),
            ]),
          ],
          { after: 0, line: 330 },
        ),
      ],
      { outline: color.line, fill: color.soft },
    ),
    gap(130),
    grid(
      structure.blocks.map((block, i) => ({
        splittable: block.text.length > 900,
        cells: [
          {
            from: 0,
            to: labelWidth,
            outline: color.line,
            fill: color.soft,
            children: [
              teacher
                ? para([
                    run(`${i + 1}  `, { bold: true, color: color.main, size: ctx.size }),
                    run(block.label, { bold: true, color: ANSWER, size: ctx.size }),
                    ...gloss(ctx, block.labelZh),
                  ])
                : ruled(ctx, labelWidth - 320, [run(`${i + 1}  `, { bold: true, color: color.main, size: ctx.size })]),
              ...(block.note
                ? [para([run(block.note, { color: "475569", size: ctx.size - 3 })], { before: 60, after: 0, line: 250 })]
                : []),
            ],
          },
          {
            from: labelWidth,
            to: WIDTH,
            outline: color.line,
            children: segmentParagraphs(ctx, segments[i]),
          },
        ],
      })),
    ),
    subheading(ctx, L.features, color.main),
    hint(ctx, L.featuresHint),
    featureTable(ctx, structure),
  );
  return out;
}

/** Highlighted text, starting a new paragraph at every line break. */
function segmentParagraphs(ctx: Ctx, segments: ReturnType<typeof annotateBlocks>[number]): Paragraph[] {
  const lines: TextRun[][] = [[]];
  for (const s of segments) {
    s.text.split(/\n+/).forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (!part) return;
      lines[lines.length - 1].push(
        run(part, {
          size: ctx.size,
          fill: s.feature === undefined ? undefined : HIGHLIGHTS[s.feature % HIGHLIGHTS.length],
        }),
      );
    });
  }
  return lines.filter((l) => l.length).map((l) => para(l, { after: 60, line: 310 }));
}

function featureTable(ctx: Ctx, structure: PrewritingStructure): Table {
  const color = COLORS.structure;
  const a = 2700;
  const b = 5900;
  const head = (l: PrewritingLabel, from: number, to: number): Cell => ({
    from,
    to,
    fill: color.main,
    outline: color.main,
    children: [
      para([run(`${l.en}${ctx.chinese ? ` ${l.zh}` : ""}`, { bold: true, color: C.white, size: ctx.size - 1 })], {
        after: 0,
        keepNext: true,
      }),
    ],
  });
  return grid([
    { cells: [head(L.featureItem, 0, a), head(L.featureUse, a, b), head(L.featureExamples, b, WIDTH)] },
    ...structure.features.map((f, i) => {
      const show = ctx.teacher || i === 0;
      // Every row but the last holds on to the next, so the table moves as a whole.
      const keepNext = i < structure.features.length - 1;
      return {
        cells: [
          {
            from: 0,
            to: a,
            outline: color.line,
            children: [
              para(
                [
                  run("  ", { fill: HIGHLIGHTS[i % HIGHLIGHTS.length], size: ctx.size }),
                  run(`  ${f.name}`, { bold: true, size: ctx.size }),
                  ...gloss(ctx, f.nameZh),
                ],
                { after: 0, keepNext },
              ),
            ],
          },
          { from: a, to: b, outline: color.line, children: [para([run(f.use, { size: ctx.size })], { after: 0, keepNext })] },
          {
            from: b,
            to: WIDTH,
            outline: color.line,
            children: show
              ? [
                  para(
                    [run(f.examples.join("; "), { italics: true, color: ctx.teacher ? ANSWER : C.body, size: ctx.size })],
                    { after: 0, keepNext },
                  ),
                ]
              : [0, 1].map(() => ruled(ctx, WIDTH - b - 320, [], "", keepNext)),
          },
        ],
      };
    }),
  ]);
}

// ─── 3 Language ──────────────────────────────────────────────────────────────

function languageBlocks(ctx: Ctx, language: PrewritingLanguage): Block[] {
  const color = COLORS.language;
  const out: Block[] = [subheading(ctx, L.vocabulary, color.main), hint(ctx, L.vocabularyHint)];
  out.push(
    ...pairs(
      language.groups.map((g, i) => {
        const card = CARDS[i % CARDS.length];
        return {
          fill: card.soft,
          bar: card.main,
          children: [
            para([run(g.heading, { bold: true, color: card.main, size: ctx.size + 1 }), ...gloss(ctx, g.headingZh)], {
              after: 60,
            }),
            ...g.sets.flatMap((set) => {
              const lead = set.label ? [run(`${set.label}:  `, { bold: true, size: ctx.size })] : [];
              // Glossed words need a line each; bare words can share one.
              if (set.items.some((item) => item.meaning || (ctx.chinese && item.zh))) {
                return [
                  ...(lead.length ? [para(lead, { before: 40, after: 20 })] : []),
                  ...set.items.map((item) =>
                    para(
                      [
                        run(item.term, { bold: true, size: ctx.size }),
                        ...(item.meaning ? [run(`  ${item.meaning}`, { color: "475569", size: ctx.size - 2 })] : []),
                        ...gloss(ctx, item.zh),
                      ],
                      { after: 30, line: 264 },
                    ),
                  ),
                ];
              }
              return [para([...lead, run(set.items.map((x) => x.term).join("      "), { size: ctx.size })], { after: 50, line: 320 })];
            }),
          ],
        };
      }),
    ),
    full([ruled(ctx, WIDTH - 320, [...label(ctx, L.myWords, { bold: true, color: color.main, size: ctx.size }), run("  ")]), ruled(ctx, WIDTH - 320)], {
      outline: color.line,
    }),
  );

  if (language.practice.length) {
    out.push(subheading(ctx, L.practice, color.main), hint(ctx, L.practiceHint));
    language.practice.forEach((item, i) => {
      const [before, after] = splitFrame(item.sentence);
      out.push(
        para(
          [
            run(`${i + 1}.  ${before}`, { size: ctx.size }),
            ctx.teacher
              ? run(` ${item.answer} `, { bold: true, underline: true, color: ANSWER, size: ctx.size })
              : run(nbsp(26), { underline: true, color: RULE, size: ctx.size }),
            run(after ?? "", { size: ctx.size }),
          ],
          { after: 80, line: 330 },
        ),
      );
    });
  }

  out.push(
    subheading(ctx, L.patterns, color.main),
    grid(
      language.patterns.map((p) => ({
        cells: [
          {
            from: 0,
            to: WIDTH,
            outline: color.line,
            children: [
              para([
                run(`${p.use}:  `, { size: ctx.size }),
                run(p.pattern, { bold: true, color: color.main, size: ctx.size }),
                ...gloss(ctx, p.useZh),
              ]),
              para([run(p.example, { italics: true, color: C.sky, size: ctx.size }), ...gloss(ctx, p.exampleZh)], {
                after: p.frame ? 20 : 0,
              }),
              ...(p.frame
                ? ctx.teacher && p.frameAnswer
                  ? [
                      para([run(`${L.yourTurn.en}:  ${p.frame}`, { italics: true, color: C.muted, size: ctx.size })], {
                        after: 30,
                      }),
                      para(
                        [
                          run(`${L.frameAnswer.en}${ctx.chinese ? ` ${L.frameAnswer.zh}` : ""}:  `, {
                            bold: true,
                            color: ANSWER,
                            size: ctx.size,
                          }),
                          run(p.frameAnswer, { italics: true, color: ANSWER, size: ctx.size }),
                        ],
                        { after: 0 },
                      ),
                    ]
                  : [frameLine(ctx, WIDTH - 320, `${L.yourTurn.en}:  ${p.frame}`)]
                : []),
            ],
          },
        ],
      })),
    ),
  );

  if (language.phrases.length) {
    out.push(
      subheading(ctx, L.phrases, color.main),
      grid(
        language.phrases.flatMap((group) => {
          const rows: Row[] = [
            {
              cells: [
                {
                  from: 0,
                  to: WIDTH,
                  fill: color.main,
                  children: [
                    para(
                      [
                        run(`${group.heading}${ctx.chinese && group.headingZh ? `  ${group.headingZh}` : ""}`, {
                          bold: true,
                          color: C.white,
                          size: ctx.size,
                        }),
                      ],
                      { after: 0, keepNext: true },
                    ),
                  ],
                },
              ],
            },
          ];
          for (let i = 0; i < group.items.length; i += 2) {
            const two = group.items.slice(i, i + 2).map((text, j) => ({ text, zh: group.itemsZh?.[i + j] }));
            rows.push({
              cells: two.map((item, j) => ({
                from: j === 0 ? 0 : WIDTH / 2,
                to: j === 0 && two.length > 1 ? WIDTH / 2 : WIDTH,
                fill: color.soft,
                children: [
                  para([run(item.text, { italics: true, size: ctx.size }), ...gloss(ctx, item.zh)], { after: 0 }),
                ],
              })),
            });
          }
          return rows;
        }),
      ),
    );
  }
  return out;
}

// ─── 4 Ideas ─────────────────────────────────────────────────────────────────

function nodeChildren(ctx: Ctx, node: PrewritingIdeas["nodes"][number], color: string, width: number): Paragraph[] {
  // Worksheet rows saved before sample answers existed have no sampleNotes.
  const notes = node.sampleNotes ?? [];
  return [
    para([run(node.title, { bold: true, color, size: ctx.size + 1 }), ...gloss(ctx, node.titleZh)], { after: 40 }),
    ...node.questions.map((q) => para([run(q, { size: ctx.size - 1 })], { after: 30, line: 250 })),
    ...(node.examples.length
      ? [
          para([run(`${L.eg.en} ${node.examples.join(" / ")}`, { italics: true, color: C.muted, size: ctx.size - 2 })], {
            after: 30,
            line: 250,
          }),
        ]
      : []),
    ...(node.starter ? [frameLine(ctx, width - 320, node.starter)] : []),
    ...(ctx.teacher && notes.length
      ? [
          para(label(ctx, L.sampleNotes, { bold: true, color: ANSWER, size: ctx.size - 2 }), {
            before: 100,
            after: 20,
            keepNext: true,
          }),
          ...notes.map((note) =>
            para([run(`•  ${note}`, { color: ANSWER, size: ctx.size - 1 })], { after: 20, line: 250 }),
          ),
        ]
      : []),
  ];
}

function ideasBlocks(ctx: Ctx, ideas: PrewritingIdeas): Block[] {
  const color = COLORS.ideas;
  // Space left on the page once the heading is in place, shared by the boxes.
  const room = 11600;
  const out: Block[] = [hint(ctx, L.ideasHint)];
  const centre = (from: number, to: number): Cell => ({
    from,
    to,
    fill: color.main,
    middle: true,
    children: [
      para([run(ideas.centre, { bold: true, color: C.white, size: ctx.size + 4 })], { align: AlignmentType.CENTER, after: 0 }),
    ],
  });

  if (ideas.organizer === "flowchart") {
    const boxWidth = Math.round(WIDTH * 0.8);
    const offset = WIDTH - boxWidth;
    let index = 0;
    flowchartPages(ideas, ctx.worksheet.settings).forEach((nodes, page) => {
      const height = Math.min(4200, Math.round((room - 700) / nodes.length) - 380);
      if (page > 0) out.push(pageBreak());
      out.push(
        grid([
          ...(page === 0 ? [{ cells: [centre(0, WIDTH)] }] : []),
          ...nodes.flatMap((node): Row[] => {
            const i = index++;
            const card = CARDS[i % CARDS.length];
            const from = i % 2 ? offset : 0;
            return [
              {
                cells: [
                  {
                    from: offset,
                    to: boxWidth,
                    tight: true,
                    children: [
                      para([run("▼", { color: color.main, size: 22 })], {
                        align: AlignmentType.CENTER,
                        after: 0,
                        line: 240,
                        keepNext: true,
                      }),
                    ],
                  },
                ],
              },
              {
                height,
                cells: [
                  {
                    from,
                    to: from + boxWidth,
                    outline: card.main,
                    outlineSize: 12,
                    children: nodeChildren(ctx, node, card.main, boxWidth),
                  },
                ],
              },
            ];
          }),
        ]),
      );
    });
    return out;
  }

  const { above, below } = mindMapRows(ideas.nodes);
  const gutter = 180;
  const nodeRow = (nodes: typeof above, offset: number): Row => {
    const width = Math.floor((WIDTH - gutter * (nodes.length - 1)) / nodes.length);
    return {
      height: Math.round((room - 1700) / 2),
      cells: nodes.map((node, i) => {
        const card = CARDS[(offset + i) % CARDS.length];
        const from = i * (width + gutter);
        return {
          from,
          to: i === nodes.length - 1 ? WIDTH : from + width,
          outline: card.main,
          outlineSize: 12,
          fill: card.soft,
          children: nodeChildren(ctx, node, card.main, width),
        };
      }),
    };
  };
  const stubRow = (nodes: typeof above): Row => ({
    height: 380,
    cells: nodes.map((_, i) => {
      const width = Math.floor((WIDTH - gutter * (nodes.length - 1)) / nodes.length);
      const mid = i * (width + gutter) + Math.round(width / 2);
      return { from: mid, to: mid + 400, stub: color.main, tight: true, children: [] };
    }),
  });
  out.push(
    grid([
      nodeRow(above, 0),
      stubRow(above),
      { height: 850, cells: [centre(Math.round(WIDTH * 0.12), Math.round(WIDTH * 0.88))] },
      stubRow(below),
      nodeRow(below, above.length),
    ]),
  );
  return out;
}

// ─── 5 Plan and draft ────────────────────────────────────────────────────────

function planBlocks(ctx: Ctx, plan: PrewritingPlan): Block[] {
  const color = COLORS.plan;
  const left = 5500;
  const gutter = 160;
  const out: Block[] = [hint(ctx, L.planHint)];
  for (const [i, stage] of plan.stages.entries()) {
    const notes = stage.sampleNotes ?? [];
    out.push(
      grid([
        {
          cells: [
            {
              from: 0,
              to: left,
              outline: color.main,
              children: [
                para(
                  [run(`${i + 1}  ${stage.heading}`, { bold: true, color: color.main, size: ctx.size }), ...gloss(ctx, stage.headingZh)],
                  { after: 0 },
                ),
                ...(ctx.teacher && notes.length
                  ? [
                      ...stage.prompts.map((p) =>
                        para([run(`${p} …`, { italics: true, color: C.muted, size: ctx.size - 2 })], { after: 20, line: 240 }),
                      ),
                      gap(80),
                      para(label(ctx, L.samplePlan, { bold: true, color: ANSWER, size: ctx.size - 2 }), {
                        after: 20,
                        keepNext: true,
                      }),
                      ...notes.map((n) =>
                        para([run(`•  ${n}`, { color: ANSWER, size: ctx.size })], { after: 30, line: 270 }),
                      ),
                    ]
                  : [
                      ...stage.prompts.flatMap((p) => [
                        ruled(ctx, left - 320, [run(`${p} `, { size: ctx.size })]),
                        ruled(ctx, left - 320),
                      ]),
                      ...ruledLines(ctx, left - 320, planLines(stage)),
                    ]),
              ],
            },
            {
              from: left + gutter,
              to: WIDTH,
              fill: color.soft,
              children: stage.questions.flatMap((q) => [
                para([run("•  ", { color: color.main, size: ctx.size }), run(q.question, { bold: true, size: ctx.size - 1 })], {
                  after: q.hint ? 10 : 60,
                  line: 260,
                }),
                ...(q.hint
                  ? [para([run(q.hint, { italics: true, color: C.muted, size: ctx.size - 2 })], { indent: 200, after: 60, line: 250 })]
                  : []),
              ]),
            },
          ],
        },
      ]),
      gap(130),
    );
  }
  return out;
}

function draftBlocks(ctx: Ctx, plan: PrewritingPlan): Block[] {
  const color = COLORS.plan;
  const side = 2300;
  const width = WIDTH - side - 320;
  const lines = draftLines(ctx.worksheet, plan);
  const bullets = (l: PrewritingLabel, items: { text: string; textZh: string }[], mark: string): Block[] =>
    items.length
      ? [
          gap(150),
          full(
            [
              para(label(ctx, l, { bold: true, color: color.main, size: ctx.size + 1 }), { after: 60 }),
              ...items.map((item) =>
                para([run(`${mark}  `, { color: color.main, size: ctx.size }), run(item.text, { size: ctx.size }), ...gloss(ctx, item.textZh)], {
                  after: 40,
                }),
              ),
            ],
            { outline: color.line, fill: color.soft },
          ),
        ]
      : [];
  return [
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      pageBreakBefore: true,
      spacing: { before: 0, after: 60 },
      children: [
        ...label(ctx, L.draft, { bold: true, color: color.main, size: 30 }),
        run(`   (${wordTarget(ctx.worksheet.task)} ${L.words.en})`, { color: C.muted, size: ctx.size }),
      ],
    }),
    hint(ctx, L.draftHint),
    grid(
      plan.stages.map((stage, i) => ({
        splittable: lines[i] > 12 || (ctx.teacher && (stage.sampleDraft ?? "").length > 600),
        cells: [
          {
            from: 0,
            to: side,
            children: [
              para([run(stage.heading, { bold: true, color: color.main, size: ctx.size - 2 })], { after: 30, line: 250 }),
              ...stage.questions.map((q) => para([run(q.question, { color: "475569", size: ctx.size - 4 })], { after: 30, line: 230 })),
            ],
          },
          {
            from: side,
            to: WIDTH,
            outline: color.line,
            children:
              ctx.teacher && stage.sampleDraft
                ? [
                    para(label(ctx, L.sampleDraft, { bold: true, color: ANSWER, size: ctx.size - 2 }), {
                      after: 30,
                      keepNext: true,
                    }),
                    ...(stage.sampleDraft ?? "")
                      .split(/\n+/)
                      .filter((x) => x.trim())
                      .map((x) =>
                        para([run(x, { italics: true, color: ANSWER, size: ctx.size })], { after: 40, line: 290 }),
                      ),
                  ]
                : [
                    ...stage.frames.map((f) => frameLine(ctx, width, f)),
                    ...ruledLines(ctx, width, Math.max(1, lines[i] - stage.frames.length * 2)),
                    gap(60),
                  ],
          },
        ],
      })),
    ),
    ...bullets(L.tips, plan.tips, "•"),
    ...bullets(L.checklist, plan.checklist, "☐"),
  ];
}

// ─── Document ────────────────────────────────────────────────────────────────

export function buildPrewritingDocx(options: PrewritingExportOptions): Document {
  const { worksheet, version } = options;
  const { sections } = worksheet;
  const ctx: Ctx = {
    ...options,
    teacher: version === "teacher",
    size: isYoung(worksheet.settings) ? 24 : 22,
  };
  const children: Block[] = cover(ctx);
  if (sections.pat) children.push(...sectionHeading(ctx, "pat", "1", L.pat, false), ...patBlocks(ctx, sections.pat));
  if (sections.structure) {
    children.push(...sectionHeading(ctx, "structure", "2", L.structure, true), ...structureBlocks(ctx, sections.structure));
  }
  if (sections.language) {
    children.push(...sectionHeading(ctx, "language", "3", L.language, true), ...languageBlocks(ctx, sections.language));
  }
  if (sections.ideas) children.push(...sectionHeading(ctx, "ideas", "4", L.ideas, true), ...ideasBlocks(ctx, sections.ideas));
  if (sections.plan) {
    children.push(
      ...sectionHeading(ctx, "plan", "5", L.plan, true),
      ...planBlocks(ctx, sections.plan),
      ...draftBlocks(ctx, sections.plan),
    );
  }
  // Word needs a paragraph after a final table.
  children.push(gap(20));

  return new Document({
    creator: "Mr.🆖 ProReader",
    title: `${L.docTitle.en} – ${worksheet.task.title}`,
    styles: { default: { document: { run: { font: FONT, size: ctx.size, color: C.body } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_WIDTH, height: 16838 },
            margin: { top: 900, bottom: 900, left: MARGIN, right: MARGIN, header: 450, footer: 450 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: WIDTH }],
                children: [
                  run(`${worksheet.task.title.slice(0, 80)}${ctx.teacher ? `  |  ${L.teacherVersion.en}` : ""}`, {
                    color: C.muted,
                    size: 17,
                  }),
                  ...["\t", PageNumber.CURRENT, " / ", PageNumber.TOTAL_PAGES].map(
                    (child) => new TextRun({ color: C.muted, size: 17, children: [child] }),
                  ),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

export async function exportPrewritingDocx(options: PrewritingExportOptions): Promise<void> {
  const blob = await Packer.toBlob(buildPrewritingDocx(options));
  const title = options.worksheet.task.title.replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 60) || "topic";
  saveAs(blob, `${title} - pre-writing worksheet${options.version === "teacher" ? " (teacher)" : ""}.docx`);
}
