import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import { shotOf } from "../../manual/shots";
import { findPages, PAGES, readBlocks, SECTIONS, type Page, type Piece } from "../../manual/pages";
import { openGuidePdf } from "../../services/report";
import { isNativeApp } from "../../services/runtime";
import "./Help.css";

/** A screenshot, with the version it shows. */
function Shot({ name, about }: { name: string; about: string }) {
  const shot = shotOf(name);
  return shot && (
    <figure>
      <img src={shot.url} alt={about} width={shot.width} height={shot.height} loading="lazy" />
      <figcaption>{about}. <span>Taken in v{shot.version}.</span></figcaption>
    </figure>
  );
}

/** The manual. It is part of the app, so it works without a connection. */
export function Help({ onClose }: { onClose: () => void }) {
  const [trail, setTrail] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const listAt = useRef(0);
  const page = PAGES.find(({ id }) => id === trail.at(-1));
  const found = useMemo(() => query.trim() ? findPages(query) : null, [query]);
  const scroll = (to: number) => requestAnimationFrame(() => { if (body.current) body.current.scrollTop = to; });
  const open = (id: string) => { if (!trail.length) listAt.current = body.current?.scrollTop ?? 0; setTrail([...trail, id]); scroll(0); };
  const back = () => {
    if (!trail.length) { onClose(); return; }
    setTrail(trail.slice(0, -1));
    scroll(trail.length === 1 ? listAt.current : 0);
  };
  useBackToClose(back);

  const pieces = (line: readonly Piece[]) => line.map((piece, index) => {
    if (piece.kind === "strong") return <strong key={index}>{piece.text}</strong>;
    if (piece.kind === "code") return <code key={index}>{piece.text}</code>;
    if (!("to" in piece)) return piece.text;
    if (piece.to.startsWith("#")) return <button key={index} type="button" className="help-link" onClick={() => open(piece.to.slice(1))}>{piece.text}</button>;
    // The installed app opens no pages of its own.
    return isNativeApp() ? <span key={index}>{piece.text} ({piece.to.replace("https://", "")})</span> : <a key={index} href={piece.to} target="_blank" rel="noopener noreferrer">{piece.text}</a>;
  });
  const entry = ({ id, title, minutes }: Page, about?: string) => (
    <li key={id}><button type="button" onClick={() => open(id)}><strong>{title}</strong>{(about ?? minutes) && <span>{about ?? `${minutes} min`}</span>}</button></li>
  );
  const next = page && SECTIONS.map(({ pages }) => pages[pages.indexOf(page) + 1]).find((one, index) => one && SECTIONS[index].pages.includes(page));
  return createPortal(
    <div className="help" role="dialog" aria-modal="true" aria-label="Help">
      <header>
        <button type="button" aria-label={page ? "Back" : "Close help"} onClick={back}>{page ? "‹" : "×"}</button>
        <h2>{page ? SECTIONS.find(({ pages }) => pages.includes(page))!.title : "Help"}</h2>
      </header>
      <div className="help-body" ref={body}>
        {page ? (
          <article>
            <h1>{page.title}</h1>
            {page.minutes && <p className="help-minutes">About {page.minutes} minutes</p>}
            {readBlocks(page.text).map((block, index) => block.kind === "shot" ? <Shot key={index} name={block.name} about={block.about} /> : !("items" in block) ? block.kind === "heading" ? <h3 key={index}>{pieces(block.pieces)}</h3> : <p key={index}>{pieces(block.pieces)}</p>
              : block.kind === "steps" ? <ol key={index}>{block.items.map((item, at) => <li key={at}>{pieces(item)}</li>)}</ol>
              : <ul key={index}>{block.items.map((item, at) => <li key={at}>{pieces(item)}</li>)}</ul>)}
            {next && <button type="button" className="help-next" onClick={() => { setTrail([...trail.slice(0, -1), next.id]); scroll(0); }}><span>Next</span><strong>{next.title}</strong></button>}
          </article>
        ) : (
          <>
            <input type="search" aria-label="Search the manual" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
            {found ? found.length ? <ul className="help-list">{found.map(({ page: one, snippet }) => entry(one, snippet))}</ul> : <p className="help-none">Nothing matches. Try one word, like “door”.</p>
              : SECTIONS.map(({ title, pages }) => <section key={title}><h3>{title}</h3><ul className="help-list">{pages.map((one) => entry(one))}</ul></section>)}
            {!found && <button type="button" className="help-next" onClick={() => void openGuidePdf().catch(() => {})}><span>To read somewhere else</span><strong>Get all of this as a PDF</strong></button>}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
