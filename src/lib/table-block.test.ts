import { describe, it, expect } from "vitest";
import { parseDescription } from "./table-block";

const SAMPLE = `Le tableau ci-dessous résume l'état d'avancement des tâches liées à cette planification hebdomadaire.
| Indicateur | Valeur |
| :--- | :--- |
| Tâches ouvertes | 2 |
| Tâches en retard | 1 |
| Tâches terminées | 0 |`;

describe("parseDescription", () => {
  it("reconnaît un tableau markdown collé au paragraphe", () => {
    const blocks = parseDescription(SAMPLE);
    const table = blocks.find((b) => b.type === "table") as any;
    expect(table).toBeTruthy();
    expect(table.headers).toEqual(["Indicateur", "Valeur"]);
    expect(table.rows).toHaveLength(3);
  });

  it("reconnaît un tableau aux pipes non fermés", () => {
    const text = ["| A | B", "| --- | ---", "| 1 | 2"].join("\n");
    const blocks = parseDescription(text);
    expect(blocks.some((b) => b.type === "table")).toBe(true);
  });

  it("reconnaît un tableau avec espaces insécables", () => {
    const text = ["\u00a0| A | B |\u00a0", "| --- | --- |", "| 1 | 2 |"].join("\n");
    const blocks = parseDescription(text);
    expect(blocks.some((b) => b.type === "table")).toBe(true);
  });
});
