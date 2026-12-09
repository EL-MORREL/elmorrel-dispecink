export const manualCosts = entry => entry.kind === 'invoice' && Array.isArray(entry.manual_costs) ? entry.manual_costs : [];
export const manualCostTotal = entry => manualCosts(entry).reduce((sum, item) => sum + Number(item.amount || 0), 0);
export function validateManualCosts(items) {
  if (items.length > 50) throw Error('Nejvýše 50 ručních nákladů.');
  for (const item of items) {
    if (!item.category || item.category === 'unclassified') throw Error('U ručního nákladu určete kategorii.');
    if (!item.name.trim()) throw Error('U ručního nákladu vyplňte popis.');
    if (!Number.isFinite(item.amount) || item.amount <= 0 || item.amount > 1000000000) throw Error('Ruční náklad musí být kladná částka do 1 miliardy Kč.');
  }
  return items;
}

