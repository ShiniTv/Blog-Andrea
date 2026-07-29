/**
 * Markdown ligero para escritos (sin dependencias).
 * Soporta: párrafos, **negrita**, *cursiva*, ## títulos, listas -, enlaces.
 */

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineMarkdown(text: string): string {
  let s = escapeHtml(text);
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener noreferrer">$1</a>');
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  return s;
}

export function renderMarkdownToHtml(source: string): string {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (/^##\s+/.test(line)) {
      blocks.push(`<h2>${inlineMarkdown(line.replace(/^##\s+/, ""))}</h2>`);
      i += 1;
      continue;
    }

    if (/^#\s+/.test(line)) {
      blocks.push(`<h2>${inlineMarkdown(line.replace(/^#\s+/, ""))}</h2>`);
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i] ?? "")) {
        items.push(`<li>${inlineMarkdown((lines[i] ?? "").replace(/^[-*]\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    const para: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? "";
      if (!current.trim()) break;
      if (/^##?\s+/.test(current) || /^[-*]\s+/.test(current)) break;
      para.push(current);
      i += 1;
    }
    blocks.push(`<p>${inlineMarkdown(para.join(" ").trim())}</p>`);
  }

  return blocks.join("\n");
}

export const WRITING_MOODS = [
  "reflexivo",
  "luminoso",
  "melancólico",
  "íntimo",
  "sereno",
  "nostálgico",
] as const;

export type WritingMood = (typeof WRITING_MOODS)[number];
