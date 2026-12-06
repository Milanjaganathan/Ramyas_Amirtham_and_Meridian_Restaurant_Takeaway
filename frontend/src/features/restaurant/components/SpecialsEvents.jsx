export default function SpecialsEvents({
  restaurantSlug,
  entries = [],
}) {
  if (
    !["amirtham", "meridian"].includes(restaurantSlug) ||
    !Array.isArray(entries)
  ) {
    return null;
  }

  const activeEntries = entries.filter(
    (entry) =>
      entry?.restaurantSlug === restaurantSlug &&
      entry.active === true &&
      ["special", "event"].includes(entry.kind) &&
      ["string", "number"].includes(typeof entry.id) &&
      typeof entry.title === "string" &&
      entry.title.trim()
  );

  if (activeEntries.length === 0) {
    return null;
  }

  return (
    <section aria-label="Specials and events">
      <h2>Specials &amp; Events</h2>

      {activeEntries.map((entry) => (
        <article key={entry.id}>
          <small>
            {entry.kind === "event" ? "Event" : "Special"}
          </small>

          <h3>{entry.title}</h3>

          {typeof entry.description === "string" &&
            entry.description.trim() && (
              <p>{entry.description}</p>
            )}
        </article>
      ))}
    </section>
  );
}