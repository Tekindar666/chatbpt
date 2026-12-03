import { describe, expect, it, vi } from "vitest";
import { TtlCache } from "./cache";

describe("TtlCache", () => {
  it("shares in-flight and cached values until they expire", async () => {
    let now = 0;
    const cache = new TtlCache(10, () => now);
    const load = vi.fn(async () => "value");

    await Promise.all([cache.get("k", 100, load), cache.get("k", 100, load)]);
    now = 99;
    await cache.get("k", 100, load);
    expect(load).toHaveBeenCalledTimes(1);

    now = 100;
    await cache.get("k", 100, load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not keep failures", async () => {
    const cache = new TtlCache();
    await expect(cache.get("k", 100, async () => { throw new Error("down"); })).rejects.toThrow();
    await expect(cache.get("k", 100, async () => "ok")).resolves.toBe("ok");
  });

  it("evicts the oldest entries beyond the size limit", async () => {
    const cache = new TtlCache(2);
    const load = vi.fn(async () => 1);
    await cache.get("a", 100, load);
    await cache.get("b", 100, load);
    await cache.get("c", 100, load);
    await cache.get("a", 100, load);
    expect(load).toHaveBeenCalledTimes(4);
  });
});
