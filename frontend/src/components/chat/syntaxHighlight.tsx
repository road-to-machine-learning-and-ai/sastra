const TOKEN_REGEX = new RegExp(
  [
    "(#[^\\n]*|\\/\\/[^\\n]*)",
    "(f\"(?:\\\\.|[^\"\\\\])*\"|f'(?:\\\\.|[^'\\\\])*')",
    "(\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|`(?:\\\\.|[^`\\\\])*`)",
    "(@[a-zA-Z_]\\w*(?:\\.[a-zA-Z_]\\w*)*)",
    "(\\b(?:def|class|function|return|async|await|yield|lambda|const|let|var|import|from|export|default|type|interface|enum|extends|implements)\\b)",
    "(\\b(?:if|elif|else|for|while|try|except|finally|with|as|raise|throw|catch|break|continue|pass|case|switch|match|in|is|not|and|or)\\b)",
    "(\\b(?:True|False|true|false|None|null|undefined|NaN|Infinity)\\b)",
    "(\\b(?:print|input|len|range|enumerate|zip|map|filter|sum|min|max|sorted|reversed|abs|round|open|type|isinstance|int|float|str|bool|list|dict|set|tuple|console|log|warn|error|info|require|setTimeout|setInterval|fetch|JSON|Math)\\b)",
    "(\\b(?:pip|npm|npx|yarn|pnpm|bun|node|python|python3|git|docker|curl|wget|mkdir|cd|ls|cat|chmod|sudo|grep|find|bash|sh|uv)\\b)",
    "(\\b(?:SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|TABLE|JOIN|GROUP\\s+BY|ORDER\\s+BY)\\b)",
    "(?:\\$\\d+(?:\\.\\d+)?|\\b\\d+(?:\\.\\d+)?\\b)",
    "(?:\\+=|-=|\\*=|\\/=|%=|\\*\\*=|\\/\\/=|==|!=|<=|>=|=>|->|\\*\\*|\\/\\/|\\+|-|\\*|\\/|%|=|&|\\||\\^|~|<|>|!)",
    "([{}])",
    "([\\[\\]])",
    "([()])",
    "([,;:])",
  ].join("|"),
  "gi"
);

/** Real-Coding Platform Multi-Color Syntax Tokenizer (VS Code One Dark Pro / Tokyo Night inspired) */
export function highlightTokens(code: string, _language?: string) {
  const lines = code.split("\n");

  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();

    // Whole-line comment
    if (trimmed.startsWith("#") || trimmed.startsWith("//") || trimmed.startsWith("--") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
      return (
        <span key={lineIdx} className="text-[#8B949E] dark:text-[#94A3B8] italic block font-khmer">
          {line || " "}
        </span>
      );
    }

    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    // Reset lastIndex for regex exec loop
    TOKEN_REGEX.lastIndex = 0;

    while ((match = TOKEN_REGEX.exec(line)) !== null) {
      if (match.index > lastIndex) {
        const rawText = line.substring(lastIndex, match.index);
        parts.push(
          <span key={`txt-${lastIndex}`} className="text-[#E6EDF3]">
            {rawText}
          </span>
        );
      }

      const token = match[0];
      const key = `tok-${match.index}`;

      // 1. Comments
      if (token.startsWith("#") || token.startsWith("//")) {
        parts.push(
          <span key={key} className="text-[#8B949E] dark:text-[#94A3B8] italic font-khmer">
            {token}
          </span>
        );
      }
      // 2. Python f-strings
      else if (token.startsWith('f"') || token.startsWith("f'")) {
        const quote = token[1];
        const inner = token.slice(2, -1);
        const subParts: React.ReactNode[] = [];
        const exprRegex = /\{([^}]+)\}/g;
        let subLast = 0;
        let subMatch: RegExpExecArray | null;

        while ((subMatch = exprRegex.exec(inner)) !== null) {
          if (subMatch.index > subLast) {
            subParts.push(
              <span key={`f-str-${subLast}`} className="text-[#98C379]">
                {inner.substring(subLast, subMatch.index)}
              </span>
            );
          }
          subParts.push(
            <span key={`f-brc-open-${subMatch.index}`} className="text-[#56B6C2] font-bold">
              {"{"}
            </span>
          );
          subParts.push(
            <span key={`f-var-${subMatch.index}`} className="text-[#E6EDF3]">
              {subMatch[1]}
            </span>
          );
          subParts.push(
            <span key={`f-brc-close-${subMatch.index}`} className="text-[#56B6C2] font-bold">
              {"}"}
            </span>
          );
          subLast = exprRegex.lastIndex;
        }
        if (subLast < inner.length) {
          subParts.push(
            <span key={`f-str-${subLast}`} className="text-[#98C379]">
              {inner.substring(subLast)}
            </span>
          );
        }

        parts.push(
          <span key={key}>
            <span className="text-[#E06C75] font-bold">f</span>
            <span className="text-[#98C379]">{quote}</span>
            {subParts}
            <span className="text-[#98C379]">{quote}</span>
          </span>
        );
      }
      // 3. Regular strings & template literals
      else if (token.startsWith('"') || token.startsWith("'") || token.startsWith("`")) {
        parts.push(
          <span key={key} className="text-[#98C379] font-normal">
            {token}
          </span>
        );
      }
      // 4. Decorators (@app.post)
      else if (token.startsWith("@")) {
        parts.push(
          <span key={key} className="text-[#61AFEF] font-semibold">
            {token}
          </span>
        );
      }
      // 5. Numbers & Currency
      else if (/^(?:\$\d+(?:\.\d+)?|\d+(?:\.\d+)?)$/.test(token)) {
        parts.push(
          <span key={key} className="text-[#D19A66] font-semibold">
            {token}
          </span>
        );
      }
      // 6. CLI tools
      else if (/^(pip|npm|npx|yarn|pnpm|bun|node|python|python3|git|docker|curl|wget|mkdir|cd|ls|cat|chmod|sudo|grep|find|bash|sh|uv)$/i.test(token)) {
        parts.push(
          <span key={key} className="text-[#38BDF8] font-bold">
            {token}
          </span>
        );
      }
      // 7. Declaration keywords (def, class, const, return, async, etc.)
      else if (/^(def|class|function|return|async|await|yield|lambda|const|let|var|import|from|export|default|type|interface|enum|extends|implements)$/i.test(token)) {
        parts.push(
          <span key={key} className="text-[#C678DD] font-semibold">
            {token}
          </span>
        );
      }
      // 8. Control flow keywords (for, in, if, else, while, try, etc.)
      else if (/^(if|elif|else|for|while|try|except|finally|with|as|raise|throw|catch|break|continue|pass|case|switch|match|in|is|not|and|or)$/i.test(token)) {
        parts.push(
          <span key={key} className="text-[#E5C07B] font-bold">
            {token}
          </span>
        );
      }
      // 9. Constants & Booleans (True, False, None, null)
      else if (/^(True|False|true|false|None|null|undefined|NaN|Infinity)$/.test(token)) {
        parts.push(
          <span key={key} className="text-[#E06C75] font-semibold">
            {token}
          </span>
        );
      }
      // 10. Built-in functions (print, range, len, sum, etc.)
      else if (/^(print|input|len|range|enumerate|zip|map|filter|sum|min|max|sorted|reversed|abs|round|open|type|isinstance|int|float|str|bool|list|dict|set|tuple|console|log|warn|error|info|require|setTimeout|setInterval|fetch|JSON|Math)$/i.test(token)) {
        parts.push(
          <span key={key} className="text-[#61AFEF] font-semibold">
            {token}
          </span>
        );
      }
      // 11. SQL keywords
      else if (/^(SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|TABLE|JOIN|GROUP|ORDER|BY)$/i.test(token)) {
        parts.push(
          <span key={key} className="text-[#C678DD] font-bold">
            {token}
          </span>
        );
      }
      // 12. Multi-char and arithmetic/assignment operators (+=, =, ==, !=, etc.)
      else if (/^(?:\+=|-=|\*=|\/=|%=|\*\*=|==|!=|<=|>=|=>|->|\*\*|\+|-|\*|\/|%|=|&|\||\^|~|<|>|!)$/.test(token)) {
        parts.push(
          <span key={key} className="text-[#56B6C2] font-semibold">
            {token}
          </span>
        );
      }
      // 13. Curly braces {}
      else if (token === "{" || token === "}") {
        parts.push(
          <span key={key} className="text-[#56B6C2] font-bold">
            {token}
          </span>
        );
      }
      // 14. Square brackets []
      else if (token === "[" || token === "]") {
        parts.push(
          <span key={key} className="text-[#C678DD] font-bold">
            {token}
          </span>
        );
      }
      // 15. Parentheses ()
      else if (token === "(" || token === ")") {
        parts.push(
          <span key={key} className="text-[#E5C07B] font-bold">
            {token}
          </span>
        );
      }
      // 16. Punctuation (, ; :)
      else if (/^[,;:]$/.test(token)) {
        parts.push(
          <span key={key} className="text-[#94A3B8]">
            {token}
          </span>
        );
      }
      // 17. Fallback (Identifiers, variables, etc.)
      else {
        parts.push(
          <span key={key} className="text-[#E6EDF3]">
            {token}
          </span>
        );
      }

      lastIndex = TOKEN_REGEX.lastIndex;
    }

    if (lastIndex < line.length) {
      const remaining = line.substring(lastIndex);
      parts.push(
        <span key={`rem-${lastIndex}`} className="text-[#E6EDF3]">
          {remaining}
        </span>
      );
    }

    return (
      <span key={lineIdx} className="block">
        {parts.length > 0 ? parts : " "}
      </span>
    );
  });
}
