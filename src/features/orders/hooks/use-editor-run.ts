import { useState } from "react";

/**
 * A key for the order editor that changes when a new order is opened from another one ("Copy
 * order"): the page is the same route, so without it the editor kept the first order. Saving a
 * new order moves to its own address and keeps the editor as it is.
 */
export function useEditorRun(id: string): number {
  const [seen, setSeen] = useState({ id, run: 0 });
  if (seen.id === id) return seen.run;
  const next = { id, run: id === "new" ? seen.run + 1 : seen.run };
  setSeen(next);
  return next.run;
}
