export function normalizeOptionGroups(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 20).map(group => {
    const name = String(group?.name || '').trim().slice(0, 60);
    const values = Array.isArray(group?.values)
      ? group.values.map(value => String(value).trim().slice(0, 80)).filter(Boolean).slice(0, 50)
      : [];
    const dependsOn = String(group?.dependsOn || '').trim().slice(0, 60);
    const optionsByParent = {};
    if (group?.optionsByParent && typeof group.optionsByParent === 'object' && !Array.isArray(group.optionsByParent)) {
      for (const [parent, choices] of Object.entries(group.optionsByParent).slice(0, 50)) {
        const key = String(parent).trim().slice(0, 80);
        const list = Array.isArray(choices)
          ? choices.map(value => String(value).trim().slice(0, 80)).filter(Boolean).slice(0, 50)
          : [];
        if (key && list.length) optionsByParent[key] = [...new Set(list)];
      }
    }
    return {
      name,
      required: group?.required !== false,
      values: [...new Set(values)],
      ...(dependsOn ? { dependsOn, optionsByParent } : {})
    };
  }).filter(group => group.name && (group.values.length || Object.keys(group.optionsByParent || {}).length));
}

export function cleanProductOptions(optionGroups, submittedOptions, productTitle = 'المنتج') {
  const groups = Array.isArray(optionGroups) ? optionGroups : [];
  const submitted = submittedOptions && typeof submittedOptions === 'object' && !Array.isArray(submittedOptions)
    ? submittedOptions
    : {};
  const clean = {};
  for (const group of groups) {
    const value = String(submitted[group.name] || '').trim();
    if (group.required && !value) {
      throw Object.assign(new Error(`اختر ${group.name} للمنتج ${productTitle}`), { status: 400 });
    }
    const available = group.dependsOn
      ? (Array.isArray(group.optionsByParent?.[clean[group.dependsOn]]) ? group.optionsByParent[clean[group.dependsOn]] : [])
      : (Array.isArray(group.values) ? group.values : []);
    if (value && !available.includes(value)) {
      throw Object.assign(new Error(`الخيار ${group.name} غير متاح للاختيار السابق`), { status: 400 });
    }
    if (value) clean[group.name] = value;
  }
  if (Object.keys(submitted).some(key => !groups.some(group => group.name === key))) {
    throw Object.assign(new Error('خيارات منتج غير صالحة'), { status: 400 });
  }
  return clean;
}

export function cleanProductUnitOptions(optionGroups, submittedUnitOptions, expectedQuantity, productTitle = 'المنتج') {
  const expected = Number(expectedQuantity);
  if (!Array.isArray(submittedUnitOptions) || !Number.isSafeInteger(expected) || expected < 1 || submittedUnitOptions.length !== expected) {
    throw Object.assign(new Error('يجب تحديد موديل أو خيارات كل قطعة على حدة'), { status: 400 });
  }
  return submittedUnitOptions.map((options, index) => cleanProductOptions(optionGroups, options, `${productTitle} (القطعة ${index + 1})`));
}
