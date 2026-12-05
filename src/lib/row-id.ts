/**
 * Whether an id names a row in the database. A new order in the editor is "new" (older drafts
 * "draft_…") until it is saved, and asking the database about it failed with a 400 on every
 * key press ("invalid input syntax for type uuid"): a reader asks nothing for such an id.
 */
export function isRowId(id: string | null | undefined): id is string {
  return typeof id === "string" && id !== "" && id !== "new" && !id.startsWith("draft_");
}
