import { useEffect, useState } from "react";
import type { MathPlugins } from "./mathPlugins";

// remark-math only reacts to `$` delimiters (preprocessLaTeX rewrites \( \) and \[ \] into them)
// and rehype-katex additionally renders ```math fences. Markdown containing neither renders
// identically with or without the plugins, so KaTeX is only fetched once a message needs it.
// Over-matching (e.g. "```mathematica") is harmless: it just loads KaTeX a little earlier.
const MATH_SYNTAX = /\$|(?:`{3,}|~{3,})[ \t]*math/;

export function contentNeedsMath(content: string): boolean {
  return MATH_SYNTAX.test(content);
}

let loaded: MathPlugins | null = null;
let loading: Promise<MathPlugins> | null = null;

function loadMathPlugins(): Promise<MathPlugins> {
  if (!loading) {
    loading = import("./mathPlugins").then(
      (m) => {
        loaded = m.mathPlugins;
        return loaded;
      },
      (err: unknown) => {
        loading = null; // let a later mount retry after a network failure
        throw err;
      },
    );
  }
  return loading;
}

/**
 * Returns the KaTeX plugins once they are available (null before that) and starts loading
 * them when `needed`. After the first load every renderer gets them synchronously.
 */
export function useMathPlugins(needed: boolean): MathPlugins | null {
  const [plugins, setPlugins] = useState<MathPlugins | null>(loaded);

  useEffect(() => {
    if (!needed || plugins) return;
    let active = true;
    loadMathPlugins()
      .then((p) => {
        if (active) setPlugins(p);
      })
      .catch(() => {
        // Chunk failed to load: keep rendering the markdown without math typesetting.
      });
    return () => {
      active = false;
    };
  }, [needed, plugins]);

  return plugins ?? loaded;
}
