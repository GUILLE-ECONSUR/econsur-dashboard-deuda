'use client';
import { useMemo, useState } from 'react';
import raw from '../data/operaciones.json';
import POST from '../data/posteriores.json';
import BCRA from '../data/tenencia_bcra.json';
import { Chart, Table, fmt, Row } from './ui';
import type { Series } from '../lib/bcra';
import { calcular, Flujo, Supuestos } from '../lib/flujos';

const OPS = raw as Row[];
// Operaciones posteriores al corte de los Excel (RC 72/2026, A3 #14.885, aviso ByMA 29/12/2026)
const EXTRA: Row[] = (POST as Row[]).map(({ base, ...x }) => ({ ...OPS.find(o => o.especie === base), baja: null, vn_baja: null, ...x }));
const TABS = ['Dashboard general', 'Por instrumento', 'Por fecha', 'Tasas', 'Canjes', 'Vencimientos 2027-2028', 'Detalle'];
const uniq = (a: Row[], k: string) => [...new Set(a.map(o => o[k]))].sort();
const sum = (a: Row[], k: string) => a.reduce((s, o) => s + (o[k] ?? 0), 0);
const pond = (a: Row[], k: string, w = 've') => { const b = a.filter(o => o[k] != null && o[w]); const t = sum(b, w); return t ? b.reduce((s, o) => s + o[k] * o[w], 0) / t : null; };
const grupo = (a: Row[], f: (o: Row) => string) => a.reduce((m, o) => ((m[f(o)] ??= []).push(o), m), {} as Record<string, Row[]>);
/** Filas por x, con una columna apilada por cada categoría k */
const pivot = (a: Row[], x: (o: Row) => string, k: string, v = 've') =>
  Object.entries(grupo(a, x)).sort().map(([name, g]) => ({ name, ...Object.fromEntries(Object.entries(grupo(g, o => o[k])).map(([c, h]) => [c, Math.round(sum(h, v))])) }));
const ranking = (a: Row[], k: string, v = 've') => Object.entries(grupo(a, o => o[k])).map(([name, g]) => ({ name, Monto: Math.round(sum(g, v)) })).sort((p, q) => q.Monto - p.Monto);
const tramo = (d: number) => d <= 90 ? '1) hasta 90 d' : d <= 180 ? '2) 91-180 d' : d <= 365 ? '3) 181-365 d' : d <= 730 ? '4) 1-2 años' : '5) más de 2 años';
const tamanio = (o: Row) => { const [a, b] = o.unidad === '$' ? [100000, 1000000] : [100, 1000]; return o.ve < a ? `1) menos de ${fmt(a)}` : o.ve < b ? `2) ${fmt(a)} a ${fmt(b)}` : `3) ${fmt(b)} o más`; };
const resumen = (g: Row[]) => ({ Operaciones: g.length, 'Valor nominal': sum(g, 'vn'), 'Valor efectivo': sum(g, 've'), 'Plazo prom. (días)': pond(g, 'plazo'), 'TEM cupón %': pond(g, 'tem'), 'TEM implícita %': pond(g, 'tem_implicita') });
const detalle = (a: Row[]) => a.map(o => ({ Fecha: o.fecha, Operación: o.operacion, Segmento: o.segmento, Especie: o.especie, Instrumento: o.instrumento, Moneda: o.moneda, Tasa: o.tasa, Ajuste: o.ajuste, Vencimiento: o.vencimiento, 'Plazo (días)': o.plazo, 'VN (millones)': o.vn, 'VE (millones)': o.ve, 'Precio c/1000': o.precio, 'TEM implícita %': o.tem_implicita }));


function Select({ label, value, set, options }: { label: string; value: string; set: (v: string) => void; options: string[] }) {
  return <label>{label}<select value={value} onChange={e => set(e.target.value)}>{options.map(o => <option key={o}>{o}</option>)}</select></label>;
}

const COMP = ['capital', 'ajuste', 'interes'] as const;

export default function Dashboard({ series, hoy }: { series: Series; hoy: string }) {
  const [sup, setSup] = useState<Supuestos>({ infl: 0, deva: 0, tamar: null });
  const flujos = useMemo(() => calcular([...OPS, ...EXTRA], series, sup), [series, sup]);
  const [tab, setTab] = useState(0);
  const [otras, setOtras] = useState('Incluir');
  const [tenedor, setTenedor] = useState('Total');
  const [anio, setAnio] = useState('2026'), [unidad, setUnidad] = useState('$'), [seg, setSeg] = useState('Todos');
  const [inst, setInst] = useState('LECAP'), [fecha, setFecha] = useState(''), [q, setQ] = useState(''), [tipo, setTipo] = useState('Todas');

  const u = `millones de ${unidad}`;
  const base = OPS.filter(o => o.unidad === unidad && (anio === 'Todos' || String(o.anio) === anio));
  const prim = base.filter(o => o.operacion === 'Primaria' && (seg === 'Todos' || o.segmento === seg));
  const mes = (o: Row) => o.fecha.slice(0, 7), mes2 = mes;
  const serie = (title: string, k: string) => <Chart title={title} unit={u} data={pivot(prim, mes, k)} keys={uniq(prim, k)} />;
  const rank = (title: string, k: string) => <Chart title={title} unit={u} data={ranking(prim, k)} keys={['Monto']} horizontal />;

  const conv = base.filter(o => o.operacion === 'Conversión');
  const canjes = Object.entries(grupo(conv, o => o.fecha)).map(([f, g]) => ({ name: f, 'VN entregado': Math.round(sum(g, 'vn')), 'VN dado de baja': Math.round(sum(g, 'vn_baja')) }));
  const canjeChart = (k: string) => <Chart title={`Conversiones: ${k} por fecha`} unit={u} data={canjes} keys={[k]} />;

  // Vencimientos: flujos ajustados, en pesos o en US$ equivalentes (A3500 de cada fecha)
  const conv$ = (f: Flujo, v: number) => Math.round(unidad === '$' ? v : v / f.tc);
  const enUnidad = (f: Flujo) => ({ ...f, capital: conv$(f, f.capital), ajuste: conv$(f, f.ajuste), interes: conv$(f, f.interes), total: conv$(f, f.total) });
  const todos = (series.a3500.length || unidad === '$' ? flujos : []).map(enUnidad);
  const parteBCRA = (especie: string) => Math.min(1, (BCRA.find(b => b.especie === especie)?.vn ?? 0) / (sum(todos.filter(f => f.especie === especie), 'vn') || 1));
  const escalar = (f: Flujo) => { const p = parteBCRA(f.especie), k = tenedor.startsWith('Solo') ? p : 1 - p; return { ...f, vn: f.vn * k, capital: f.capital * k, ajuste: f.ajuste * k, interes: f.interes * k, total: f.total * k }; };
  const en2728 = todos.filter(f => /^202[78]/.test(f.fecha));
  const v2728 = tenedor === 'Total' ? en2728.filter(f => otras === 'Incluir' || f.baja || f.operacion !== 'Otra operación') : en2728.map(escalar).filter(f => f.total || f.vn);
  const prox = todos.filter(f => f.fecha > hoy);
  const periodo = (a: Row[], n: number) => Object.entries(grupo(a, f => f.fecha.slice(0, n))).sort();
  const bvn = (a: Row[]) => periodo(a, 7).map(([name, g]) => ({ name, Bruto: sum(g.filter(f => !f.baja), 'total'), 'Baja por conversión': -sum(g.filter(f => f.baja), 'total'), Neto: sum(g, 'total') }));
  const componentes = (g: Row[]) => ({ Capital: sum(g, 'capital'), 'Ajuste CER / TC': sum(g, 'ajuste'), Interés: sum(g, 'interes') });
  const pagos = (o: Row) => { const f = calcular([{ ...o, baja: null }], series, sup); return { 'Interés estimado (mill. $)': f.length ? Math.round(sum(f, 'interes')) : null, 'Pago total estimado (mill. $)': f.length ? Math.round(sum(f, 'total')) : null }; };

  const insts = uniq(prim, 'instrumento');
  const iSel = insts.includes(inst) ? inst : insts[0] ?? '';
  const deInst = prim.filter(o => o.instrumento === iSel);
  const fechas = uniq(base, 'fecha').reverse();
  const fSel = fechas.includes(fecha) ? fecha : fechas[0] ?? '';
  const deFecha = base.filter(o => o.fecha === fSel);
  const texto = q.toLowerCase();
  const hallados = OPS.filter(o => (tipo === 'Todas' || o.operacion === tipo) && Object.values(o).join(' ').toLowerCase().includes(texto));
  const tabla = (title: string, k: string, a = prim) => <Table title={title} rows={Object.entries(grupo(a, o => o[k])).sort().map(([n, g]) => ({ [k]: n, ...resumen(g) }))} />;

  return (
    <main>
      <div className="top"><h1>Colocaciones de deuda del Tesoro Nacional</h1>
        <p>Argentina, 01/01/2025 a 30/11/2026 · datos preliminares del MECON · cifras en millones</p></div>
      <nav>{TABS.map((t, i) => <button key={t} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>{t}</button>)}</nav>
      {tab < 6 && <div className="filtros">
        {tab < 5 && <Select label="Año" value={anio} set={setAnio} options={['2026', '2025', 'Todos']} />}
        <Select label={tab === 5 ? 'Expresado en' : 'Unidad'} value={unidad} set={setUnidad} options={['$', 'US$']} />
        {tab < 4 && tab !== 2 && <Select label="Segmento" value={seg} set={setSeg} options={['Todos', 'Mercado', 'Intra sector público']} />}
      </div>}
      <div className="grid">
        {series.error ? <p className="ancho nota">No se pudieron leer las series del BCRA ({series.error}). Los flujos se muestran sin ajuste CER, cambiario ni TAMAR.</p>
          : <p className="ancho">BCRA: CER {series.cer.at(-1)?.join(' = ')} · A3500 {series.a3500.at(-1)?.join(' = ')} · TAMAR {series.tamar.at(-1)?.join(' = ')}%</p>}
        {tab === 0 && <>
          <div className="kpis ancho">{[['Valor efectivo colocado', sum(prim, 've')], ['Valor nominal', sum(prim, 'vn')], ['Operaciones primarias', prim.length], ['Plazo promedio (días)', pond(prim, 'plazo')], ['VN entregado en conversiones', sum(conv, 'vn')]].map(([t, v]) => <div key={t as string}><span>{t}</span><b>{fmt(v)}</b></div>)}</div>
          {serie('Evolución mensual por instrumento', 'instrumento')}{serie('Evolución mensual por tipo de tasa', 'tasa')}
          {serie('Evolución mensual por ajuste de capital', 'ajuste')}{serie('Evolución mensual por moneda', 'moneda')}
          {rank('Monto por instrumento', 'instrumento')}<Chart title="Monto por fecha" unit={u} data={ranking(prim, 'fecha').sort((a, b) => a.name.localeCompare(b.name))} keys={['Monto']} />
          <Chart title="Monto por plazo" unit={u} data={ranking(prim.map(o => ({ ...o, t: tramo(o.plazo) })), 't').sort((a, b) => a.name.localeCompare(b.name))} keys={['Monto']} />
          <Chart title="Cantidad por tamaño de operación" unit="operaciones" data={Object.entries(grupo(prim, tamanio)).sort().map(([name, g]) => ({ name, Operaciones: g.length }))} keys={['Operaciones']} />
          <Chart title="Próximos vencimientos netos (capital, ajuste e interés)" unit={u} data={pivot(prox, mes, 'instrumento', 'total').slice(0, 18)} keys={uniq(prox, 'instrumento')} />
          {canjeChart('VN entregado')}
        </>}
        {tab === 1 && <>
          <div className="filtros ancho"><Select label="Instrumento" value={iSel} set={setInst} options={insts} /></div>
          <Chart title={`${iSel}: evolución mensual`} unit={u} data={pivot(deInst, mes, 'instrumento')} keys={[iSel]} />
          <Chart title={`${iSel}: monto por vencimiento`} unit={u} data={ranking(deInst, 'vencimiento').sort((a, b) => a.name.localeCompare(b.name))} keys={['Monto']} />
          {tabla('Resumen por instrumento', 'instrumento')}{tabla(`Especies de ${iSel}`, 'especie', deInst)}
          <Table title={`Operaciones de ${iSel}`} rows={detalle(deInst).map((d, i) => ({ ...d, ...pagos(deInst[i]) }))} />
        </>}
        {tab === 2 && <>
          <div className="filtros ancho"><Select label="Fecha" value={fSel} set={setFecha} options={fechas} /></div>
          <Chart title={`Colocado el ${fSel} (VE)`} unit={u} data={ranking(deFecha.filter(o => o.operacion === 'Primaria'), 'especie')} keys={['Monto']} horizontal />
          <Table title={`Operaciones del ${fSel}`} rows={detalle(deFecha)} />
          {tabla('Resumen por fecha (primarias)', 'fecha', base.filter(o => o.operacion === 'Primaria'))}
        </>}
        {tab === 3 && <>
          {rank('Monto por tipo de tasa', 'tasa')}{serie('Tasas: evolución mensual', 'tasa')}
          {['tem', 'tem_implicita'].map(k => <Chart key={k} title={k === 'tem' ? 'TEM de cupón, promedio ponderado' : 'TEM implícita al precio, promedio ponderado'} unit="% mensual" keys={['TEM']}
            data={Object.entries(grupo(prim.filter(o => o[k] != null), mes)).sort().map(([name, g]) => ({ name, TEM: +(pond(g, k) ?? 0).toFixed(2) }))} />)}
          {tabla('Condiciones por tipo de tasa', 'tasa')}{tabla('Condiciones por ajuste de capital', 'ajuste')}{tabla('Condiciones por moneda', 'moneda')}
        </>}
        {tab === 4 && <>
          {canjeChart('VN entregado')}{canjeChart('VN dado de baja')}
          <Table title="Resultado por fecha" rows={canjes.map(({ name, ...r }) => ({ Fecha: name, ...r }))} />
          <Table title="Instrumentos entregados y dados de baja" rows={conv.map(o => ({ Fecha: o.fecha, Entregado: o.especie, 'VN entregado': o.vn, 'Dado de baja': o.baja, 'VN baja': o.vn_baja }))} />
          <Table title="Posteriores al corte: A3, ByMA y boletín (millones)" rows={(POST as Row[]).map(o => ({ Fecha: o.fecha, Tipo: o.operacion, Especie: o.base, 'VN alta': o.vn, 'Dado de baja': o.baja ?? '', 'VN baja': o.vn_baja ?? 0 }))} />
          <Table title="Otras operaciones (no suman en colocaciones)" rows={detalle(base.filter(o => o.operacion === 'Otra operación'))} />
        </>}
        {tab === 5 && <>
          <div className="filtros ancho"><Select label="Tenedor" value={tenedor} set={setTenedor} options={['Total', 'Sin BCRA (estimado)', 'Solo BCRA (estimado)']} />{tenedor === 'Total' && <Select label="Otras operaciones (incluye canjes con el BCRA)" value={otras} set={setOtras} options={['Incluir', 'Excluir']} />}{([['infl', 'Inflación mensual %'], ['deva', 'Devaluación mensual %'], ['tamar', 'TAMAR TNA futura %']] as const).map(([k, l]) =>
            <label key={k}>{l}<input type="number" step="0.1" placeholder={k === 'tamar' ? 'última' : '0'} onChange={e => setSup({ ...sup, [k]: e.target.value === '' ? (k === 'tamar' ? null : 0) : Number(e.target.value) })} /></label>)}</div>
          <p className="ancho nota">Flujos estimados de operaciones desde 2025, netos de bajas por conversión. Con supuestos en cero, CER y tipo de cambio quedan en el último dato del BCRA. No incluye emisiones previas sin operaciones en el período, recompras ni cupones step-up o variables.</p>
          <div className="kpis ancho">{Object.entries({ ...componentes(v2728), 'Total neto 2027-2028': sum(v2728, 'total') }).map(([t, v]) => <div key={t}><span>{t} ({u})</span><b>{fmt(v)}</b></div>)}</div>
          <Chart title="Calendario neto 2027-2028 por componente" unit={u} data={periodo(v2728, 7).map(([name, g]) => ({ name, ...componentes(g) }))} keys={['Capital', 'Ajuste CER / TC', 'Interés']} />
          <Chart title="Bruto, bajas por conversión y neto" unit={u} data={bvn(v2728)} keys={['Bruto', 'Baja por conversión', 'Neto']} agrupado />
          <Chart title="Neto mensual por instrumento" unit={u} data={pivot(v2728, mes2, 'instrumento', 'total')} keys={uniq(v2728, 'instrumento')} />
          <Chart title="Composición por moneda de origen" unit={u} data={pivot(v2728, f => f.fecha.slice(0, 4), 'moneda', 'total')} keys={uniq(v2728, 'moneda')} />
          <Table title="Pagos por especie y fecha" rows={Object.entries(grupo(v2728, f => `${f.fecha}|${f.especie}`)).sort().map(([k, g]) => ({ Fecha: k.split('|')[0], Especie: k.split('|')[1], 'VN colocado': sum(g.filter(f => !f.baja), 'vn'), 'VN baja': -sum(g.filter(f => f.baja), 'vn'), ...componentes(g), 'Pago neto': sum(g, 'total') }))} />
          <Table title="Tenencia estimada del BCRA (VN, millones; supone que no vendió)" rows={BCRA.map(b => ({ Especie: b.especie, 'VN estimado': b.vn, Fuente: b.fuente }))} />
          <Table title="Resumen mensual" rows={bvn(v2728).map(({ name, ...x }) => ({ Mes: name, ...x }))} />
        </>}
        {tab === 6 && <>
          <div className="filtros ancho"><label>Buscar<input value={q} onChange={e => setQ(e.target.value)} placeholder="especie, fecha, tasa…" /></label>
            <Select label="Operación" value={tipo} set={setTipo} options={['Todas', 'Primaria', 'Conversión', 'Otra operación']} /></div>
          <Table title="Detalle de operaciones" rows={detalle(hallados).map((d, i) => ({ ...d, ...pagos(hallados[i]) }))} />
        </>}
      </div>
    </main>);
}
