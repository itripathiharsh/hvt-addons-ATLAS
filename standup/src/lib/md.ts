// Markdown-lite: bullets, links and `code`. Escapes everything first, so the output is safe to inject.
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function inline(s: string): string {
  let out = esc(s);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  out = out.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return out;
}

export function mdLite(src: string): string {
  const lines = src.replace(/\r/g, "").split("\n");
  const html: string[] = [];
  let list = false;
  for (const raw of lines) {
    const line = raw.trimEnd();
    const m = line.match(/^\s*[-*•]\s+(.*)$/);
    if (m) {
      if (!list) html.push("<ul>");
      list = true;
      html.push(`<li>${inline(m[1])}</li>`);
      continue;
    }
    if (list) html.push("</ul>");
    list = false;
    if (line.trim()) html.push(`<p>${inline(line)}</p>`);
  }
  if (list) html.push("</ul>");
  return html.join("");
}

export const firstLine = (s: string) => s.replace(/^\s*[-*•]\s+/, "").split("\n")[0].replace(/^\s*[-*•]\s+/, "");
