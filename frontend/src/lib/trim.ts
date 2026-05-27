/** Recursively trims leading/trailing whitespace from every string in a value. Non-strings pass through unchanged. */
export function trimStrings<T>(value: T): T {
  if (typeof value === 'string') return value.trim() as T
  if (Array.isArray(value)) return value.map(trimStrings) as unknown as T
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, trimStrings(v)]),
    ) as T
  }
  return value
}
