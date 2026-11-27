// Loaded on demand by useMathPlugins, so KaTeX (JS + CSS) stays out of the entry bundle.
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

export const mathPlugins = { remarkMath, rehypeKatex };

export type MathPlugins = typeof mathPlugins;
