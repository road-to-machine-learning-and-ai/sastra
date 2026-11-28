import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { preprocessLaTeX } from "../../lib/utils";
import { MarkdownContent } from "./MarkdownContent";
import { contentNeedsMath } from "./useMathPlugins";

afterEach(cleanup);

describe("contentNeedsMath", () => {
  it("detects math so KaTeX is only downloaded when needed", () => {
    expect(contentNeedsMath("Area is $\\pi r^2$")).toBe(true);
    expect(contentNeedsMath("```math\nx^2\n```")).toBe(true);
    expect(contentNeedsMath("Angkor Wat was built in the 12th century.")).toBe(false);
  });
});

describe("preprocessLaTeX", () => {
  it("turns \\( \\) and \\[ \\] into the $ delimiters remark-math understands", () => {
    expect(preprocessLaTeX("speed \\(v = d/t\\) here")).toBe("speed $v = d/t$ here");
    expect(preprocessLaTeX("\\[E = mc^2\\]")).toContain("$$\nE = mc^2\n$$");
  });

  it("never rewrites code blocks", () => {
    const code = "```python\nprint('\\(not math\\)')\n```";
    expect(preprocessLaTeX(code)).toBe(code);
  });
});

describe("MarkdownContent", () => {
  it("renders safe markdown images in chat", () => {
    const { container } = render(<MarkdownContent content="Before ![Galileo portrait](https://example.com/portrait.jpg) after" />);
    expect(container.querySelector("img")?.getAttribute("alt")).toBe("Galileo portrait");
    expect(container.textContent).toContain("Before");
    expect(container.textContent).toContain("after");
    expect(container.textContent).not.toContain("Open image");
  });

  it("rejects script URLs and raw HTML", () => {
    const { container } = render(<MarkdownContent content={'[bad](javascript:alert(1)) <script>alert(1)</script> ![bad](data:image/svg+xml;base64,PHN2Zy8+)'} />);
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(container.querySelector('img[src^="data:image/svg"]')).toBeNull();
  });

  it("renders markdown tables and code blocks", () => {
    const md = "| Province | Capital |\n| --- | --- |\n| Siem Reap | Siem Reap |\n\n```js\nconst a = 1;\n```";
    const { container } = render(<MarkdownContent content={md} />);
    expect(container.querySelector("table")).not.toBeNull();
    expect(screen.getByText("Province")).toBeTruthy();
    expect(container.textContent).toContain("const a = 1;");
  });

  it("typesets math once the lazily loaded KaTeX chunk arrives", async () => {
    const { container } = render(<MarkdownContent content={"Area: $\\pi r^2$"} />);
    await screen.findByText((_, el) => el?.classList.contains("katex") ?? false, undefined, { timeout: 5000 });
    expect(container.querySelector(".katex")).not.toBeNull();
  });
});
