import { Fragment, type ReactNode } from "react";

interface ChatMessageBodyProps {
  text: string;
  isUserBubble?: boolean;
}

const INLINE_TOKEN_REGEX = /(\*\*[^*]+?\*\*|\*[^*\s][^*]*?\*|`[^`]+?`)/g;
const ORDERED_ITEM_REGEX = /^\s*(\d+)\.\s+(.+)$/;
const UNORDERED_ITEM_REGEX = /^\s*[-*•]\s+(.+)$/;
const HEADING_REGEX = /^\s*#{1,4}\s+(.+)$/;

function renderInlineMarkdown(text: string, isUserBubble: boolean): ReactNode[] {
  const parts = text.split(INLINE_TOKEN_REGEX);
  const codeClass = isUserBubble
    ? "rounded bg-primer-hover px-1.5 py-0.5 font-mono text-[0.9em] text-teks-terbalik"
    : "rounded bg-latar-lembut px-1.5 py-0.5 font-mono text-[0.9em] text-primer-teks";

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className={codeClass}>
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

type BlockNode =
  | { type: "heading"; text: string }
  | { type: "paragraph"; lines: string[] }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[]; start: number };

function parseMarkdownBlocks(raw: string): BlockNode[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const headingMatch = line.match(HEADING_REGEX);
    if (headingMatch) {
      blocks.push({ type: "heading", text: headingMatch[1].trim() });
      i += 1;
      continue;
    }

    if (UNORDERED_ITEM_REGEX.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(UNORDERED_ITEM_REGEX);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    const orderedFirst = line.match(ORDERED_ITEM_REGEX);
    if (orderedFirst) {
      const start = Number.parseInt(orderedFirst[1], 10) || 1;
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(ORDERED_ITEM_REGEX);
        if (!m) break;
        items.push(m[2].trim());
        i += 1;
      }
      blocks.push({ type: "ol", items, start });
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      if (
        !cur.trim() ||
        HEADING_REGEX.test(cur) ||
        UNORDERED_ITEM_REGEX.test(cur) ||
        ORDERED_ITEM_REGEX.test(cur)
      ) {
        break;
      }
      paraLines.push(cur.trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paraLines });
    }
  }

  return blocks;
}

/**
 * Merender teks jawaban chat LLM secara aman (tanpa innerHTML) agar format
 * Markdown seperti tebal, miring, poin, dan penomoran tampil rapi di gelembung chat.
 */
export function ChatMessageBody({
  text,
  isUserBubble = false,
}: ChatMessageBodyProps) {
  const blocks = parseMarkdownBlocks(text);

  return (
    <div className="space-y-2 break-words leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          return (
            <p key={idx} className="font-bold">
              {renderInlineMarkdown(block.text, isUserBubble)}
            </p>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={idx} className="list-disc space-y-1 pl-4">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineMarkdown(item, isUserBubble)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={idx} start={block.start} className="list-decimal space-y-1 pl-4">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInlineMarkdown(item, isUserBubble)}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={idx}>
            {block.lines.map((lineText, lineIdx) => (
              <Fragment key={lineIdx}>
                {lineIdx > 0 && <br />}
                {renderInlineMarkdown(lineText, isUserBubble)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
