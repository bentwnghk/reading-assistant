"use client";
import { Maximize2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { useTranslation } from "react-i18next";
import { cn } from "@/utils/style";
import { openImageInNewTab } from "@/utils/file";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import View from "@/components/MagicDown/View";

interface ChatMessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
}

function ChatMessageBubble({ message, isStreaming }: ChatMessageBubbleProps) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const isUser = message.role === "user";

  return (
    <div
      className={cn(
        "flex gap-3 p-4",
        isUser ? "flex-row-reverse" : "flex-row"
      )}
    >
      {isUser ? (
        /* Same avatar as the account dropdown in the top-right of the page:
           the signed-in user's profile picture, with their initial as fallback. */
        <Avatar className="h-8 w-8">
          <AvatarImage src={session?.user?.image ?? undefined} alt={session?.user?.name ?? ""} />
          <AvatarFallback className="text-xs">
            {session?.user?.name?.charAt(0)?.toUpperCase() ?? "U"}
          </AvatarFallback>
        </Avatar>
      ) : (
        /* The tutor avatar is the 3D tutor icon (public/tutor/ai-tutor-icon.jpg)
            — the same sharp 320px head crop the floating AI Tutor button uses. */
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src="/tutor/ai-tutor-icon.jpg"
          alt=""
          className="flex-shrink-0 w-8 h-8 rounded-full object-cover border border-border bg-muted"
        />
      )}

      <div
        className={cn(
          "flex-1 max-w-[85%] rounded-2xl px-4 py-3",
          isUser
            ? "bg-blue-500 text-white rounded-tr-sm dark:bg-blue-600"
            : "bg-muted border border-border rounded-tl-sm"
        )}
      >
        {message.images && message.images.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {message.images.map((img, index) => (
              <div key={index} className="relative group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img}
                  alt={`Uploaded ${index + 1}`}
                  className="max-w-[120px] max-h-[120px] object-cover rounded border border-white/20"
                />
                <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button
                    variant="secondary"
                    size="icon"
                    className="h-6 w-6 bg-green-100 dark:bg-secondary hover:bg-green-200 dark:hover:bg-secondary/80 text-green-800 dark:text-green-200"
                    title={t("reading.imageUpload.openInNewTab")}
                    onClick={() => openImageInNewTab(img)}
                    onTouchEnd={(e) => { e.preventDefault(); openImageInNewTab(img); }}
                  >
                    <Maximize2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
        {message.selectedText && (
          <div
            className={cn(
              "text-xs mb-2 pb-2 border-b",
              isUser
                ? "border-white/20 text-white/70"
                : "border-border text-muted-foreground"
            )}
          >
            &ldquo;{message.selectedText}&rdquo;
          </div>
        )}
        <div
          className={cn(
            "text-sm prose prose-sm max-w-none",
            isUser
              ? "prose-invert [&_*]:text-white"
              : "dark:prose-invert"
          )}
        >
          <View>{message.content}</View>
          {isStreaming && (
            <span className="inline-block w-2 h-4 ml-1 bg-current animate-pulse" />
          )}
        </div>
      </div>
    </div>
  );
}

export default ChatMessageBubble;
