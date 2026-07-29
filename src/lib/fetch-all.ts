/**
 * Supabase/PostgREST caps every request at 1000 rows by default.
 * fetchAllRows pages through with .range() so admin screens see 100% of the data.
 */
export async function fetchAllRows<T = any>(
  makeQuery: (from: number, to: number) => any,
  opts: { pageSize?: number; maxRows?: number } = {}
): Promise<T[]> {
  const pageSize = opts.pageSize ?? 1000;
  const maxRows = opts.maxRows ?? 200000;
  const rows: T[] = [];
  let from = 0;

  while (from < maxRows) {
    const { data, error } = await makeQuery(from, from + pageSize - 1);
    if (error) throw error;
    const batch = (data || []) as T[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

/** Same as fetchAllRows but chunks an `.in()` filter list to avoid oversized URLs. */
export async function fetchAllRowsChunked<T = any>(
  ids: string[],
  makeQuery: (chunk: string[], from: number, to: number) => any,
  opts: { pageSize?: number; chunkSize?: number } = {}
): Promise<T[]> {
  const chunkSize = opts.chunkSize ?? 200;
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const part = await fetchAllRows<T>((from, to) => makeQuery(chunk, from, to), { pageSize: opts.pageSize });
    out.push(...part);
  }
  return out;
}
