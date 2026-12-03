/** Groups repeated entries, e.g. two Health Potions, keeping first-seen order. */
export function stack<T extends { name: string }>(entries: T[]): { entry: T; count: number }[] {
  const groups = new Map<string, { entry: T; count: number }>();
  for (const entry of entries) {
    const group = groups.get(entry.name);
    if (group) group.count += 1;
    else groups.set(entry.name, { entry, count: 1 });
  }
  return [...groups.values()];
}
