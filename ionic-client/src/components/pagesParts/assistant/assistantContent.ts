export type AssistantContentPart = {
  kind: "text" | "link";
  text: string;
  href?: string;
};

const MARKDOWN_LINK = /\[([^\]]+)]\(([^)\s]+)\)/g;

export function assistantContentParts(content: string): AssistantContentPart[] {
  const parts: AssistantContentPart[] = [];
  let cursor = 0;

  for (const match of content.matchAll(MARKDOWN_LINK)) {
    const href = safeHref(match[2]);
    if (!href) continue;

    const index = match.index ?? 0;
    if (index > cursor) {
      parts.push({ kind: "text", text: content.slice(cursor, index) });
    }
    parts.push({ kind: "link", text: match[1], href });
    cursor = index + match[0].length;
  }

  if (cursor < content.length) {
    parts.push({ kind: "text", text: content.slice(cursor) });
  }
  return parts.length ? parts : [{ kind: "text", text: content }];
}

function safeHref(value: string): string | undefined {
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  return /^https?:\/\//i.test(value) ? value : undefined;
}
