'use client';
import { useState } from 'react';
import raw from '../data/operaciones.json';
import { Chart, Table, fmt, Row } from './ui';

const OPS = raw as Row[];
const TABS = ['Dashboard general', 'Por instrumento', 'Por fecha', 'Tasas', 'Canjes', 'Vencimientos 2027-2028', 'Detalle'];
const CORTE = '2026-11-30';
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

export default function Page() {
  const [tab, setTab] = useState(0);
  const [anio, setAnio] = useState('2026'), [unidad, setUnidad] = useState('$'), [seg, setSeg] = useState('Todos');
  const [inst, setInst] = useState('LECAP'), [fecha, setFecha] = useState(''), [q, setQ] = useState(''), [tipo, setTipo] = useState('Todas');

  const u = `millones de ${unidad}`;
  const base = OPS.filter(o => o.unidad === unidad && (anio === 'Todos' || String(o.anio) === anio));
  const prim = base.filter(o => o.operacion === 'Primaria' && (seg === 'Todos' || o.segmento === seg));
  const mes = (o: Row) => o.fecha.slice(0, 7);
  const serie = (title: string, k: string) => <Chart title={title} unit={u} data={pivot(prim, mes, k)} keys={uniq(prim, k)} />;
  const rank = (title: string, k: string) => <Chart title={title} unit={u} data={ranking(prim, k)} keys={['Monto']} horizontal />;

  const conv = base.filter(o => o.operacion === 'Conversión');
  const canjes = Object.entries(grupo(conv, o => o.fecha)).map(([f, g]) => ({ name: f, 'VN entregado': Math.round(sum(g, 'vn')), 'VN dado de baja': Math.round(sum(g, 'vn_baja')) }));
  const canjeChart = (k: string) => <Chart title={`Conversiones: ${k} por fecha`} unit={u} data={canjes} keys={[k]} />;

  // Vencimientos: VN original colocado desde 2025; no es el stock ni el pago final
  const venc = OPS.filter(o => o.unidad === unidad);
  const v2728 = venc.filter(o => /^202[78]/.test(o.vencimiento));
  const bajas = venc.filter(o => /^202[78]/.test(o.vto_baja ?? ''));
  const prox = venc.filter(o => o.vencimiento > CORTE);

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
        <Select label="Unidad" value={unidad} set={setUnidad} options={['$', 'US$']} />
        {tab < 4 && tab !== 2 && <Select label="Segmento" value={seg} set={setSeg} options={['Todos', 'Mercado', 'Intra sector público']} />}
      </div>}
      <div className="grid">
        {tab === 0 && <>
          <div className="kpis ancho">{[['Valor efectivo colocado', sum(prim, 've')], ['Valor nominal', sum(prim, 'vn')], ['Operaciones primarias', prim.length], ['Plazo promedio (días)', pond(prim, 'plazo')], ['VN entregado en conversiones', sum(conv, 'vn')]].map(([t, v]) => <div key={t as string}><span>{t}</span><b>{fmt(v)}</b></div>)}</div>
          {serie('Evolución mensual por instrumento', 'instrumento')}{serie('Evolución mensual por tipo de tasa', 'tasa')}
          {serie('Evolución mensual por ajuste de capital', 'ajuste')}{serie('Evolución mensual por moneda', 'moneda')}
          {rank('Monto por instrumento', 'instrumento')}<Chart title="Monto por fecha" unit={u} data={ranking(prim, 'fecha').sort((a, b) => a.name.localeCompare(b.name))} keys={['Monto']} />
          <Chart title="Monto por plazo" unit={u} data={ranking(prim.map(o => ({ ...o, t: tramo(o.plazo) })), 't').sort((a, b) => a.name.localeCompare(b.name))} keys={['Monto']} />
          <Chart title="Cantidad por tamaño de operación" unit="operaciones" data={Object.entries(grupo(prim, tamanio)).sort().map(([name, g]) => ({ name, Operaciones: g.length }))} keys={['Operaciones']} />
          <Chart title="Próximos vencimientos (VN colocado)" unit={u} data={pivot(prox, mes, 'instrumento', 'vn').slice(0, 18)} keys={uniq(prox, 'instrumento')} />
          {canjeChart('VN entregado')}
        </>}
        {tab === 1 && <>
          <div className="filtros ancho"><Select label="Instrumento" value={iSel} set={setInst} options={insts} /></div>
          <Chart title={`${iSel}: evolución mensual`} unit={u} data={pivot(deInst, mes, 'instrumento')} keys={[iSel]} />
          <Chart title={`${iSel}: monto por vencimiento`} unit={u} data={ranking(deInst, 'vencimiento').sort((a, b) => a.name.localeCompare(b.name))} keys={['Monto']} />
          {tabla('Resumen por instrumento', 'instrumento')}{tabla(`Especies de ${iSel}`, 'especie', deInst)}
          <Table title={`Operaciones de ${iSel}`} rows={detalle(deInst)} />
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
          <Table title="Otras operaciones (no suman en colocaciones)" rows={detalle(base.filter(o => o.operacion === 'Otra operación'))} />
        </>}
        {tab === 5 && <>
          <p className="ancho nota">VN original de operaciones desde 2025. No es el stock en circulación ni el pago al vencimiento: no incluye emisiones previas, recompras, capitalización ni ajuste CER o cambiario. Bajas por conversión de estas fechas: {fmt(sum(bajas, 'vn_baja'))} millones de {unidad} (no restadas en los gráficos).</p>
          <Chart title="Calendario mensual 2027-2028" unit={u} data={pivot(v2728, o => o.vencimiento.slice(0, 7), 'instrumento', 'vn')} keys={uniq(v2728, 'instrumento')} />
          <Chart title="Composición por moneda" unit={u} data={pivot(v2728, o => o.vencimiento.slice(0, 4), 'moneda', 'vn')} keys={uniq(v2728, 'moneda')} />
          <Chart title="Vencimientos por tipo de operación" unit={u} data={pivot(v2728, o => o.vencimiento.slice(0, 4), 'operacion', 'vn')} keys={uniq(v2728, 'operacion')} />
          <Table title="Vencimientos por especie" rows={Object.entries(grupo(v2728, o => `${o.vencimiento}|${o.especie}`)).sort().map(([k, g]) => ({ Vencimiento: k.split('|')[0], Especie: k.split('|')[1], Instrumento: g[0].instrumento, Moneda: g[0].moneda, 'VN colocado': sum(g, 'vn'), 'VN baja': sum(bajas.filter(o => o.baja === g[0].especie), 'vn_baja') }))} />
        </>}
        {tab === 6 && <>
          <div className="filtros ancho"><label>Buscar<input value={q} onChange={e => setQ(e.target.value)} placeholder="especie, fecha, tasa…" /></label>
            <Select label="Operación" value={tipo} set={setTipo} options={['Todas', 'Primaria', 'Conversión', 'Otra operación']} /></div>
          <Table title="Detalle de operaciones" rows={detalle(hallados)} />
        </>}
      </div>
    </main>);
}
