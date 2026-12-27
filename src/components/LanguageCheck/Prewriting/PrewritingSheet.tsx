"use client";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE } from "@/constants/languageCheck";
import {
  PREWRITING_ANSWER_COLOR,
  PREWRITING_CARD_COLORS,
  PREWRITING_COLORS,
  PREWRITING_HIGHLIGHTS,
  PREWRITING_LABELS as L,
  PREWRITING_PAT_COLORS,
  type PrewritingLabel,
} from "@/constants/prewritingLabels";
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
import { cn } from "@/utils/style";

/**
 * The worksheet as it prints. It is a sheet of paper, so it keeps its light
 * colours in dark mode. `prewritingExport.ts` is the Word twin: keep the two
 * in step.
 */

interface View {
  worksheet: PrewritingWorksheet;
  teacher: boolean;
  chinese: boolean;
}

const hex = (c: string) => `#${c}`;
const ANSWER = hex(PREWRITING_ANSWER_COLOR);
const card = (i: number) => PREWRITING_CARD_COLORS[i % PREWRITING_CARD_COLORS.length];
const highlight = (i: number) => hex(PREWRITING_HIGHLIGHTS[i % PREWRITING_HIGHLIGHTS.length]);

function Zh({ v, children }: { v: View; children?: string }) {
  if (!v.chinese || !children) return null;
  return (
    <span lang="zh-HK" className="ml-[0.5em] text-[0.88em] font-normal text-slate-500">
      {children}
    </span>
  );
}

function Label({ v, l }: { v: View; l: PrewritingLabel }) {
  return (
    <>
      {l.en}
      <Zh v={v}>{l.zh}</Zh>
    </>
  );
}

function Hint({ v, l }: { v: View; l: PrewritingLabel }) {
  return (
    <p className="mb-2 break-after-avoid italic text-slate-600">
      <Label v={v} l={l} />
    </p>
  );
}

function Subheading({ v, l, color }: { v: View; l: PrewritingLabel; color: string }) {
  return (
    <h3 className="mb-1 mt-4 break-after-avoid text-[1.2em] font-bold" style={{ color: hex(color) }}>
      <Label v={v} l={l} />
    </h3>
  );
}

/** Optional lead-in text, then a ruled line to the right edge. */
function Ruled({ v, children, tail }: { v: View; children?: ReactNode; tail?: string }) {
  return (
    <div className={cn("flex items-end", isYoung(v.worksheet.settings) ? "min-h-[10mm]" : "min-h-[8mm]")}>
      {children && <span className="mr-1.5 max-w-[75%]">{children}</span>}
      <span className="mb-[0.2em] flex-1 border-b border-slate-400" />
      {tail}
    </div>
  );
}

function Lines({ v, count }: { v: View; count: number }) {
  return Array.from({ length: Math.max(0, count) }, (_, i) => <Ruled key={i} v={v} />);
}

/** A sentence frame whose gaps share the free space on their line. */
function Frame({ v, children }: { v: View; children: string }) {
  const parts = splitFrame(children);
  const young = isYoung(v.worksheet.settings);
  return (
    <p className={cn("flex flex-wrap items-end gap-x-[0.3em]", young ? "leading-[10mm]" : "leading-[8mm]")}>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {part
            .split(/\s+/)
            .filter(Boolean)
            .map((word, w) => (
              <span key={w}>{word}</span>
            ))}
          {i < parts.length - 1 && (
            // The gap is an empty span: wrapped onto a flex line of its own it
            // would open a line only its 2mm margin box tall, gluing the rule
            // to the text above. Reserve the leading height so every line is a
            // full writing line, and lift the rule 2mm off the line bottom the
            // way the margin used to when the gap shared a line with words.
            <span
              className={cn(
                "relative min-w-[7em] flex-1 border-b border-slate-400",
                young ? "min-h-[10mm]" : "min-h-[8mm]",
              )}
              style={{ top: "-2mm" }}
            />
          )}
        </Fragment>
      ))}
    </p>
  );
}

function SectionShell({
  v,
  section,
  number,
  title,
  newPage = true,
  actions,
  busy,
  children,
}: {
  v: View;
  section: PrewritingSection;
  number: string;
  title: PrewritingLabel;
  newPage?: boolean;
  actions?: ReactNode;
  busy: boolean;
  children: ReactNode;
}) {
  const color = PREWRITING_COLORS[section];
  return (
    <section className={cn("mt-8", newPage && "print:mt-0 print:break-before-page")} aria-busy={busy}>
      <div className="mb-3 flex break-after-avoid items-stretch">
        <span
          className="flex w-[2.4em] shrink-0 items-center justify-center text-[1.6em] font-extrabold text-white"
          style={{ background: hex(color.main) }}
        >
          {number}
        </span>
        <h2
          className="flex-1 px-3 py-1.5 text-[1.5em] font-extrabold leading-snug"
          style={{ background: hex(color.soft), color: hex(color.main) }}
        >
          <Label v={v} l={title} />
        </h2>
        {actions && (
          <div className="flex items-center pr-2 print:hidden" style={{ background: hex(color.soft) }}>
            {actions}
          </div>
        )}
      </div>
      <div className={cn("transition-opacity", busy && "animate-pulse opacity-40")}>{children}</div>
    </section>
  );
}

function Cover({ v, schoolName }: { v: View; schoolName?: string }) {
  const { task, brief } = v.worksheet;
  return (
    <header>
      {schoolName && <p className="font-semibold text-slate-500">{schoolName}</p>}
      <h1 className="text-[2em] font-extrabold leading-tight text-slate-900">
        <Label v={v} l={L.docTitle} />
        {v.teacher && (
          <span className="ml-3 text-[0.55em]" style={{ color: ANSWER }}>
            {L.teacherVersion.en}
          </span>
        )}
      </h1>
      <div className="mb-3 mt-2 flex gap-5 font-semibold text-slate-600">
        {[L.name, L.class, L.date].map((l, i) => (
          <span key={l.en} className={cn("flex items-end", i === 0 ? "flex-[2]" : "flex-1")}>
            {l.en}
            {v.chinese && ` ${l.zh}`}:<span className="mb-1 ml-1.5 flex-1 border-b border-slate-400" />
          </span>
        ))}
      </div>
      <div className="break-inside-avoid border border-sky-300 bg-sky-50 px-4 py-3">
        <p className="font-bold text-sky-700">
          <Label v={v} l={L.task} />
        </p>
        <p className="text-[1.25em] font-bold text-slate-900">{task.title}</p>
        <p className="mt-1 whitespace-pre-line">{task.topic}</p>
        {task.imageSize > 0 && (
          <p className="mt-1 italic text-slate-600">
            <Label v={v} l={L.seeImage} />
          </p>
        )}
        <p className="mt-2 flex flex-wrap gap-x-4 text-[0.9em] text-slate-500">
          <span>{LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE[task.essayType].label}</span>
          <span className="first-letter:uppercase">
            {brief.textType}
            {v.chinese && brief.textTypeZh && ` ${brief.textTypeZh}`}
          </span>
          <span>
            {wordTarget(task)} {L.words.en}
          </span>
        </p>
      </div>
    </header>
  );
}

function Pat({ v, pat }: { v: View; pat: PrewritingPat }) {
  return (
    <>
      <Hint v={v} l={L.patHint} />
      <div className="flex flex-col gap-2.5">
        {(["purpose", "audience", "tone"] as const).map((key) => {
          const q = pat[key];
          const color = PREWRITING_PAT_COLORS[key];
          return (
            <div key={key} className="flex break-inside-avoid" style={{ background: hex(color.soft) }}>
              <div
                className="flex w-[8.5em] shrink-0 flex-col justify-center px-3 font-bold text-white"
                style={{ background: hex(color.main) }}
              >
                <span className="text-[1.1em]">{L[key].en}</span>
                {v.chinese && <span className="text-[0.9em] font-normal">{L[key].zh}</span>}
              </div>
              <div className="flex-1 px-4 py-2.5">
                <p className="font-bold text-slate-900">
                  {q.question}
                  <Zh v={v}>{q.questionZh}</Zh>
                  <span className="ml-2 text-[0.9em] font-normal italic text-slate-500">
                    {(key === "tone" ? L.tickMany : L.tickOne).en}
                  </span>
                </p>
                <ul className={cn("mt-1", key === "tone" ? "flex flex-wrap gap-x-7 gap-y-1" : "flex flex-col gap-0.5")}>
                  {q.options.map((o) => {
                    const chosen = v.teacher && o.correct;
                    return (
                      <li key={o.text} className={cn("flex items-baseline gap-2", chosen && "font-bold")} style={chosen ? { color: ANSWER } : undefined}>
                        <span aria-hidden className="text-[1.15em]">
                          {chosen ? "☑" : "☐"}
                        </span>
                        {o.text}
                      </li>
                    );
                  })}
                </ul>
                {v.teacher && q.explanation && (
                  <p className="mt-1 text-[0.9em] italic" style={{ color: ANSWER }}>
                    {q.explanation}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {pat.reminders.length > 0 && (
        <div className="mt-3 break-inside-avoid border px-4 py-2.5" style={{ borderColor: hex(PREWRITING_COLORS.pat.line) }}>
          <p className="font-bold" style={{ color: hex(PREWRITING_COLORS.pat.main) }}>
            <Label v={v} l={L.reminders} />
          </p>
          <ul className="list-disc pl-5">
            {pat.reminders.map((r) => (
              <li key={r.text}>
                {r.text}
                <Zh v={v}>{r.textZh}</Zh>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Structure({ v, structure: saved }: { v: View; structure: PrewritingStructure }) {
  const structure = unnumberedStructure(saved);
  const color = PREWRITING_COLORS.structure;
  const border: CSSProperties = { borderColor: hex(color.line) };
  const segments = annotateBlocks(structure, (f) => v.teacher || f === 0);
  return (
    <>
      {structure.intro && (
        <p className="mb-2">
          {structure.intro}
          <Zh v={v}>{structure.introZh}</Zh>
        </p>
      )}
      <Hint v={v} l={L.labelHint} />
      <div className="mb-3 flex flex-wrap items-baseline gap-x-6 gap-y-1 border px-4 py-2" style={{ ...border, background: hex(color.soft) }}>
        <span className="font-bold" style={{ color: hex(color.main) }}>
          {L.wordBox.en}
        </span>
        {wordBox(structure).map(({ label, count }) => (
          <span key={label} className="font-semibold">
            {label}
            {count > 1 && ` (×${count})`}
            <Zh v={v}>{structure.blocks.find((b) => b.label === label)?.labelZh}</Zh>
          </span>
        ))}
      </div>
      <div className="border-b" style={border}>
        {structure.blocks.map((block, i) => (
          <div key={i} className="flex break-inside-avoid border border-b-0" style={border}>
            <div className="w-[30%] shrink-0 border-r px-3 py-2" style={{ ...border, background: hex(color.soft) }}>
              {v.teacher ? (
                <p className="font-bold" style={{ color: ANSWER }}>
                  <span className="mr-2" style={{ color: hex(color.main) }}>
                    {i + 1}
                  </span>
                  {block.label}
                  <Zh v={v}>{block.labelZh}</Zh>
                </p>
              ) : (
                <Ruled v={v}>
                  <b style={{ color: hex(color.main) }}>{i + 1}</b>
                </Ruled>
              )}
              {block.note && <p className="mt-1 text-[0.86em] leading-snug text-slate-600">{block.note}</p>}
            </div>
            <p className="flex-1 whitespace-pre-line px-4 py-2 leading-relaxed">
              {segments[i].map((s, j) =>
                s.feature === undefined ? (
                  <span key={j}>{s.text}</span>
                ) : (
                  <mark key={j} className="rounded-sm text-inherit" style={{ background: highlight(s.feature) }}>
                    {s.text}
                  </mark>
                ),
              )}
            </p>
          </div>
        ))}
      </div>

      <div className="break-inside-avoid">
      <Subheading v={v} l={L.features} color={color.main} />
      <Hint v={v} l={L.featuresHint} />
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="text-white" style={{ background: hex(color.main) }}>
            {[L.featureItem, L.featureUse, L.featureExamples].map((l, i) => (
              <th key={l.en} className={cn("px-3 py-1.5 font-bold", i === 0 ? "w-[28%]" : i === 1 ? "w-[33%]" : "")}>
                {l.en}
                {v.chinese && ` ${l.zh}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {structure.features.map((f, i) => (
            <tr key={f.name} className="break-inside-avoid align-top">
              <td className="border px-3 py-2 font-bold" style={border}>
                <span className="mr-2 inline-block h-[0.85em] w-[0.85em] rounded-sm align-[-0.05em]" style={{ background: highlight(i) }} />
                {f.name}
                <Zh v={v}>{f.nameZh}</Zh>
              </td>
              <td className="border px-3 py-2" style={border}>
                {f.use}
              </td>
              <td className="border px-3 py-2" style={border}>
                {v.teacher || i === 0 ? (
                  <i style={v.teacher ? { color: ANSWER } : undefined}>{f.examples.join("; ")}</i>
                ) : (
                  <Lines v={v} count={2} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

function Language({ v, language }: { v: View; language: PrewritingLanguage }) {
  const color = PREWRITING_COLORS.language;
  const border: CSSProperties = { borderColor: hex(color.line) };
  return (
    <>
      <Subheading v={v} l={L.vocabulary} color={color.main} />
      <Hint v={v} l={L.vocabularyHint} />
      <div className="grid grid-cols-2 gap-3">
        {language.groups.map((g, i) => (
          <div
            key={g.heading}
            className={cn(
              "break-inside-avoid border-l-[5px] px-3.5 py-2",
              i === language.groups.length - 1 && i % 2 === 0 && "col-span-2",
            )}
            style={{ background: hex(card(i).soft), borderColor: hex(card(i).main) }}
          >
            <p className="mb-1 text-[1.06em] font-bold" style={{ color: hex(card(i).main) }}>
              {g.heading}
              <Zh v={v}>{g.headingZh}</Zh>
            </p>
            {g.sets.map((set, j) => {
              const glossed = set.items.some((item) => item.meaning || (v.chinese && item.zh));
              return (
                <div key={j} className="mb-1">
                  {set.label && <b className="mr-3">{set.label}:</b>}
                  {glossed ? (
                    <ul>
                      {set.items.map((item) => (
                        <li key={item.term} className="leading-snug">
                          <b>{item.term}</b>
                          {item.meaning && <span className="ml-2 text-[0.92em] text-slate-600">{item.meaning}</span>}
                          <Zh v={v}>{item.zh}</Zh>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="inline-flex flex-wrap gap-x-5">
                      {set.items.map((item) => (
                        <span key={item.term}>{item.term}</span>
                      ))}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 break-inside-avoid border px-4 pb-2" style={border}>
        <Ruled v={v}>
          <b style={{ color: hex(color.main) }}>
            <Label v={v} l={L.myWords} />
          </b>
        </Ruled>
        <Ruled v={v} />
      </div>

      {language.practice.length > 0 && (
        <>
          <Subheading v={v} l={L.practice} color={color.main} />
          <Hint v={v} l={L.practiceHint} />
          <ol className="list-decimal pl-6">
            {language.practice.map((item) => {
              const [before, after] = splitFrame(item.sentence);
              return (
                <li key={item.sentence} className="break-inside-avoid leading-[2]">
                  {before}
                  {v.teacher ? (
                    <b className="px-1 underline" style={{ color: ANSWER }}>
                      {item.answer}
                    </b>
                  ) : (
                    <span className="inline-block w-[10em] border-b border-slate-400" />
                  )}
                  {after}
                </li>
              );
            })}
          </ol>
        </>
      )}

      <Subheading v={v} l={L.patterns} color={color.main} />
      <div className="border-b" style={border}>
        {language.patterns.map((p) => (
          <div key={p.pattern} className="break-inside-avoid border border-b-0 px-4 py-2" style={border}>
            <p>
              {p.use}: <b style={{ color: hex(color.main) }}>{p.pattern}</b>
              <Zh v={v}>{p.useZh}</Zh>
            </p>
            <p className="italic text-sky-700">
              {p.example}
              <Zh v={v}>{p.exampleZh}</Zh>
            </p>
            {p.frame &&
              (v.teacher && p.frameAnswer ? (
                <div className="mt-1">
                  <p className="text-[0.95em] italic text-slate-500">
                    {L.yourTurn.en}: {p.frame}
                  </p>
                  <p className="text-[0.95em] italic" style={{ color: ANSWER }}>
                    <b>
                      <Label v={v} l={L.frameAnswer} />:
                    </b>{" "}
                    {p.frameAnswer}
                  </p>
                </div>
              ) : (
                <Frame v={v}>{`${L.yourTurn.en}: ${p.frame}`}</Frame>
              ))}
          </div>
        ))}
      </div>

      {language.phrases.length > 0 && (
        <>
          <Subheading v={v} l={L.phrases} color={color.main} />
          {language.phrases.map((group) => (
            <div key={group.heading} className="break-inside-avoid" style={{ background: hex(color.soft) }}>
              <p className="px-4 py-1 font-bold text-white" style={{ background: hex(color.main) }}>
                {group.heading}
                {v.chinese && group.headingZh && ` ${group.headingZh}`}
              </p>
              <ul className="grid grid-cols-2 gap-x-6 gap-y-1 px-4 py-2 italic">
                {group.items.map((item, i) => (
                  <li key={item}>
                    {item}
                    <Zh v={v}>{group.itemsZh?.[i]}</Zh>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}
    </>
  );
}

function IdeaNode({
  v,
  node,
  index,
  filled,
  style,
}: {
  v: View;
  node: PrewritingIdeas["nodes"][number];
  index: number;
  filled?: boolean;
  style: CSSProperties;
}) {
  const color = card(index);
  // Worksheet rows saved before sample answers existed have no sampleNotes.
  const notes = node.sampleNotes ?? [];
  return (
    <div
      className="break-inside-avoid rounded-md border-2 px-3 py-2"
      style={{ borderColor: hex(color.main), background: filled ? hex(color.soft) : undefined, ...style }}
    >
      <p className="text-[1.06em] font-bold" style={{ color: hex(color.main) }}>
        {node.title}
        <Zh v={v}>{node.titleZh}</Zh>
      </p>
      {node.questions.map((q) => (
        <p key={q} className="leading-snug">
          {q}
        </p>
      ))}
      {node.examples.length > 0 && (
        <p className="text-[0.92em] italic leading-snug text-slate-500">
          {L.eg.en} {node.examples.join(" / ")}
        </p>
      )}
      {node.starter && <Frame v={v}>{node.starter}</Frame>}
      {v.teacher && notes.length > 0 && (
        <div className="mt-1.5 border-t border-dashed border-slate-300 pt-1">
          <p className="text-[0.8em] font-bold uppercase tracking-wide" style={{ color: ANSWER }}>
            <Label v={v} l={L.sampleNotes} />
          </p>
          <ul className="text-[0.92em]" style={{ color: ANSWER }}>
            {notes.map((note) => (
              <li key={note}>• {note}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Ideas({ v, ideas }: { v: View; ideas: PrewritingIdeas }) {
  const main = hex(PREWRITING_COLORS.ideas.main);
  const centre = (
    <div className="mx-auto w-[76%] rounded-md px-4 py-3 text-center text-[1.2em] font-bold text-white" style={{ background: main }}>
      {ideas.centre}
    </div>
  );
  if (ideas.organizer === "flowchart") {
    const pages = flowchartPages(ideas, v.worksheet.settings);
    return (
      <>
        <Hint v={v} l={L.ideasHint} />
        {centre}
        {pages.map((nodes, page) => (
          <div key={page} className={cn(page > 0 && "print:break-before-page")}>
            {nodes.map((node, n) => {
              const i = page * pages[0].length + n;
              return (
                <div key={i} className="break-inside-avoid">
                  <div aria-hidden className="text-center leading-[6mm]" style={{ color: main }}>
                    ▼
                  </div>
                  <IdeaNode
                    v={v}
                    node={node}
                    index={i}
                    style={{
                      minHeight: `${Math.min(74, Math.floor(210 / nodes.length) - 7)}mm`,
                      width: "80%",
                      marginLeft: i % 2 ? "20%" : 0,
                    }}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </>
    );
  }
  const { above, below } = mindMapRows(ideas.nodes);
  const row = (nodes: typeof above, offset: number) => (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${nodes.length}, minmax(0, 1fr))` }}>
      {nodes.map((node, i) => (
        <IdeaNode key={i} v={v} node={node} index={offset + i} filled style={{ minHeight: "92mm" }} />
      ))}
    </div>
  );
  const stubs = (nodes: typeof above) => (
    <div aria-hidden className="grid h-[7mm] gap-3" style={{ gridTemplateColumns: `repeat(${nodes.length}, minmax(0, 1fr))` }}>
      {nodes.map((_, i) => (
        <span key={i} className="mx-auto w-[2px]" style={{ background: main }} />
      ))}
    </div>
  );
  return (
    <>
      <Hint v={v} l={L.ideasHint} />
      {row(above, 0)}
      {stubs(above)}
      {centre}
      {stubs(below)}
      {row(below, above.length)}
    </>
  );
}

function Plan({ v, plan }: { v: View; plan: PrewritingPlan }) {
  const color = PREWRITING_COLORS.plan;
  const lines = draftLines(v.worksheet, plan);
  const bullets = (l: PrewritingLabel, items: { text: string; textZh: string }[], mark: string) =>
    items.length > 0 && (
      <div className="mt-4 break-inside-avoid border px-4 py-2.5" style={{ borderColor: hex(color.line), background: hex(color.soft) }}>
        <p className="mb-1 text-[1.06em] font-bold" style={{ color: hex(color.main) }}>
          <Label v={v} l={l} />
        </p>
        <ul>
          {items.map((item) => (
            <li key={item.text} className="flex gap-2">
              <span aria-hidden style={{ color: hex(color.main) }}>
                {mark}
              </span>
              <span>
                {item.text}
                <Zh v={v}>{item.textZh}</Zh>
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <>
      <Hint v={v} l={L.planHint} />
      <div className="flex flex-col gap-3">
        {plan.stages.map((stage, i) => (
          <div key={i} className="flex break-inside-avoid gap-3">
            <div className="w-[57%] shrink-0 border px-3.5 pb-2.5 pt-2" style={{ borderColor: hex(color.main) }}>
              <p className="font-bold" style={{ color: hex(color.main) }}>
                {i + 1} {stage.heading}
                <Zh v={v}>{stage.headingZh}</Zh>
              </p>
              {v.teacher && (stage.sampleNotes ?? []).length > 0 ? (
                <>
                  {stage.prompts.map((p) => (
                    <p key={p} className="text-[0.9em] italic text-slate-500">
                      {p} …
                    </p>
                  ))}
                  <div className="mt-1.5" style={{ color: ANSWER }}>
                    <p className="text-[0.82em] font-bold uppercase tracking-wide">
                      <Label v={v} l={L.samplePlan} />
                    </p>
                    <ul className="list-disc pl-4">
                      {(stage.sampleNotes ?? []).map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : (
                <>
                  {stage.prompts.map((p) => (
                    <div key={p}>
                      <Ruled v={v}>{p}</Ruled>
                      <Ruled v={v} />
                    </div>
                  ))}
                  <Lines v={v} count={planLines(stage)} />
                </>
              )}
            </div>
            <ul className="flex-1 px-3.5 py-2" style={{ background: hex(color.soft) }}>
              {stage.questions.map((q) => (
                <li key={q.question} className="mb-1.5 leading-snug">
                  <b>{q.question}</b>
                  {q.hint && <span className="block text-[0.92em] italic text-slate-500">{q.hint}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-8 print:mt-0 print:break-before-page">
        <h3 className="mb-1 break-after-avoid text-[1.4em] font-extrabold" style={{ color: hex(color.main) }}>
          <Label v={v} l={L.draft} />
          <span className="ml-3 text-[0.72em] font-normal text-slate-500">
            ({wordTarget(v.worksheet.task)} {L.words.en})
          </span>
        </h3>
        <Hint v={v} l={L.draftHint} />
        {plan.stages.map((stage, i) => (
          <div key={i} className={cn("flex gap-2", lines[i] <= 12 && "break-inside-avoid")}>
            <div className="w-[24%] shrink-0 py-2 text-[0.84em] leading-snug text-slate-600">
              <p className="font-bold" style={{ color: hex(color.main) }}>
                {stage.heading}
              </p>
              {stage.questions.map((q) => (
                <p key={q.question}>{q.question}</p>
              ))}
            </div>
            <div className="-mb-px flex-1 border px-4 pb-3" style={{ borderColor: hex(color.line) }}>
              {v.teacher && stage.sampleDraft ? (
                <div className="pt-2" style={{ color: ANSWER }}>
                  <p className="mb-1 text-[0.82em] font-bold uppercase tracking-wide">
                    <Label v={v} l={L.sampleDraft} />
                  </p>
                  {stage.sampleDraft
                    .split(/\n+/)
                    .filter((x) => x.trim())
                    .map((x, k) => (
                      <p key={k} className="italic leading-relaxed">
                        {x}
                      </p>
                    ))}
                </div>
              ) : (
                <>
                  {stage.frames.map((f) => (
                    <Frame key={f} v={v}>
                      {f}
                    </Frame>
                  ))}
                  <Lines v={v} count={Math.max(1, lines[i] - stage.frames.length * 2)} />
                </>
              )}
            </div>
          </div>
        ))}
        {bullets(L.tips, plan.tips, "•")}
        {bullets(L.checklist, plan.checklist, "☐")}
      </div>
    </>
  );
}

export default function PrewritingSheet({
  worksheet,
  teacher,
  chinese,
  schoolName,
  busySection,
  renderActions,
  renderMissing,
}: View & {
  schoolName?: string;
  busySection?: PrewritingSection;
  /** Screen-only controls in a section's heading. */
  renderActions?: (section: PrewritingSection) => ReactNode;
  /** Screen-only stand-in for a section that could not be generated. */
  renderMissing?: (section: PrewritingSection) => ReactNode;
}) {
  const v: View = { worksheet, teacher, chinese };
  const { pat, structure, language, ideas, plan } = worksheet.sections;
  const shell = (section: PrewritingSection, number: string, body: ReactNode | null, newPage = true) => {
    const missing = body === null;
    return (
      <div className={cn(missing && "print:hidden")}>
        <SectionShell
          v={v}
          section={section}
          number={number}
          title={L[section]}
          newPage={newPage}
          busy={busySection === section}
          actions={missing ? undefined : renderActions?.(section)}
        >
          {missing ? renderMissing?.(section) : body}
        </SectionShell>
      </div>
    );
  };
  return (
    <article
      lang="en"
      className="print-exact-colors mx-auto w-[210mm] bg-white px-[14mm] py-[12mm] font-sans leading-normal text-slate-800 shadow-lg print:w-full print:p-0 print:shadow-none"
      style={{ fontSize: isYoung(worksheet.settings) ? "12pt" : "11pt", colorScheme: "light" }}
    >
      <style>{"@media print { @page { size: A4; margin: 12mm; } }"}</style>
      <Cover v={v} schoolName={schoolName} />
      {shell("pat", "1", pat && <Pat v={v} pat={pat} />, false)}
      {shell("structure", "2", structure && <Structure v={v} structure={structure} />)}
      {shell("language", "3", language && <Language v={v} language={language} />)}
      {shell("ideas", "4", ideas && <Ideas v={v} ideas={ideas} />)}
      {shell("plan", "5", plan && <Plan v={v} plan={plan} />)}
    </article>
  );
}
