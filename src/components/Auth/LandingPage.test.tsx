import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LandingPage } from "./LandingPage";
import { ABOUT_FEATURES } from "@/constants/aboutFeatures";
import en from "@/locales/en-US.json";

const { signInMock, changeLanguageMock } = vi.hoisted(() => ({
  signInMock: vi.fn().mockResolvedValue(undefined),
  changeLanguageMock: vi.fn(),
}));

vi.mock("next/font/google", () => ({
  Kalam: () => ({ variable: "font-handwriting", className: "font-handwriting" }),
}));

vi.mock("next-auth/react", () => ({
  signIn: signInMock,
}));

vi.mock("@/utils/i18n", () => ({
  resolveLanguagePreference: (locale: string) => (locale === "system" ? "en-US" : locale),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en-US", changeLanguage: changeLanguageMock },
    t: (key: string, options?: Record<string, unknown>) => {
      const value = key.split(".").reduce<unknown>((node, part) => {
        if (node && typeof node === "object") return (node as Record<string, unknown>)[part];
        return undefined;
      }, en);
      if (options?.returnObjects) return value;
      return typeof value === "string" ? value : key;
    },
  }),
}));

function activateTab(element: HTMLElement) {
  fireEvent.mouseDown(element, { button: 0, ctrlKey: false });
  fireEvent.click(element);
}

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("LandingPage — Tactile Ink & Play", () => {
  it("renders the streamlined story and every canonical ABOUT_FEATURES card", () => {
    render(<LandingPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Any page. Any essay.");
    expect(screen.getByText("Reading studio")).toBeTruthy();
    expect(screen.getByText("Serious skills. Zero boredom tax.")).toBeTruthy();
    for (const feature of ABOUT_FEATURES) {
      const title = en.header.about.features[feature.key].title;
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    }
  });

  it("shows the genre-matched AI visualization alongside the recycling mind map", () => {
    render(<LandingPage />);
    expect(screen.getByRole("img", { name: /Mind map: The Myth of Recycling/i })).toBeTruthy();
    expect(
      screen.getByRole("img", { name: /AI-generated infographic poster for The Myth of Recycling/i }).getAttribute("alt"),
    ).toContain("critics' concerns");
    expect(screen.getByText("Genre-matched · Infographic poster")).toBeTruthy();
  });

  it("lets visitors drive the hero reading/writing workbench instead of autoplay", async () => {
    render(<LandingPage />);
    expect(screen.getAllByText("luminous").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Show photo" }));
    expect(await screen.findByText("Scanner")).toBeTruthy();

    activateTab(screen.getByRole("tab", { name: "Writing" }));
    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Writing" }).getAttribute("aria-selected")).toBe("true");
    });
  });

  it("switches studio and tool previews with accessible pressed/selected state", () => {
    render(<LandingPage />);
    const examButton = screen.getByRole("button", { name: "DSE exam practice" });
    fireEvent.click(examButton);
    expect(examButton.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Practice that thinks like the exam.")).toBeTruthy();

    activateTab(screen.getByRole("tab", { name: /Writing studio/i }));
    const enhancedButton = screen.getByRole("button", { name: "Enhanced essays" });
    fireEvent.click(enhancedButton);
    expect(enhancedButton.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Polish your voice or aim for 5**.")).toBeTruthy();
  });

  it("stacks the Sentence Analysis pane under the words & sentences tab", () => {
    render(<LandingPage />);
    const tabButton = screen.getByRole("button", { name: "Words & sentences in context" });
    fireEvent.click(tabButton);
    expect(tabButton.getAttribute("aria-pressed")).toBe("true");
    // Two right panes: the original word pane + the new Sentence Analysis pane.
    expect(screen.getByText("Tap a tricky word. Keep it for good.")).toBeTruthy();
    expect(screen.getByText("Select a sentence. Get the whole picture.")).toBeTruthy();
  });

  it("keeps six focused FAQs initially and expands to all fourteen", () => {
    render(<LandingPage />);
    expect(screen.queryByText(en.header.about.faqs.q14.q)).toBeNull();
    const toggle = screen.getByRole("button", { name: /See more questions/i });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(en.header.about.faqs.q14.q)).toBeTruthy();
  });

  it("shows the Word-export hero in the teacher section and switches its Word previews", async () => {
    render(<LandingPage />);
    expect(screen.getByText("From lesson to printable in one tap.")).toBeTruthy();

    const reportButton = screen.getByRole("button", { name: "Class report" });
    expect(reportButton.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Follow-up worksheet" }));
    await waitFor(() => {
      expect(screen.getByText("FOLLOW-UP EXERCISE · WORD")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Student handout" }));
    await waitFor(() => {
      expect(screen.getByText("STUDENT HANDOUT · WORD")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Student handout" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("triggers Google sign-in from the hero CTA", () => {
    render(<LandingPage />);
    const buttons = screen.getAllByRole("button", { name: /Sign in with Google/i });
    fireEvent.click(buttons[0]);
    expect(signInMock).toHaveBeenCalledWith("google");
  });
});
