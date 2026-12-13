import type { ScrollBoxRenderable } from "@opentui/core";
import * as React from "react";

/** Rows the prompt reader takes out of the preview; the image keeps the rest. */
export const READER_ROWS = 10;

export const READER_HEADING = "prompt — j/k scroll · c copies it · enter or esc closes";

export interface PromptReaderProps {
  prompt: string;
  scrollRef: React.RefObject<ScrollBoxRenderable | null>;
  accentColor: string;
  textColor: string;
}

export function PromptReader({ prompt, scrollRef, accentColor, textColor }: PromptReaderProps) {
  return (
    <box height={READER_ROWS} border borderColor={accentColor} flexDirection="column">
      {/* flexShrink={0}: an overflowing scrollbox shares Yoga's default flexShrink=1,
          which shrinks this heading to height 0 and paints row 1 on top of it. */}
      <text fg={accentColor} flexShrink={0}>
        {READER_HEADING}
      </text>
      <scrollbox ref={scrollRef} flexGrow={1} minHeight={0}>
        <text fg={textColor}>{prompt}</text>
      </scrollbox>
    </box>
  );
}
