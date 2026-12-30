export type Serie = [string, number][];
export type Series = { cer: Serie; a3500: Serie; tamar: Serie; error: string };

async function serie(id: number): Promise<Serie> {
  const r = await fetch(`https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/${id}?desde=2020-01-01&limit=3000`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`BCRA ${id}: HTTP ${r.status}`);
  const res = (await r.json()).results;
  const filas: any[] = res?.[0]?.detalle ?? res ?? [];
  if (!filas.length) throw new Error(`BCRA ${id}: sin datos`);
  return filas.map(f => [String(f.fecha).slice(0, 10), Number(f.valor)] as [string, number]).sort((a, b) => a[0].localeCompare(b[0]));
}

export async function seriesBCRA(): Promise<Series> {
  try {
    const [cer, a3500, tamar] = await Promise.all([serie(30), serie(5), serie(44)]);
    return { cer, a3500, tamar, error: '' };
  } catch (e: any) {
    return { cer: [], a3500: [], tamar: [], error: `${e.message}. ${e.cause?.code ?? ''}` };
  }
}
