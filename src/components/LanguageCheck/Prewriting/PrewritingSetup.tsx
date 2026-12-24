"use client";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { SegmentedTabs } from "@/components/LanguageCheck/shared";
import {
  LANGUAGE_CHECK_LEARN_MAX_AGE,
  LANGUAGE_CHECK_LEARN_MIN_AGE,
} from "@/constants/languageCheck";
import { levelKeyForAge } from "@/utils/languageCheckLearn";
import {
  PREWRITING_MODEL_TOPICS,
  PREWRITING_ORGANIZERS,
  PREWRITING_SUPPORT_LEVELS,
  PREWRITING_SUPPORT_SECTIONS,
  type PrewritingSettings,
} from "@/utils/prewriting";

/** Student level, help per section and layout choices for a new worksheet. */
export default function PrewritingSetup({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: PrewritingSettings;
  submitLabel: string;
  onSubmit: (settings: PrewritingSettings) => void;
}) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState(initial);
  const chineseId = useId();
  const patch = (p: Partial<PrewritingSettings>) => setSettings((s) => ({ ...s, ...p }));
  const key = (k: string) => t(`languageCheck.prewriting.${k}`);

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(settings);
      }}
    >
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">{key("level")}</h3>
          <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
            {t(`reading.levels.${levelKeyForAge(settings.age)}`)}
          </span>
        </div>
        <Slider
          min={LANGUAGE_CHECK_LEARN_MIN_AGE}
          max={LANGUAGE_CHECK_LEARN_MAX_AGE}
          step={1}
          value={[settings.age]}
          onValueChange={([age]) => patch({ age })}
          aria-label={key("level")}
        />
        <p className="text-xs text-muted-foreground">
          {t("languageCheck.prewriting.levelHint", { age: settings.age })}
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h3 className="text-sm font-semibold">{key("support")}</h3>
          <p className="text-xs text-muted-foreground">{key("supportHint")}</p>
        </div>
        {PREWRITING_SUPPORT_SECTIONS.map((section) => (
          <div key={section} className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">{key(`sections.${section}`)}</span>
              <SegmentedTabs
                value={settings.support[section]}
                onChange={(level) => patch({ support: { ...settings.support, [section]: level } })}
                options={PREWRITING_SUPPORT_LEVELS.map((value) => ({ value, label: key(`levels.${value}`) }))}
                ariaLabel={key(`sections.${section}`)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {key(`supportDesc.${section}.${settings.support[section]}`)}
            </p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium">{key("modelTopic")}</span>
            <SegmentedTabs
              value={settings.modelTopic}
              onChange={(modelTopic) => patch({ modelTopic })}
              options={PREWRITING_MODEL_TOPICS.map((value) => ({ value, label: key(`modelTopics.${value}`) }))}
              ariaLabel={key("modelTopic")}
            />
          </div>
          <p className="text-xs text-muted-foreground">{key(`modelTopicDesc.${settings.modelTopic}`)}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium">{key("organizer")}</span>
          <SegmentedTabs
            value={settings.organizer}
            onChange={(organizer) => patch({ organizer })}
            options={PREWRITING_ORGANIZERS.map((value) => ({ value, label: key(`organizers.${value}`) }))}
            ariaLabel={key("organizer")}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={chineseId} className="text-sm font-medium">
            {key("chinese")}
            <span className="block text-xs font-normal text-muted-foreground">{key("chineseHint")}</span>
          </label>
          <Switch id={chineseId} checked={settings.chinese} onCheckedChange={(chinese) => patch({ chinese })} />
        </div>
      </section>

      <Button type="submit" className="self-end">
        <Sparkles className="mr-1.5 h-4 w-4" />
        {submitLabel}
      </Button>
    </form>
  );
}
