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

describe("HTML the AI writes", () => {
  // The answer from the report: a table whose cells hold <br> and an HTML list.
  const TABLE = [
    "| ប្រភេទលិខិតបទដ្ឋាន | អ្នកមានសិទ្ធិអំណាចចេញ | តួនាទី និងវិសាលភាពនៃការប្រើប្រាស់ |",
    "| --- | --- | --- |",
    "| **ព្រះរាជក្រឹត្យ**<br>*(Royal Decree)* | ព្រះមហាក្សត្រ | <ul><li>ប្រើប្រាស់សម្រាប់សម្រេចកិច្ចការសំខាន់ៗ។</li><li>ការប្រកាសឱ្យប្រើច្បាប់។</li></ul> |",
  ].join("\n");

  it("shows line breaks and lists in table cells instead of tags", () => {
    const { container } = render(<MarkdownContent content={TABLE} />);
    expect(container.textContent).not.toMatch(/<\/?(br|ul|li)>/);
    const [type, , role] = [...container.querySelectorAll("tbody td")];
    expect(type.querySelector("br")).toBeTruthy();
    expect(type.querySelector("strong")?.textContent).toBe("ព្រះរាជក្រឹត្យ");
    expect(type.querySelector("em")?.textContent).toBe("(Royal Decree)");
    expect(role.textContent!.replace(/\n/g, "")).toBe("• ប្រើប្រាស់សម្រាប់សម្រេចកិច្ចការសំខាន់ៗ។• ការប្រកាសឱ្យប្រើច្បាប់។");
    expect(role.querySelectorAll("br")).toHaveLength(1); // one item per line
  });

  it("turns bold and italic tags into formatting", () => {
    const { container } = render(<MarkdownContent content="This is <b>important</b> and <i>quiet</i>." />);
    expect(container.querySelector("strong")?.textContent).toBe("important");
    expect(container.querySelector("em")?.textContent).toBe("quiet");
    expect(container.textContent).toBe("This is important and quiet.");
  });

  it("never runs or shows script, and drops unknown tags but keeps their text", () => {
    const { container } = render(<MarkdownContent content={'Hello <span style="color:red">there</span> <script>alert(1)</script>world\n\n<div onclick="x()"><p>Block <u>text</u></p></div>'} />);
    expect(container.querySelector("script, span, div[onclick], u")).toBeNull();
    expect(container.textContent).not.toContain("alert");
    expect(container.textContent).toContain("Hello there world");
    expect(container.textContent).toContain("Block text");
  });

  it("leaves HTML in code alone", () => {
    const { container } = render(<MarkdownContent content={"Use `<br>` for a break.\n\n```html\n<ul><li>a</li></ul>\n```"} />);
    expect(container.querySelector("code")?.textContent).toBe("<br>");
    expect(container.textContent).toContain("<ul><li>a</li></ul>");
  });
});
