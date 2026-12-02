function parseDateParts(value) {
  if (typeof value !== 'string') return null;

  const trimmedValue = value.trim();
  const uiMatch = trimmedValue.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const isoMatch = trimmedValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (uiMatch) {
    return {
      day: Number.parseInt(uiMatch[1], 10),
      month: Number.parseInt(uiMatch[2], 10) - 1,
      year: Number.parseInt(uiMatch[3], 10),
    };
  }

  if (isoMatch) {
    return {
      year: Number.parseInt(isoMatch[1], 10),
      month: Number.parseInt(isoMatch[2], 10) - 1,
      day: Number.parseInt(isoMatch[3], 10),
    };
  }

  return null;
}

export function parseDateValue(value) {
  const parts = parseDateParts(value);
  if (!parts) return null;

  const parsedDate = new Date(parts.year, parts.month, parts.day);

  if (
    parsedDate.getFullYear() !== parts.year ||
    parsedDate.getMonth() !== parts.month ||
    parsedDate.getDate() !== parts.day
  ) {
    return null;
  }

  return parsedDate;
}

export function formatDateValue(value) {
  const parsedDate = value instanceof Date ? value : parseDateValue(value);
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) return '';

  const day = String(parsedDate.getDate()).padStart(2, '0');
  const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${parsedDate.getFullYear()}`;
}

export function toIsoDateValue(value) {
  const parsedDate = parseDateValue(value);
  if (!parsedDate) return '';

  const year = String(parsedDate.getFullYear()).padStart(4, '0');
  const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
  const day = String(parsedDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
