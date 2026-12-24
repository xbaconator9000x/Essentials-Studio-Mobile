import { useEffect, useRef } from "react";
import { EditorState, EditorSelection } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting, indentOnInput, bracketMatching, foldGutter, foldKeymap, HighlightStyle, StreamLanguage } from "@codemirror/language";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { autocompletion, closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { tags } from "@lezer/highlight";

// ── Catppuccin Latte theme ──────────────────────────────────────

const catppuccinTheme = EditorView.theme(
  {
    "&": {
      color: "var(--color-text)",
      backgroundColor: "var(--color-base)",
      fontSize: "13px",
      fontFamily: "'JetBrains Mono', 'Fira Code', 'SF Mono', Menlo, monospace",
    },
    ".cm-content": { caretColor: "#dc8a78" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#dc8a78" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
      { backgroundColor: "var(--color-surface1)" },
    ".cm-panels": { backgroundColor: "var(--color-mantle)", color: "var(--color-text)" },
    ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--color-surface0)" },
    ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--color-surface0)" },
    ".cm-searchMatch": { backgroundColor: "color-mix(in srgb, var(--color-surface2) 40%, transparent)", outline: "1px solid var(--color-surface2)" },
    ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: "color-mix(in srgb, var(--color-blue) 20%, transparent)" },
    ".cm-activeLine": { backgroundColor: "var(--color-mantle)" },
    ".cm-selectionMatch": { backgroundColor: "color-mix(in srgb, var(--color-surface2) 27%, transparent)" },
    "&.cm-focused .cm-matchingBracket": {
      backgroundColor: "color-mix(in srgb, var(--color-surface2) 40%, transparent)",
      outline: "1px solid var(--color-blue)",
    },
    ".cm-gutters": {
      backgroundColor: "var(--color-mantle)",
      color: "var(--color-overlay0)",
      border: "none",
      borderRight: "1px solid var(--color-surface0)",
    },
    ".cm-activeLineGutter": { backgroundColor: "var(--color-base)", color: "var(--color-subtext0)" },
    ".cm-foldPlaceholder": {
      backgroundColor: "var(--color-surface0)",
      color: "var(--color-subtext0)",
      border: "none",
    },
    ".cm-tooltip": {
      backgroundColor: "var(--color-base)",
      border: "1px solid var(--color-surface0)",
      color: "var(--color-text)",
    },
    ".cm-tooltip .cm-tooltip-arrow:before": { borderTopColor: "var(--color-surface0)" },
    ".cm-tooltip .cm-tooltip-arrow:after": { borderTopColor: "var(--color-base)" },
    ".cm-tooltip-autocomplete": {
      "& > ul > li[aria-selected]": { backgroundColor: "var(--color-surface1)" },
    },
    // Search panel styling
    ".cm-panel.cm-search": {
      backgroundColor: "var(--color-mantle)",
      padding: "4px 8px",
    },
    ".cm-panel.cm-search input": {
      backgroundColor: "var(--color-base)",
      border: "1px solid var(--color-surface1)",
      color: "var(--color-text)",
      borderRadius: "3px",
      padding: "2px 6px",
    },
    ".cm-panel.cm-search button": {
      backgroundColor: "var(--color-surface0)",
      border: "1px solid var(--color-surface1)",
      color: "var(--color-text)",
      borderRadius: "3px",
      cursor: "pointer",
    },
    ".cm-panel.cm-search label": { color: "var(--color-subtext0)" },
  },
  { dark: false }
);

const catppuccinHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--color-mauve)" },
  { tag: tags.operator, color: "#04a5e5" },
  { tag: tags.special(tags.variableName), color: "var(--color-red)" },
  { tag: tags.typeName, color: "var(--color-yellow)" },
  { tag: tags.atom, color: "var(--color-peach)" },
  { tag: tags.number, color: "var(--color-peach)" },
  { tag: tags.definition(tags.variableName), color: "var(--color-blue)" },
  { tag: tags.string, color: "var(--color-green)" },
  { tag: tags.special(tags.string), color: "var(--color-green)" },
  { tag: tags.comment, color: "var(--color-overlay0)", fontStyle: "italic" },
  { tag: tags.variableName, color: "var(--color-text)" },
  { tag: tags.tagName, color: "var(--color-blue)" },
  { tag: tags.bracket, color: "#7c7f93" },
  { tag: tags.meta, color: "#dc8a78" },
  { tag: tags.link, color: "var(--color-blue)", textDecoration: "underline" },
  { tag: tags.heading, color: "var(--color-blue)", fontWeight: "bold" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strong, fontWeight: "bold" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.bool, color: "var(--color-peach)" },
  { tag: tags.regexp, color: "var(--color-red)" },
  { tag: tags.className, color: "var(--color-yellow)" },
  { tag: tags.propertyName, color: "var(--color-blue)" },
  { tag: tags.function(tags.variableName), color: "var(--color-blue)" },
  { tag: tags.self, color: "var(--color-red)" },
]);

// ── Component ───────────────────────────────────────────────────

export interface JumpTarget {
  line: number;   // 1-indexed
  ch: number;     // 0-indexed char offset within the line
  length: number; // selection length
  key: number;    // increment to re-trigger jump to same position
}

interface Props {
  source: string | null;
  loading: boolean;
  onSourceChange: (newSource: string) => void;
  jumpTo?: JumpTarget | null;
}

export function CodeEditorPanel({ source, loading, onSourceChange, jumpTo }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onSourceChange);
  onChangeRef.current = onSourceChange;
  // Flag to suppress onChange during programmatic doc swaps
  const suppressChangeRef = useRef(false);

  // Create the editor when container is available
  // We track whether the editor has been created to avoid double-creation
  const editorCreated = useRef(false);

  useEffect(() => {
    if (!containerRef.current || editorCreated.current) return;

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged && !suppressChangeRef.current) {
        onChangeRef.current(update.state.doc.toString());
      }
    });

    const state = EditorState.create({
      doc: source ?? "",
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        foldGutter(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        highlightSelectionMatches(),
        StreamLanguage.define(ruby),
        catppuccinTheme,
        syntaxHighlighting(catppuccinHighlight),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          indentWithTab,
        ]),
        updateListener,
        EditorView.lineWrapping,
        EditorState.tabSize.of(2),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });

    viewRef.current = view;
    editorCreated.current = true;

    return () => {
      view.destroy();
      viewRef.current = null;
      editorCreated.current = false;
    };
    // Re-run when source becomes non-null (editor container appears)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source !== null]);

  // Swap document when source changes, then apply any pending jump target.
  // Keying off both `source` and `jumpTo` ensures navigation to the same
  // position in the same script also works (key field makes jumpTo unique).
  useEffect(() => {
    const view = viewRef.current;
    if (!view || source === null) return;

    const currentDoc = view.state.doc.toString();
    if (currentDoc !== source) {
      suppressChangeRef.current = true;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: source },
      });
      suppressChangeRef.current = false;
    }

    if (jumpTo) {
      const doc = view.state.doc;
      const lineNum = Math.min(Math.max(1, jumpTo.line), doc.lines);
      const lineObj = doc.line(lineNum);
      const from = lineObj.from + Math.min(jumpTo.ch, lineObj.length);
      const to   = Math.min(from + jumpTo.length, lineObj.to);
      view.dispatch({
        selection: EditorSelection.range(from, to),
        effects: EditorView.scrollIntoView(from, { y: "center" }),
      });
      view.focus();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, jumpTo]);

  return (
    <div className="script-code-panel">
      {loading && <div className="script-code-loading">Loading script...</div>}
      {!loading && source === null && (
        <div className="script-code-empty">Select a script to edit</div>
      )}
      <div
        className="script-code-editor"
        ref={containerRef}
        style={{ display: source !== null && !loading ? undefined : "none" }}
      />
    </div>
  );
}
