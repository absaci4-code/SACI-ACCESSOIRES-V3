const cleanName = value => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);

export function normalizeCategoryCatalog(input, fallbackNames = []) {
  const map = new Map();
  for (const item of Array.isArray(input) ? input : []) {
    const name = cleanName(typeof item === 'string' ? item : item?.name);
    if (!name) continue;
    const key = name.toLocaleLowerCase('ar');
    const previous = map.get(key);
    map.set(key, { name, active: previous ? previous.active : (typeof item === 'object' ? item.active !== false : true) });
  }
  for (const value of Array.isArray(fallbackNames) ? fallbackNames : []) {
    const name = cleanName(value);
    if (!name) continue;
    const key = name.toLocaleLowerCase('ar');
    if (!map.has(key)) map.set(key, { name, active: true });
  }
  return [...map.values()];
}

export function setCategoryActive(categories, name, active) {
  const target = cleanName(name).toLocaleLowerCase('ar');
  let found = false;
  const next = normalizeCategoryCatalog(categories).map(item => {
    if (item.name.toLocaleLowerCase('ar') !== target) return item;
    found = true;
    return { ...item, active: Boolean(active) };
  });
  return found ? next : null;
}

export function removeUnusedCategory(categories, name, usageCount = 0) {
  if (Number(usageCount) > 0) return null;
  const target = cleanName(name).toLocaleLowerCase('ar');
  const rows = normalizeCategoryCatalog(categories);
  const next = rows.filter(item => item.name.toLocaleLowerCase('ar') !== target);
  return next.length === rows.length ? null : next;
}
