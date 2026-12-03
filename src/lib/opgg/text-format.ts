type Value = string | number | boolean | null | Value[] | { [key: string]: Value };

const CLASS_HEADER = /^class (\w+): (.*)$/;

export function parseOpggText(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return JSON.parse(trimmed);

  const classes = new Map<string, string[]>();
  const body: string[] = [];
  for (const line of trimmed.split("\n")) {
    const header = line.match(CLASS_HEADER);
    if (header) classes.set(header[1], header[2].split(",").map((field) => field.trim()));
    else if (line.trim()) body.push(line);
  }
  return new Parser(body.join("\n"), classes).parseDocument();
}

class Parser {
  private index = 0;

  constructor(private readonly source: string, private readonly classes: Map<string, string[]>) {}

  parseDocument() {
    const value = this.parseValue();
    this.skipSpace();
    if (this.index !== this.source.length) this.fail("Unexpected trailing input");
    return value;
  }

  private parseValue(): Value {
    this.skipSpace();
    const char = this.source[this.index];
    if (char === "[") return this.parseList();
    if (char === "\"") return this.parseString();
    if (char === "-" || /\d/.test(char ?? "")) return this.parseNumber();
    const word = this.parseWord();
    if (word === "true") return true;
    if (word === "false") return false;
    if (word === "null" || word === "None") return null;
    return this.parseObject(word);
  }

  private parseObject(name: string): Value {
    const fields = this.classes.get(name);
    if (!fields) this.fail(`Unknown class ${name}`);
    this.expect("(");
    const values = this.parseItems(")");
    if (values.length !== fields.length) this.fail(`${name} expects ${fields.length} values`);
    return Object.fromEntries(fields.map((field, i) => [field, values[i]]));
  }

  private parseList(): Value[] {
    this.expect("[");
    return this.parseItems("]");
  }

  private parseItems(close: string): Value[] {
    const items: Value[] = [];
    this.skipSpace();
    if (this.source[this.index] === close) {
      this.index++;
      return items;
    }
    for (;;) {
      items.push(this.parseValue());
      this.skipSpace();
      const char = this.source[this.index++];
      if (char === close) return items;
      if (char !== ",") this.fail(`Expected , or ${close}`);
    }
  }

  private parseString(): string {
    const match = this.source.slice(this.index).match(/^"(?:[^"\\]|\\.)*"/);
    if (!match) this.fail("Unterminated string");
    this.index += match[0].length;
    return JSON.parse(match[0]);
  }

  private parseNumber(): number {
    const match = this.source.slice(this.index).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
    if (!match) this.fail("Invalid number");
    this.index += match[0].length;
    return Number(match[0]);
  }

  private parseWord(): string {
    const match = this.source.slice(this.index).match(/^\w+/);
    if (!match) this.fail("Expected a value");
    this.index += match[0].length;
    return match[0];
  }

  private expect(char: string) {
    this.skipSpace();
    if (this.source[this.index] !== char) this.fail(`Expected ${char}`);
    this.index++;
  }

  private skipSpace() {
    while (/\s/.test(this.source[this.index] ?? "")) this.index++;
  }

  private fail(message: string): never {
    throw new Error(`OP.GG text format: ${message} at ${this.index}`);
  }
}
