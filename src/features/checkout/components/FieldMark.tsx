/** What is wrong with a field, under it. The field points here with `markProps`. */
export function FieldMark({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return (
    <p id={`${id}-problem`} className="mt-1 text-xs text-destructive">
      {message}
    </p>
  );
}

/** A marked field, for the eye and for a screen reader. */
export function markProps(id: string, message?: string | null) {
  return message
    ? { "aria-invalid": true as const, "aria-describedby": `${id}-problem` }
    : { "aria-invalid": undefined, "aria-describedby": undefined };
}
