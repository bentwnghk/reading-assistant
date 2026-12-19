"use client";
import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useGlobalStore } from "@/store/global";
import { useReadingStore } from "@/store/reading";
import dynamic from "next/dynamic";
import { cn } from "@/utils/style";

const ReadingTutorChat = dynamic(() => import("./ReadingTutorChat"), {
  ssr: false,
});

function TutorChatFab() {
  const { t } = useTranslation();
  const { openTutorChat, setOpenTutorChat, setTutorChatSelectedText } = useGlobalStore();
  const { extractedText } = useReadingStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleToggle = () => {
    setOpenTutorChat(!openTutorChat);
    if (openTutorChat) {
      setTutorChatSelectedText("");
    }
  };

  const handleClose = () => {
    setOpenTutorChat(false);
    setTutorChatSelectedText("");
  };

  if (!mounted || !extractedText) {
    return null;
  }

  return (
    <>
      {/* The floating AI Tutor button is the 3D tutor's face (same still as
          the dialog welcome clip / message avatars) instead of a chat-bubble
          icon + text — a sharp 320px head crop displayed as a 56px circle. */}
      <Button
        onClick={handleToggle}
        onTouchEnd={(e) => { e.preventDefault(); handleToggle(); }}
        className={cn(
          "fixed bottom-6 right-6 z-50 h-14 w-14 p-0 rounded-full overflow-hidden shadow-lg print:hidden",
          "ring-1 ring-border transition-all duration-300 hover:scale-105",
          openTutorChat && "scale-0 opacity-0"
        )}
        size="icon"
        title={t("reading.tutor.title")}
        aria-label={t("reading.tutor.title")}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/tutor/ai-tutor-icon.jpg"
          alt=""
          className="h-full w-full object-cover"
        />
      </Button>

      {openTutorChat && (
        <ReadingTutorChat onClose={handleClose} />
      )}
    </>
  );
}

export default TutorChatFab;
