import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setStore } from "@/lib/db";
import { LocalStore } from "@/lib/db/local";
import { buildSeed } from "@/lib/seed";

/** A fresh seeded local store in its own temp file, removed when the test run exits. */
export function freshStore(name: string) {
  const file = path.join(os.tmpdir(), `pulse-test-${name}-${process.pid}-${Date.now()}.json`);
  fs.rmSync(file, { force: true });
  const store = new LocalStore(file, () => buildSeed());
  setStore(store);
  process.once("exit", () => fs.rmSync(file, { force: true }));
  return { store, file };
}
