import type { Renderable, ScrollBoxRenderable } from "@opentui/core";
import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { expect, test } from "bun:test";
import * as React from "react";

import { PromptReader, READER_HEADING, READER_ROWS } from "./prompt-reader.tsx";

const ACCENT = "#8B5CF6";
const MUTED = "#9CA3AF";

const LONG_PROMPT = Array.from(
  { length: 80 },
  (_, index) =>
    `QA prompt row ${String(index + 1).padStart(2, "0")}: preserve the four diagnostic color quadrants.`,
).join("\n");

function findReaderNodes(root: Renderable): {
  readerBox: Renderable;
  heading: Renderable;
  scrollbox: Renderable;
} {
  const outer = root.getChildren()[0];
  const pane = outer?.getChildren()[1];
  const readerBox = pane?.getChildren()[1];
  const [heading, scrollbox] = readerBox?.getChildren() ?? [];
  if (!readerBox || !heading || !scrollbox) {
    throw new Error("expected reader box with heading and scrollbox children");
  }
  return { readerBox, heading, scrollbox };
}

async function renderPromptReader(prompt: string, width = 120, height = 40) {
  const scrollRef = React.createRef<ScrollBoxRenderable | null>();
  const previousActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

  let root: ReturnType<typeof createRoot> | null = null;
  const setup = await createTestRenderer({ width, height });
  root = createRoot(setup.renderer);
  await React.act(async () => {
    root?.render(
      <box flexDirection="row" flexGrow={1} padding={1} gap={1}>
        <box width={32}>
          <text fg={MUTED}>gallery</text>
        </box>
        <box flexGrow={1} flexDirection="column" gap={1}>
          <box flexGrow={1} border borderColor={MUTED}>
            <text fg={MUTED}>preview</text>
          </box>
          <PromptReader
            prompt={prompt}
            scrollRef={scrollRef}
            accentColor={ACCENT}
            textColor={MUTED}
          />
        </box>
      </box>,
    );
  });

  const cleanup = async () => {
    await React.act(async () => {
      root?.unmount();
      root = null;
    });
    setup.renderer.destroy();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      previousActEnv;
  };

  return { ...setup, scrollRef, cleanup };
}

test("PromptReader keeps the heading above the first line of an 80-line prompt", async () => {
  const { renderer, renderOnce, captureCharFrame, cleanup } = await renderPromptReader(LONG_PROMPT);
  try {
    await renderOnce();
    const { readerBox, heading, scrollbox } = findReaderNodes(renderer.root);

    expect(readerBox.height).toBe(READER_ROWS);
    expect(heading.height).toBeGreaterThanOrEqual(1);
    expect(scrollbox.y).toBeGreaterThanOrEqual(heading.y + heading.height);
    expect(scrollbox.y + scrollbox.height).toBeLessThanOrEqual(readerBox.y + readerBox.height - 1);

    const lines = captureCharFrame().split("\n");
    const headingRow = lines.findIndex((line) => line.includes(READER_HEADING));
    const firstPromptRow = lines.findIndex((line) =>
      line.includes("QA prompt row 01: preserve the four diagnostic color quadrants."),
    );

    expect(headingRow).toBeGreaterThanOrEqual(0);
    expect(firstPromptRow).toBeGreaterThan(headingRow);
  } finally {
    await cleanup();
  }
});

test("PromptReader keeps heading and content separate across scrolling and resizing", async () => {
  const { renderer, renderOnce, resize, captureCharFrame, scrollRef, cleanup } =
    await renderPromptReader(LONG_PROMPT, 120, 40);
  try {
    await renderOnce();

    scrollRef.current?.scrollBy(2);
    await renderOnce();
    const afterScrollDown = captureCharFrame().split("\n");
    const headingAfterScroll = afterScrollDown.findIndex((line) => line.includes(READER_HEADING));
    const thirdPromptRow = afterScrollDown.findIndex((line) => line.includes("QA prompt row 03:"));
    expect(headingAfterScroll).toBeGreaterThanOrEqual(0);
    expect(thirdPromptRow).toBeGreaterThan(headingAfterScroll);

    scrollRef.current?.scrollBy(-2);
    await renderOnce();
    const afterScrollUp = captureCharFrame().split("\n");
    expect(afterScrollUp.findIndex((line) => line.includes("QA prompt row 01:"))).toBeGreaterThan(
      afterScrollUp.findIndex((line) => line.includes(READER_HEADING)),
    );

    // Narrow enough that the heading wraps onto two rows inside the reader border.
    await resize(72, 24);
    await renderOnce();
    const narrow = findReaderNodes(renderer.root);
    expect(narrow.heading.height).toBeGreaterThan(1);
    expect(narrow.scrollbox.height).toBeGreaterThan(0);
    expect(narrow.scrollbox.y).toBeGreaterThanOrEqual(narrow.heading.y + narrow.heading.height);
    expect(narrow.scrollbox.y + narrow.scrollbox.height).toBeLessThanOrEqual(
      narrow.readerBox.y + narrow.readerBox.height - 1,
    );

    const narrowLines = captureCharFrame().split("\n");
    const narrowHeadingStart = narrowLines.findIndex((line) => line.includes("prompt —"));
    const narrowFirstPrompt = narrowLines.findIndex((line) => line.includes("QA prompt row 01:"));
    expect(narrowHeadingStart).toBeGreaterThanOrEqual(0);
    expect(narrowFirstPrompt).toBeGreaterThanOrEqual(narrowHeadingStart + narrow.heading.height);

    // Widen back to desktop size and verify the heading collapses cleanly onto one row.
    await resize(120, 40);
    await renderOnce();
    const wide = findReaderNodes(renderer.root);
    expect(wide.heading.height).toBe(1);
    expect(wide.scrollbox.y).toBe(wide.heading.y + 1);
    const wideLines = captureCharFrame().split("\n");
    const wideHeadingRow = wideLines.findIndex((line) => line.includes(READER_HEADING));
    const wideFirstPromptRow = wideLines.findIndex((line) => line.includes("QA prompt row 01:"));
    expect(wideHeadingRow).toBeGreaterThanOrEqual(0);
    expect(wideFirstPromptRow).toBe(wideHeadingRow + 1);
  } finally {
    await cleanup();
  }
});

test("PromptReader keeps heading and content separate for a short prompt", async () => {
  const { renderer, renderOnce, captureCharFrame, cleanup } = await renderPromptReader(
    "A single-line recorded prompt.",
  );
  try {
    await renderOnce();
    const { heading, scrollbox } = findReaderNodes(renderer.root);
    expect(scrollbox.y).toBe(heading.y + heading.height);

    const lines = captureCharFrame().split("\n");
    const headingRow = lines.findIndex((line) => line.includes(READER_HEADING));
    const promptRow = lines.findIndex((line) => line.includes("A single-line recorded prompt."));
    expect(headingRow).toBeGreaterThanOrEqual(0);
    expect(promptRow).toBe(headingRow + 1);
  } finally {
    await cleanup();
  }
});
