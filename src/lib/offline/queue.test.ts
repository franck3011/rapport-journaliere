import { afterEach, beforeEach, expect, it } from "vitest";
import { adoptLegacyQueue, enqueueReport, getLegacyQueueCount, listQueued } from "./queue";

const values = new Map<string, string>();
const originalStorage = globalThis.localStorage;
const storageMock = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => values.set(key, value),
  removeItem: (key: string) => values.delete(key),
  clear: () => values.clear(),
  key: (index: number) => Array.from(values.keys())[index] ?? null,
  get length() {
    return values.size;
  },
} as Storage;

beforeEach(() => {
  values.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storageMock,
  });
});

afterEach(() => {
  if (originalStorage) {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: originalStorage,
    });
  } else {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

it("keeps offline reports isolated by account", () => {
  expect(enqueueReport("user-a", { report_date: "2026-11-30", title: "Rapport A" })).toBe(true);
  expect(listQueued("user-a")).toHaveLength(1);
  expect(listQueued("user-b")).toHaveLength(0);
});

it("requires explicit adoption for an old unowned queue", () => {
  localStorage.setItem(
    "dailybrief:offline-reports",
    JSON.stringify([
      {
        payload: { report_date: "2026-11-30", title: "Ancien rapport" },
        at: "2026-11-30T10:00:00Z",
      },
    ]),
  );

  expect(getLegacyQueueCount()).toBe(1);
  expect(listQueued("user-a")).toHaveLength(0);
  expect(adoptLegacyQueue("user-a")).toBe(1);
  expect(listQueued("user-a")).toHaveLength(1);
  expect(localStorage.getItem("dailybrief:offline-reports")).toBeNull();
});
