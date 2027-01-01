const LANGUAGES = ['fr', 'en'];
export function normalizeProductTranslations(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const result = {};
  for (const language of LANGUAGES) {
    const row = source[language] && typeof source[language] === 'object' && !Array.isArray(source[language]) ? source[language] : {};
    const translation = {
      title: String(row.title || '').trim().slice(0, 180),
      description: String(row.description || '').trim().slice(0, 5000),
      category: String(row.category || '').trim().slice(0, 80)
    };
    if (Object.values(translation).some(Boolean)) result[language] = translation;
  }
  return result;
}
