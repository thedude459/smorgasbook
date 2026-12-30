import { randomBytes, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { ScanStore } from "../../src/core/ports/scan-store";

const bytes = (text: string) => new TextEncoder().encode(text);

/**
 * What every place for scans must do (HOST-3, HOST-5).
 *
 * @param open - opens the same place each time it is called
 */
export function describeScanStore(
  name: string,
  open: () => Promise<ScanStore>,
): void {
  describe(`${name} scan store`, () => {
    let store: ScanStore;

    beforeAll(async () => {
      store = await open();
    });

    it("gives back exactly what was saved, also when opened again", async () => {
      // As large as a page can be, with every kind of byte
      const file = new Uint8Array(randomBytes(4_000_000));
      const id = randomUUID();
      await store.save(id, file);
      const found = await (await open()).read(id);
      expect(Buffer.compare(found!, file)).toBe(0);
    });

    it("replaces a file saved under the same id", async () => {
      const id = randomUUID();
      await store.save(id, bytes("the first, longer one"));
      await store.save(id, bytes("second"));
      expect(await store.read(id)).toEqual(bytes("second"));
    });

    it("finds nothing under an unknown id", async () => {
      expect(await store.read(randomUUID())).toBeNull();
    });

    it("deletes only the files it is told to, and does not mind repeats", async () => {
      const [first, second, other] = [randomUUID(), randomUUID(), randomUUID()];
      for (const id of [first, second, other]) await store.save(id, bytes(id));
      await store.delete([first, second, randomUUID()]);
      await store.delete([first]);
      await store.delete([]);
      expect(await store.read(first)).toBeNull();
      expect(await store.read(second)).toBeNull();
      expect(await store.read(other)).toEqual(bytes(other));
    });

    it("lists every file it has, and none that was deleted", async () => {
      const ids = Array.from({ length: 5 }, () => randomUUID());
      for (const id of ids) await store.save(id, bytes(id));
      await store.delete(ids.splice(0, 1));
      const listed = await store.list();
      expect(listed).toEqual(expect.arrayContaining(ids));
      expect(new Set(listed).size).toBe(listed.length);
      for (const id of listed) expect(await store.read(id)).not.toBeNull();
    });

    it.each(["", "../x", "a/b", `${randomUUID()}/..`, "%2e%2e", "name.jpg"])(
      "refuses the id %j, which could lead elsewhere",
      async (id) => {
        await expect(store.save(id, bytes("x"))).rejects.toThrow(/scan's id/);
        await expect(store.read(id)).rejects.toThrow(/scan's id/);
        await expect(store.delete([randomUUID(), id])).rejects.toThrow(
          /scan's id/,
        );
      },
    );
  });
}
