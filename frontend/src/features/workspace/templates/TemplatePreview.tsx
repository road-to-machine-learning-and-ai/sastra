import { memo, type CSSProperties } from "react";
import { cn } from "../../../lib/utils";
import type { Shape, WorkspaceBlock, WorkspaceContent } from "../types";
import { ShapePicture } from "../editor/Picture";
import { blockCss, mmToPx, paperLen, paperPx, sanitizeHtml } from "../editor/blocks";
import { columnFractions } from "../editor/table";
import { getDocStyle, type DocStyle } from "../styles/docStyles";
import { PaperFrame } from "../styles/PaperFrame";
import { A4 } from "./kit";

/** One block, drawn the way the editor draws it (fonts, sizes and spacing scale with the sheet). */
function PreviewBlock({ block, docStyle, framed }: { block: WorkspaceBlock; docStyle: DocStyle; framed?: boolean }) {
  const css: CSSProperties = { ...blockCss(block, docStyle), ...(framed ? { marginTop: 0, marginBottom: 0, marginLeft: 0 } : null) };
  if (block.type === "table" && block.table) {
    const t = block.table;
    const border = t.borderless ? "none" : `max(0.5px, ${paperLen(1)}) solid ${docStyle.borderColor}`;
    return (
      <table className="w-full table-fixed border-collapse" style={{ ...css, width: "100%" }}>
        <colgroup>
          {columnFractions(t).map((f, i) => <col key={i} style={{ width: `${f * 100}%` }} />)}
        </colgroup>
        <tbody>
          {t.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) =>
                cell.covered ? null : (
                  <td
                    key={c}
                    colSpan={cell.colspan && cell.colspan > 1 ? cell.colspan : undefined}
                    rowSpan={cell.rowspan && cell.rowspan > 1 ? cell.rowspan : undefined}
                    style={{ border, padding: `${paperLen(3)} ${paperLen(5)}`, backgroundColor: cell.header ? docStyle.tableHeaderBg : undefined, fontWeight: cell.header ? 700 : undefined, verticalAlign: "middle" }}
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(cell.html) || "<br>" }}
                  />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  const list = block.type === "list_item" ? { display: "list-item", listStyleType: "disc", marginLeft: paperLen((block.style.indent ?? 0) + 18) } : null;
  return <div style={{ ...css, ...list }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.html) || "<br>" }} />;
}

/** A picture on the sheet: behind the text (z 0) or in front of it (z 2). */
function PreviewPicture({ shape }: { shape: Shape }) {
  const [x, y, w, h] = shape.box;
  return (
    <div className="absolute" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%`, zIndex: shape.behind ? 0 : 2 }}>
      <ShapePicture shape={shape} />
    </div>
  );
}

/** A template page rendered at the paper's real proportions; scales sharply at any container width. */
export const TemplatePreview = memo(function TemplatePreview({
  content,
  pageIndex = 0,
  interactive = false,
  className,
}: {
  content: WorkspaceContent;
  pageIndex?: number;
  interactive?: boolean;
  className?: string;
}) {
  const paper = content.paper ?? A4;
  const docStyle = getDocStyle(paper.style);
  const { width, height } = paperPx(paper);
  const page = content.pages[pageIndex] ?? content.pages[0];
  const blocks = page?.blocks ?? [];
  const isBlankSheet = blocks.every((b) => b.type !== "table" && !b.html.trim()) && (page?.shapes ?? []).length === 0;
  const marginPx = mmToPx(paper.margin);

  return (
    <div
      aria-hidden={interactive ? undefined : true}
      className={cn("relative w-full overflow-hidden", !interactive && "select-none", className)}
      style={{ aspectRatio: `${width} / ${height}`, backgroundColor: docStyle.paperBg, color: docStyle.inkColor, containerType: "inline-size", ["--u" as string]: `calc(100cqw / ${width})` } as CSSProperties}
    >
      <PaperFrame paper={paper} />
      {(page?.shapes ?? []).filter((s) => s.kind === "image" && s.behind).map((s) => <PreviewPicture key={s.id} shape={s} />)}
      <div className="relative z-[1] h-full w-full" style={{ padding: paperLen(marginPx) }}>
        {isBlankSheet ? (
          <div className="h-full w-full rounded-[2px] border border-dashed border-stone-400/50" aria-hidden="true" />
        ) : (
          blocks.filter((b) => !b.frame).map((b) => <PreviewBlock key={b.id} block={b} docStyle={docStyle} />)
        )}
      </div>
      {(page?.shapes ?? []).filter((s) => s.kind === "image" && !s.behind).map((s) => <PreviewPicture key={s.id} shape={s} />)}
      {(page?.shapes ?? []).filter((s) => s.kind !== "image").map((s) => (
        <svg key={s.id} className="pointer-events-none absolute inset-0 z-[1] h-full w-full overflow-visible" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          {s.kind === "ellipse" ? (
            <ellipse
              cx={(s.box[0] + s.box[2] / 2) * width}
              cy={(s.box[1] + s.box[3] / 2) * height}
              rx={(s.box[2] / 2) * width}
              ry={(s.box[3] / 2) * height}
              fill={s.fill ?? "none"}
              stroke={s.stroke}
              strokeWidth={Math.max(1, s.strokeWidth)}
            />
          ) : s.kind === "line" ? (
            <line
              x1={s.box[0] * width}
              y1={(s.flip ? s.box[1] + s.box[3] : s.box[1]) * height}
              x2={(s.box[0] + s.box[2]) * width}
              y2={(s.flip ? s.box[1] : s.box[1] + s.box[3]) * height}
              stroke={s.stroke}
              strokeWidth={Math.max(1, s.strokeWidth)}
              strokeLinecap="round"
            />
          ) : (
            <rect
              x={s.box[0] * width}
              y={s.box[1] * height}
              width={s.box[2] * width}
              height={s.box[3] * height}
              fill={s.fill ?? "none"}
              stroke={s.stroke}
              strokeWidth={Math.max(1, s.strokeWidth)}
            />
          )}
        </svg>
      ))}
      {blocks.filter((b) => b.frame).map((b) => {
        const [x, y, w] = b.frame!;
        return (
          <div key={b.id} className="absolute z-[2]" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%` }}>
            <PreviewBlock block={b} docStyle={docStyle} framed />
          </div>
        );
      })}
    </div>
  );
});
