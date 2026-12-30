import { expect, it } from "vitest";
import type { ScanStore } from "../ports/scan-store";
import { copyScans } from "./copy-scans";

function keep(files: Record<string, string>) {
  const kept = new Map(
    Object.entries(files).map(([id, text]) => [id, Buffer.from(text)]),
  );
  const store: ScanStore = {
    save: async (id, file) => void kept.set(id, Buffer.from(file)),
    read: async (id) => kept.get(id) ?? null,
    delete: async (ids) => ids.forEach((id) => kept.delete(id)),
    list: async () => [...kept.keys()],
  };
  const read = () =>
    Object.fromEntries([...kept].map(([id, file]) => [id, file.toString()]));
  return { store, read };
}

it("copies what is missing, and replaces or deletes nothing (HOST-9)", async () => {
  const from = keep({ a: "soup", b: "bread", c: "cake" });
  const to = keep({ b: "bread as it was", z: "of someone else" });
  const reports: number[][] = [];
  const result = await copyScans(from.store, to.store, (...report) =>
    reports.push(report),
  );
  expect(result).toEqual({ copied: 2, alreadyThere: 1 });
  expect(to.read()).toEqual({
    a: "soup",
    b: "bread as it was",
    c: "cake",
    z: "of someone else",
  });
  expect(reports).toEqual([
    [1, 2],
    [2, 2],
  ]);
  expect(from.read()).toEqual({ a: "soup", b: "bread", c: "cake" });
});

it("continues where it stopped", async () => {
  const from = keep({ a: "soup", b: "bread" });
  const to = keep({});
  const { save } = to.store;
  to.store.save = async (id, file) => {
    if (id === "b") throw new Error("disk full");
    await save(id, file);
  };
  await expect(copyScans(from.store, to.store)).rejects.toThrow("disk full");
  to.store.save = save;
  expect(await copyScans(from.store, to.store)).toEqual({
    copied: 1,
    alreadyThere: 1,
  });
});

it("leaves out a scan that someone removes meanwhile", async () => {
  const from = keep({ a: "soup", b: "bread" });
  const to = keep({});
  const { list } = from.store;
  from.store.list = async () => [...(await list()), "gone"];
  expect(await copyScans(from.store, to.store)).toEqual({
    copied: 2,
    alreadyThere: 0,
  });
});
