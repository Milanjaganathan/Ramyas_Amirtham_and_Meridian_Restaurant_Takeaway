// Display units only; keep actual cart/checkout item IDs and pricing unchanged.
export function variantNameLookup(groups) {
  const names = new Map();
  for (const group of groups || []) {
    if (group.enabled && Array.isArray(group.item_ids)) {
      for (const id of group.item_ids) names.set(String(id), group.name);
    }
  }
  return names;
}

export function menuVariantCards(items, groups) {
  if (!(groups || []).some(group => group.enabled && Array.isArray(group.item_ids))) return items.slice();
  const byId = new Map(items.map(item => [String(item.id), item]));
  const membership = new Map();
  for (const group of groups || []) {
    if (!group.enabled || !Array.isArray(group.item_ids)) continue;
    const members = [...new Set(group.item_ids.map(String))].map(id => byId.get(id)).filter(Boolean);
    if (members.length < 2 || members.some(item => membership.has(String(item.id)))) continue;
    const unit = {
      id: `variant-${group.item_ids[0]}`,
      name: group.name,
      variants: members,
      availability: members.some(i => i.availability === "AVAILABLE") ? "AVAILABLE" : members.some(i => i.availability === "SOLD_OUT") ? "SOLD_OUT" : "TEMP_UNAVAILABLE",
    };
    for (const item of members) membership.set(String(item.id), unit);
  }
  const result = [], emitted = new Set();
  for (const item of items) {
    const unit = membership.get(String(item.id));
    if (!unit) result.push(item);
    else if (!emitted.has(unit.id)) { result.push(unit); emitted.add(unit.id); }
  }
  return result;
}
