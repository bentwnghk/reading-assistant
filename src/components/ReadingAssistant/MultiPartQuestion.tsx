"use client";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDown, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/utils/style";
import {
  PROOFREADING_TICK,
  decodeMark,
  encodeMark,
  isQuestionPartCorrect,
  markKey,
  parseAnswerMap,
  setPartAnswer,
  toRoman,
  tokenizeLine,
} from "@/utils/readingTestGrading";

const NO_ASSIST = {
  autoComplete: "off",
  autoCorrect: "off",
  autoCapitalize: "off",
  spellCheck: false,
  writingsuggestions: "false",
} as Record<string, unknown>;

const MARKER = /\{\{\s*([^}\s]+)\s*\}\}/g;

interface MultiPartQuestionProps {
  question: ReadingTestQuestion;
  showResult: boolean;
  onChange: (answer: string) => void;
}

function MultiPartQuestion({ question, showResult, onChange }: MultiPartQuestionProps) {
  const { t } = useTranslation();
  const structure = question.structure;
  if (!structure) return null;

  const answers = parseAnswerMap(question.userAnswer);
  const label = (id: string) => `(${toRoman(structure.parts.findIndex((p) => p.id === id) + 1)})`;
  const setValue = (id: string, value: string) => onChange(setPartAnswer(question.userAnswer, id, value));

  const status = (id: string) => {
    const part = structure.parts.find((p) => p.id === id);
    if (!showResult || !part) return null;
    return isQuestionPartCorrect(question, part, answers);
  };

  const correction = (id: string) => {
    const part = structure.parts.find((p) => p.id === id);
    if (!showResult || !part || status(id)) return null;
    return (
      <span className="text-xs font-medium text-green-600 dark:text-green-400 whitespace-nowrap">
        {part.answers[0]}
      </span>
    );
  };

  const blankInput = (id: string) => {
    const ok = status(id);
    return (
      <span className="inline-flex items-center gap-1 align-middle mx-1">
        <span className="text-xs text-muted-foreground">{label(id)}</span>
        <Input
          {...NO_ASSIST}
          value={answers[id] ?? ""}
          onChange={(e) => setValue(id, e.target.value)}
          disabled={showResult}
          aria-label={`${t("reading.readingTest.blank")} ${label(id)}`}
          className={cn(
            "h-8 w-32 px-2 py-1 text-sm",
            ok === true && "border-green-500",
            ok === false && "border-red-500",
          )}
        />
        {ok === true && <Check className="h-4 w-4 text-green-600" />}
        {ok === false && <X className="h-4 w-4 text-red-600" />}
        {correction(id)}
      </span>
    );
  };

  const renderWithBlanks = (text: string) => {
    const nodes: React.ReactNode[] = [];
    let last = 0;
    for (const m of text.matchAll(MARKER)) {
      const idx = m.index ?? 0;
      if (idx > last) nodes.push(<Fragment key={`t${idx}`}>{text.slice(last, idx)}</Fragment>);
      nodes.push(<Fragment key={`b${m[1]}`}>{blankInput(m[1])}</Fragment>);
      last = idx + m[0].length;
    }
    if (last < text.length) nodes.push(<Fragment key="tail">{text.slice(last)}</Fragment>);
    return nodes;
  };

  if (question.type === "sentence-completion") {
    const part = structure.parts[0];
    const ok = part ? status(part.id) : null;
    const sentence = (structure.passage ?? "").split(MARKER);
    return (
      <div className="ml-6 mt-2 text-sm leading-10">
        {sentence[0]}
        {part && (
          <span className="inline-flex items-center gap-1 align-middle mx-1">
            <Input
              {...NO_ASSIST}
              value={answers[part.id] ?? ""}
              onChange={(e) => setValue(part.id, e.target.value)}
              disabled={showResult}
              aria-label={t("reading.readingTest.blank")}
              className={cn(
                "h-8 w-64 max-w-full px-2 py-1 text-sm",
                ok === true && "border-green-500",
                ok === false && "border-red-500",
              )}
            />
            {ok === true && <Check className="h-4 w-4 text-green-600" />}
            {ok === false && <X className="h-4 w-4 text-red-600" />}
            {correction(part.id)}
          </span>
        )}
        {sentence.slice(2).join("")}
      </div>
    );
  }

  if (question.type === "cloze-summary" || question.type === "cloze-summary-open") {
    return (
      <p className="ml-6 mt-2 rounded-md border bg-muted/30 p-3 leading-10 text-sm">
        {renderWithBlanks(structure.passage ?? "")}
      </p>
    );
  }

  if (question.type === "table-completion") {
    const rows = structure.rows ?? [];
    if (structure.layout === "flow") {
      return (
        <div className="ml-6 mt-2 flex flex-col items-center gap-1">
          {rows.map((row, i) => (
            <Fragment key={i}>
              <div className="w-full rounded-md border bg-muted/30 p-3 text-sm leading-10">
                {row.cells.map((cell, c) => (
                  <Fragment key={c}>{renderWithBlanks(cell)} </Fragment>
                ))}
              </div>
              {i < rows.length - 1 && <ArrowDown className="h-5 w-5 text-muted-foreground" />}
            </Fragment>
          ))}
        </div>
      );
    }
    const rawColumns = structure.columns ?? [];
    const hasLabels = rows.some((row) => row.label !== undefined);
    const cellCount = Math.max(0, ...rows.map((row) => row.cells.length));
    // Headers describing only the data columns need a blank corner cell above the label column.
    const columns = hasLabels && rawColumns.length === cellCount ? ["", ...rawColumns] : rawColumns;
    return (
      <div className="ml-6 mt-2 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          {columns.length > 0 && (
            <thead>
              <tr>
                {columns.map((col, i) => (
                  <th key={i} className="border bg-muted px-3 py-2 text-left font-semibold">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.label !== undefined && (
                  <th className="border bg-muted/50 px-3 py-2 text-left font-semibold align-top">{row.label}</th>
                )}
                {row.cells.map((cell, c) => (
                  <td key={c} className="border px-3 py-2 align-top leading-10">
                    {renderWithBlanks(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (question.type === "matching") {
    const choices = structure.choices ?? [];
    return (
      <div className="ml-6 mt-2 space-y-3">
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {choices.map((c) => (
            <li key={c.id} className="rounded-lg border bg-muted/30 px-3 py-2 text-sm">
              <span className="font-bold mr-1">{c.id}.</span>
              {c.text}
            </li>
          ))}
        </ul>
        <div className="space-y-2">
          {(structure.prompts ?? []).map((p) => {
            const ok = status(p.id);
            const promptText = p.text
              .replace(/\s*[(（]\s*paragraphs?\s*\[?\d+\]?[^)）]*[)）]\s*$/i, "")
              .trim();
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs text-muted-foreground">{label(p.id)}</span>
                <span className="flex-1 min-w-40">{promptText}</span>
                <Select
                  value={answers[p.id] ?? ""}
                  onValueChange={(v) => setValue(p.id, v)}
                  disabled={showResult}
                >
                  <SelectTrigger
                    className={cn(
                      "w-24",
                      ok === true && "border-green-500",
                      ok === false && "border-red-500",
                    )}
                    aria-label={promptText}
                  >
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {choices.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {ok === true && <Check className="h-4 w-4 text-green-600" />}
                {ok === false && <X className="h-4 w-4 text-red-600" />}
                {correction(p.id)}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="ml-6 mt-2 space-y-2">
      {(structure.lines ?? []).map((line) => {
        const ok = status(line.id);
        const ticked = answers[line.id] === PROOFREADING_TICK;
        const mark = decodeMark(answers[markKey(line.id)]);
        const tokens = tokenizeLine(line.text);
        const update = (changes: Record<string, string>) => {
          const next = { ...answers };
          for (const [k, v] of Object.entries(changes)) {
            if (v === "") delete next[k];
            else next[k] = v;
          }
          onChange(Object.keys(next).length > 0 ? JSON.stringify(next) : "");
        };
        return (
          <div
            key={line.id}
            className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm"
          >
            <span className="text-xs text-muted-foreground">{label(line.id)}</span>
            <span className="flex-1 min-w-48 leading-8">
              {tokens.map((token, i) => {
                const selected = mark?.index === i && !ticked;
                return (
                  <Fragment key={i}>
                    <button
                      type="button"
                      disabled={showResult || ticked}
                      aria-pressed={selected}
                      title={t("reading.readingTest.clickToUnderline")}
                      onClick={() =>
                        update(
                          selected
                            ? { [markKey(line.id)]: "", [line.id]: "" }
                            : { [markKey(line.id)]: encodeMark(i, token) },
                        )
                      }
                      className={cn(
                        "rounded px-0.5 transition-colors",
                        !showResult && !ticked && "hover:bg-muted cursor-pointer",
                        selected && "underline decoration-2 underline-offset-4 decoration-red-500 bg-red-50 dark:bg-red-950/40",
                      )}
                    >
                      {token}
                    </button>{" "}
                  </Fragment>
                );
              })}
            </span>
            <Input
              {...NO_ASSIST}
              value={ticked ? "" : (answers[line.id] ?? "")}
              onChange={(e) => update({ [line.id]: e.target.value })}
              disabled={showResult || ticked || !mark}
              placeholder={t("reading.readingTest.correctionPlaceholder")}
              aria-label={`${t("reading.readingTest.correction")} ${label(line.id)}`}
              className={cn(
                "h-8 w-36 px-2 py-1 text-sm",
                ok === true && "border-green-500",
                ok === false && "border-red-500",
              )}
            />
            <Button
              type="button"
              size="sm"
              variant={ticked ? "default" : "outline"}
              className="h-8 px-2"
              disabled={showResult}
              aria-pressed={ticked}
              title={t("reading.readingTest.noMistake")}
              onClick={() =>
                update(
                  ticked
                    ? { [line.id]: "" }
                    : { [line.id]: PROOFREADING_TICK, [markKey(line.id)]: "" },
                )
              }
            >
              <Check className="h-4 w-4" />
            </Button>
            {ok === true && <Check className="h-4 w-4 text-green-600" />}
            {ok === false && <X className="h-4 w-4 text-red-600" />}
            {correction(line.id)}
          </div>
        );
      })}
    </div>
  );
}

export default MultiPartQuestion;
