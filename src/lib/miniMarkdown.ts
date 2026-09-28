/**
 * Just enough Markdown for release notes: headings, bullet lists, paragraphs,
 * **bold**, *italic*, `code` and [links](https://…). Not a Markdown parser —
 * anything else comes through as the text it is.
 *
 * Safe for `{@html}` by construction: the source is HTML-escaped *first*, and
 * the only markup added afterwards is the fixed set of tags below, with link
 * targets limited to http(s). The notes come from our own tags, but they reach
 * the page through a JSON file on the site, and escaping is cheaper than
 * deciding whether to trust that.
 */

function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(s: string): string {
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener">$1</a>',
    );
}

export function miniMarkdown(src: string): string {
  const out: string[] = [];
  let para: string[] = [];
  let list = false;

  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const closeList = () => {
    if (list) out.push("</ul>");
    list = false;
  };

  for (const raw of escape(src).split(/\r?\n/)) {
    const line = raw.trim();
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const bullet = /^[-*+]\s+(.*)$/.exec(line);
    if (!line) {
      flushPara();
      closeList();
    } else if (heading) {
      flushPara();
      closeList();
      out.push(`<h5>${inline(heading[1])}</h5>`);
    } else if (bullet) {
      flushPara();
      if (!list) out.push("<ul>");
      list = true;
      out.push(`<li>${inline(bullet[1])}</li>`);
    } else if (list) {
      // A wrapped bullet: continue the last item.
      out[out.length - 1] = out[out.length - 1].replace(
        /<\/li>$/,
        ` ${inline(line)}</li>`,
      );
    } else {
      para.push(line);
    }
  }
  flushPara();
  closeList();
  return out.join("");
}
