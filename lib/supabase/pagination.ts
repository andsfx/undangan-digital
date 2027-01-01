interface QueryPage<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/**
 * Read every API page ordered by immutable id, filtering id > afterId.
 * The cursor comes from the rows received, even when the API caps pageSize.
 * Apply presentation ordering only after all pages have been collected.
 * A later failure discards partial results so totals never appear complete.
 */
export async function readAllRows<T extends { id: string }>(
  queryPage: (afterId: string | null, pageSize: number) => PromiseLike<QueryPage<T>>,
  pageSize = 500,
): Promise<QueryPage<T>> {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) {
    throw new RangeError("pageSize must be a positive safe integer");
  }

  const rows: T[] = [];
  let afterId: string | null = null;
  for (;;) {
    const result = await queryPage(afterId, pageSize);
    if (result.error) return { data: null, error: result.error };
    if (!result.data) {
      return { data: null, error: { message: "Respons daftar tidak valid." } };
    }
    if (result.data.length === 0) return { data: rows, error: null };
    for (const row of result.data) {
      if (typeof row.id !== "string" || (afterId !== null && row.id <= afterId)) {
        return { data: null, error: { message: "Urutan halaman daftar tidak valid." } };
      }
      afterId = row.id;
    }
    rows.push(...result.data);
  }
}
