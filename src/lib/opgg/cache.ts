type Entry = { expires: number; value: Promise<unknown> };

export class TtlCache {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly maxEntries = 2000, private readonly now = () => Date.now()) {}

  get<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const cached = this.entries.get(key);
    if (cached && cached.expires > this.now()) return cached.value as Promise<T>;

    const value = load();
    this.entries.set(key, { expires: this.now() + ttlMs, value });
    value.catch(() => {
      if (this.entries.get(key)?.value === value) this.entries.delete(key);
    });
    while (this.entries.size > this.maxEntries) {
      this.entries.delete(this.entries.keys().next().value!);
    }
    return value;
  }
}
