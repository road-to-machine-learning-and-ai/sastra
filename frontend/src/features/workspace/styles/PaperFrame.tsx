import { memo } from "react";
import type { Paper } from "../types";
import { paperPx } from "../editor/blocks";
import { getDocStyle, type PaperFrameKind } from "./docStyles";

/**
 * Symmetrical Khmer Kbach corner filigree inside a 120×120 local coordinate box
 * (anchored at top-left (0,0) and rotated cleanly to all 4 corners).
 */
function KbachCorner({ x, y, rotate, primary, secondary }: { x: number; y: number; rotate: number; primary: string; secondary: string }) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotate})`}>
      {/* Stepped lotus leaf corner */}
      <path
        d="M 4 4 L 68 4 C 52 4 46 14 34 14 C 24 14 20 8 14 14 C 8 20 14 24 14 34 C 14 46 4 52 4 68 Z"
        fill="none"
        stroke={primary}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <path
        d="M 10 10 C 26 10 34 18 46 18 C 36 22 28 28 24 40 C 18 30 12 24 10 10 Z"
        fill={secondary}
        fillOpacity={0.18}
        stroke={primary}
        strokeWidth={1.1}
      />
      {/* Traditional Khmer flame curls (ភ្ញីទេស) */}
      <path
        d="M 18 6 C 28 6 32 2 40 6 C 46 9 52 7 58 10 M 6 18 C 6 28 2 32 6 40 C 9 46 7 52 10 58"
        fill="none"
        stroke={primary}
        strokeWidth={1.2}
        strokeLinecap="round"
      />
      <circle cx={14} cy={14} r={2.3} fill={secondary} />
      <circle cx={26} cy={9} r={1.3} fill={primary} />
      <circle cx={9} cy={26} r={1.3} fill={primary} />
    </g>
  );
}

/** Top-center Kbach lotus / guilloché crest inspired by Cambodian official documents. */
function KbachCrown({ cx, y, primary, secondary }: { cx: number; y: number; primary: string; secondary: string }) {
  return (
    <g transform={`translate(${cx}, ${y})`}>
      <path
        d="M -110 12 C -70 12 -45 -2 0 -10 C 45 -2 70 12 110 12 C 70 18 42 22 0 26 C -42 22 -70 18 -110 12 Z"
        fill={primary}
        fillOpacity={0.07}
        stroke={primary}
        strokeWidth={1.1}
      />
      <path
        d="M -68 12 C -40 4 -20 0 0 -6 C 20 0 40 4 68 12"
        fill="none"
        stroke={secondary}
        strokeWidth={1.2}
      />
      <path
        d="M 0 -12 L 6 2 L 16 10 L 6 14 L 0 24 L -6 14 L -16 10 L -6 2 Z"
        fill={secondary}
        fillOpacity={0.22}
        stroke={primary}
        strokeWidth={1.1}
      />
      <circle cx={0} cy={9} r={3} fill={primary} />
    </g>
  );
}

/** Subtle centered 8-petal Cambodian chakra watermark behind body text. */
function CenterWatermark({ cx, cy, color }: { cx: number; cy: number; color: string }) {
  return (
    <g transform={`translate(${cx}, ${cy})`} opacity={0.055}>
      <circle cx={0} cy={0} r={86} fill="none" stroke={color} strokeWidth={2.5} />
      <circle cx={0} cy={0} r={72} fill="none" stroke={color} strokeWidth={1.2} strokeDasharray="4 4" />
      <circle cx={0} cy={0} r={26} fill="none" stroke={color} strokeWidth={1.5} />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          transform={`rotate(${i * 45})`}
          d="M 0 -28 C 12 -46 14 -60 0 -70 C -14 -60 -12 -46 0 -28 Z"
          fill={color}
          fillOpacity={0.4}
        />
      ))}
    </g>
  );
}

function renderFrame(kind: PaperFrameKind, w: number, h: number, primary: string, secondary: string, paperBg: string) {
  if (kind === "none") return null;

  if (kind === "kbach-emerald" || kind === "kbach-gold" || kind === "kbach-crimson") {
    const pad = 26;
    const inner = 36;
    return (
      <>
        <CenterWatermark cx={w / 2} cy={h * 0.46} color={primary} />
        <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} rx={3} fill="none" stroke={primary} strokeWidth={2.2} />
        <rect x={inner} y={inner} width={w - inner * 2} height={h - inner * 2} rx={2} fill="none" stroke={secondary} strokeWidth={1} />
        <KbachCorner x={pad - 2} y={pad - 2} rotate={0} primary={primary} secondary={secondary} />
        <KbachCorner x={w - pad + 2} y={pad - 2} rotate={90} primary={primary} secondary={secondary} />
        <KbachCorner x={w - pad + 2} y={h - pad + 2} rotate={180} primary={primary} secondary={secondary} />
        <KbachCorner x={pad - 2} y={h - pad + 2} rotate={270} primary={primary} secondary={secondary} />
        <KbachCrown cx={w / 2} y={pad - 4} primary={primary} secondary={secondary} />
        {/* Bottom-center diamond rosette */}
        <g transform={`translate(${w / 2}, ${h - pad})`}>
          <path d="M -22 0 L 0 -10 L 22 0 L 0 10 Z" fill={paperBg} stroke={primary} strokeWidth={1.3} />
          <circle cx={0} cy={0} r={3.2} fill={secondary} />
        </g>
      </>
    );
  }

  if (kind === "modern-bar") {
    return (
      <>
        <rect x={0} y={0} width={w} height={8} fill={primary} />
        <rect x={0} y={8} width={w} height={2.5} fill={secondary} fillOpacity={0.85} />
        <line x1={38} y1={h - 28} x2={w - 38} y2={h - 28} stroke={primary} strokeOpacity={0.35} strokeWidth={1} />
      </>
    );
  }

  if (kind === "editorial-rule") {
    return (
      <>
        <line x1={42} y1={32} x2={w - 42} y2={32} stroke={primary} strokeOpacity={0.45} strokeWidth={1.5} />
        <line x1={42} y1={36} x2={w - 42} y2={36} stroke={primary} strokeOpacity={0.22} strokeWidth={0.8} />
        <line x1={42} y1={h - 32} x2={w - 42} y2={h - 32} stroke={primary} strokeOpacity={0.45} strokeWidth={1.2} />
      </>
    );
  }

  if (kind === "palm-leaf") {
    const pad = 26;
    const eyeletY = 38;
    return (
      <>
        <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} rx={10} fill="none" stroke={primary} strokeWidth={2} />
        <rect x={pad + 6} y={pad + 6} width={w - (pad + 6) * 2} height={h - (pad + 6) * 2} rx={7} fill="none" stroke={secondary} strokeOpacity={0.65} strokeWidth={0.9} />
        {/* Twin binding string eyelets (សាស្ត្រាស្លឹករឹត) */}
        {[w * 0.28, w * 0.72].map((cx) => (
          <g key={cx} transform={`translate(${cx}, ${eyeletY})`}>
            <circle cx={0} cy={0} r={7.5} fill="#FAF3E3" stroke={primary} strokeWidth={1.4} />
            <circle cx={0} cy={0} r={3.5} fill="none" stroke={secondary} strokeWidth={1} />
          </g>
        ))}
        {/* Subtle horizontal palm-leaf ruling */}
        {[0.18, 0.34, 0.5, 0.66, 0.82].map((f) => (
          <line key={f} x1={pad + 16} y1={h * f} x2={w - pad - 16} y2={h * f} stroke={secondary} strokeOpacity={0.12} strokeWidth={0.8} />
        ))}
      </>
    );
  }

  if (kind === "stone-stele") {
    const pad = 26;
    return (
      <>
        <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} fill="none" stroke={primary} strokeWidth={2.5} />
        <rect x={pad + 8} y={pad + 8} width={w - (pad + 8) * 2} height={h - (pad + 8) * 2} fill="none" stroke={secondary} strokeWidth={1} />
        {/* Stepped Angkorian corner notches */}
        {[
          [pad, pad],
          [w - pad - 24, pad],
          [pad, h - pad - 24],
          [w - pad - 24, h - pad - 24],
        ].map(([rx, ry], i) => (
          <rect key={i} x={rx} y={ry} width={24} height={24} fill="none" stroke={primary} strokeWidth={1.4} />
        ))}
        {/* Pediment triangle at top */}
        <path d={`M ${w / 2 - 52} ${pad + 8} L ${w / 2} ${pad - 12} L ${w / 2 + 52} ${pad + 8}`} fill="none" stroke={primary} strokeWidth={1.8} />
      </>
    );
  }

  if (kind === "kraing-border") {
    const pad = 26;
    return (
      <>
        <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} rx={2} fill="none" stroke={primary} strokeWidth={1.8} strokeOpacity={0.85} />
        <rect x={pad + 7} y={pad + 7} width={w - (pad + 7) * 2} height={h - (pad + 7) * 2} rx={1} fill="none" stroke={secondary} strokeWidth={0.8} strokeOpacity={0.55} />
        {/* Leporello accordion fold creases */}
        {[0.333, 0.666].map((f) => (
          <line key={f} x1={pad + 12} y1={h * f} x2={w - pad - 12} y2={h * f} stroke={primary} strokeOpacity={0.22} strokeWidth={1} strokeDasharray="6 5" />
        ))}
      </>
    );
  }

  return null;
}

/** Decorative Cambodian border, Kbach corners, and manuscript frame rendered crisply over the paper edge. */
export const PaperFrame = memo(function PaperFrame({ paper }: { paper: Paper }) {
  const style = getDocStyle(paper.style);
  if (style.frame === "none") return null;
  const { width, height } = paperPx(paper);
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {renderFrame(style.frame, width, height, style.borderColor, style.secondaryAccent, style.paperBg)}
    </svg>
  );
});
