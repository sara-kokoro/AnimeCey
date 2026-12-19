import type { ReactNode } from "react";
import { mediaUrl } from "@/api/blog";

/**
 * Affiche le contenu d'un article écrit en Markdown simplifié, sans injecter de HTML brut :
 * titres (## et ###), listes (- et 1.), citations (>), images ![légende](https://…) (la légende s'affiche sous l'image),
 * **gras**, *italique*, [liens](https://…).
 *
 * `nofollowLinks` : liens sortants marqués rel="sponsored nofollow" (article sponsorisé sans l'option « dofollow »).
 */
interface Props {
  content: string;
  nofollowLinks?: boolean;
}

const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g;
const LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;

function safeUrl(url: string): string | null {
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  if (/^https?:\/\//i.test(url)) return url;
  return null;
}

function inline(text: string, nofollow: boolean, keyPrefix: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    const key = `${keyPrefix}-${i}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    const m = part.match(LINK);
    if (m) {
      const href = safeUrl(m[2]);
      if (!href) return m[1];
      const external = /^https?:\/\//i.test(href);
      return (
        <a
          key={key}
          href={href}
          className="text-primary underline underline-offset-2 hover:text-primary-dim"
          {...(external
            ? { target: "_blank", rel: nofollow ? "sponsored nofollow noopener" : "noopener" }
            : {})}
        >
          {m[1]}
        </a>
      );
    }
    return part;
  });
}

export function BlogContent({ content, nofollowLinks = false }: Props) {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];
  let n = 0;

  const flushPara = () => {
    if (para.length) {
      const k = `p${n++}`;
      blocks.push(
        <p key={k} className="text-[16px] leading-[1.8] text-foreground/90">
          {inline(para.join(" "), nofollowLinks, k)}
        </p>,
      );
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      const k = `l${n++}`;
      const items = list.items.map((it, i) => (
        <li key={`${k}-${i}`} className="pl-1">
          {inline(it, nofollowLinks, `${k}-${i}`)}
        </li>
      ));
      blocks.push(
        list.ordered ? (
          <ol key={k} className="list-decimal pl-6 space-y-2 text-[16px] leading-[1.7] text-foreground/90">
            {items}
          </ol>
        ) : (
          <ul key={k} className="list-disc pl-6 space-y-2 text-[16px] leading-[1.7] text-foreground/90">
            {items}
          </ul>
        ),
      );
      list = null;
    }
  };
  const flushQuote = () => {
    if (quote.length) {
      const k = `q${n++}`;
      blocks.push(
        <blockquote key={k} className="border-l-4 border-primary/60 pl-4 italic text-muted-foreground leading-[1.7]">
          {inline(quote.join(" "), nofollowLinks, k)}
        </blockquote>,
      );
      quote = [];
    }
  };
  const flushAll = () => {
    flushPara();
    flushList();
    flushQuote();
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushAll();
      continue;
    }
    const h3 = line.match(/^###\s+(.+)$/);
    const h2 = line.match(/^#{1,2}\s+(.+)$/);
    const img = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    const ul = line.match(/^[-*]\s+(.+)$/);
    const ol = line.match(/^\d+[.)]\s+(.+)$/);
    const q = line.match(/^>\s?(.*)$/);

    if (h3) {
      flushAll();
      blocks.push(
        <h3 key={`h${n++}`} className="font-display font-bold text-lg md:text-xl text-foreground pt-2">
          {h3[1]}
        </h3>,
      );
    } else if (h2) {
      flushAll();
      blocks.push(
        <h2 key={`h${n++}`} className="font-display font-bold text-xl md:text-2xl text-foreground pt-4">
          {h2[1]}
        </h2>,
      );
    } else if (img) {
      flushAll();
      const src = safeUrl(img[2]);
      if (src) {
        const caption = img[1].trim();
        blocks.push(
          <figure key={`i${n++}`} className="space-y-2">
            <img
              src={mediaUrl(src)}
              alt={caption}
              loading="lazy"
              className="w-full rounded-xl border border-border-subtle"
            />
            {caption && (
              <figcaption className="text-center text-sm italic text-muted-foreground">{caption}</figcaption>
            )}
          </figure>,
        );
      }
    } else if (ul || ol) {
      flushPara();
      flushQuote();
      const ordered = !!ol;
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push((ul ?? ol)![1]);
    } else if (q) {
      flushPara();
      flushList();
      quote.push(q[1]);
    } else {
      flushList();
      flushQuote();
      para.push(line.trim());
    }
  }
  flushAll();

  return <div className="space-y-5 font-body">{blocks}</div>;
}

export default BlogContent;
