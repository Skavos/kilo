/** Why this field cannot be saved like that. Stands right below it. */
export function FieldIssue({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-[0.9375rem] leading-snug">
      {text}
    </p>
  );
}
