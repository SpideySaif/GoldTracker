export function isValidHoldingDate(value) {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

export function parseHoldingDate(dateValue) {
  if (!dateValue) return null;

  if (dateValue instanceof Date) {
    return isValidHoldingDate(dateValue) ? dateValue : null;
  }

  if (typeof dateValue !== 'string') return null;

  const trimmed = dateValue.trim();
  let match = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

  if (match) {
    const [, day, month, year] = match;
    const parsed = new Date(Number(year), Number(month) - 1, Number(day));
    if (
      parsed.getFullYear() === Number(year) &&
      parsed.getMonth() === Number(month) - 1 &&
      parsed.getDate() === Number(day)
    ) {
      return parsed;
    }
    return null;
  }

  match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const [, year, month, day] = match;
    const parsed = new Date(Number(year), Number(month) - 1, Number(day));
    if (
      parsed.getFullYear() === Number(year) &&
      parsed.getMonth() === Number(month) - 1 &&
      parsed.getDate() === Number(day)
    ) {
      return parsed;
    }
    return null;
  }

  const fallback = new Date(trimmed);
  return isValidHoldingDate(fallback) ? fallback : null;
}

export function formatHoldingDate(dateValue) {
  const parsed = parseHoldingDate(dateValue);
  if (!parsed) return dateValue || '-';

  const day = `${parsed.getDate()}`.padStart(2, '0');
  const month = `${parsed.getMonth() + 1}`.padStart(2, '0');
  const year = parsed.getFullYear();

  return `${day}/${month}/${year}`;
}
