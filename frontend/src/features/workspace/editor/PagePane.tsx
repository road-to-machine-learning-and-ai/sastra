import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { cn } from "../../../lib/utils";
import type { WorkspaceBlock, WorkspaceContent } from "../types";
import { blockCss, sanitizeHtml } from "./blocks";

interface PagePaneProps {
  content: WorkspaceContent;
  selectedId: string | null;
  /** Bumped by undo/redo/AI edits so blocks re-read their HTML from state. */
  rev: number;
  zoom: number;
  labels: { emptyPage: string; page: (n: number) => string; block: (b: WorkspaceBlock) => string };
  onSelect: (id: string) => void;
  onHtml: (id: string, html: string) => void;
  onSplit: (id: string, headHtml: string, tailHtml: string) => void;
  onRemoveEmpty: (id: string) => void;
  blockRef: (id: string, el: HTMLElement | null) => void;
  pageRef: (index: number, el: HTMLElement | null) => void;
}

/** The reconstructed document: paper pages of editable text blocks. */
export function PagePane(props: PagePaneProps) {
  const { content, zoom, labels } = props;
  return (
    <div className="mx-auto w-full max-w-[820px] space-y-6 px-4 py-5" style={{ zoom }}>
      {content.pages.map((page) => (
        <article
          key={page.index}
          ref={(el) => props.pageRef(page.index, el)}
          aria-label={labels.page(page.index + 1)}
          className="min-h-[60vh] rounded-md bg-[#FBF8F1] px-[8%] py-12 text-[#262624] shadow-xl shadow-black/40"
        >
          {page.blocks.length === 0 ? (
            <p className="text-center font-khmer text-sm text-stone-500">{labels.emptyPage}</p>
          ) : (
            page.blocks.map((b) => <EditableBlock key={`${b.id}:${props.rev}`} block={b} {...props} />)
          )}
          {content.pages.length > 1 && (
            <div className="mt-10 flex items-center gap-3 text-xs text-stone-400" aria-hidden="true">
              <span className="h-px flex-1 bg-stone-300" />
              {labels.page(page.index + 1)}
              <span className="h-px flex-1 bg-stone-300" />
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function EditableBlock({ block, selectedId, labels, onSelect, onHtml, onSplit, onRemoveEmpty, blockRef }: PagePaneProps & { block: WorkspaceBlock }) {
  const ref = useRef<HTMLDivElement>(null);

  // Set the HTML once per mount (remounted via `rev` after undo / AI edits); typing
  // updates state from the DOM, never the other way round, so the caret stays put.
  useLayoutEffect(() => {
    if (ref.current) ref.current.innerHTML = block.html;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => ref.current && onHtml(block.id, sanitizeHtml(ref.current.innerHTML));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      if (!document.execCommand("insertLineBreak")) document.execCommand("insertHTML", false, "<br>");
      emit();
      return;
    }
    if (e.key === "Enter") {
      // Split the paragraph at the caret into two blocks.
      e.preventDefault();
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const tail = document.createRange();
      tail.selectNodeContents(el);
      tail.setStart(range.endContainer, range.endOffset);
      const holder = document.createElement("div");
      holder.appendChild(tail.extractContents());
      onSplit(block.id, sanitizeHtml(el.innerHTML), sanitizeHtml(holder.innerHTML));
      return;
    }
    if (e.key === "Backspace" && (el.textContent || "") === "" ) {
      e.preventDefault();
      onRemoveEmpty(block.id);
    }
  };

  return (
    <div
      ref={(el) => {
        ref.current = el;
        blockRef(block.id, el);
      }}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={labels.block(block)}
      spellCheck={false}
      data-block-id={block.id}
      onFocus={() => onSelect(block.id)}
      onInput={emit}
      onKeyDown={onKeyDown}
      onPaste={(e) => {
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      className={cn(
        "relative -mx-2 rounded px-2 outline-none transition-shadow empty:before:text-stone-400 empty:before:content-['…']",
        block.type === "list_item" && "ml-4 list-item list-disc",
        block.id === selectedId ? "ring-2 ring-gold/70" : "hover:ring-1 hover:ring-stone-300",
      )}
      style={blockCss(block)}
    />
  );
}
