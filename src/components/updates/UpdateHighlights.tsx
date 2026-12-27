export function UpdateHighlights({ items }: { items: string[] }) {
  if (items.length === 0) return null;

  return (
    <ul role="list" className="space-y-3 border-y border-border py-4">
      {items.map((item, index) => (
        <li key={index} className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-[0.63em] size-1.5 shrink-0 rotate-45 border border-current"
          />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}
