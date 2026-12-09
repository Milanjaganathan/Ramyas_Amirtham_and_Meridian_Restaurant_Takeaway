// Presentation-only grouping: unassigned and disabled-group categories remain visible.
export function menuGroupNavigation(categories, groups, selectedName) {
  const byId = new Map(categories.map(c => [String(c.id), c]));
  const assigned = new Set();
  const active = [];
  for (const group of groups || []) {
    if (!group.enabled) continue;
    const members = [];
    for (const id of group.category_ids || []) {
      const key = String(id);
      if (byId.has(key) && !assigned.has(key)) {
        members.push(byId.get(key));
        assigned.add(key);
      }
    }
    if (members.length) active.push({ name: group.name, members });
  }
  const ungrouped = categories.filter(c => !assigned.has(String(c.id)));
  const selected = active.find(g => g.name === selectedName);
  return { active, categories: selected ? selected.members : categories, ungrouped, selected: selected?.name || null };
}
