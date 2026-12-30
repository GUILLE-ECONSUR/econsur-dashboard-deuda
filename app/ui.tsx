'use client';
import { useRef, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export const COLORS = ['#257de0','#f47230','#00b894','#f2a600','#ee7fac','#008a17','#8e5bd6','#c0392b','#17a2b8','#7f8c8d','#b8860b','#2c3e50'];
const FUENTE = 'Fuente: EconSur en base a MECON';
export type Row = Record<string, any>;
export const fmt = (v: any, d = 0) => typeof v === 'number' ? v.toLocaleString('es-AR', { maximumFractionDigits: d }) : v ?? '—';

function bajar(nombre: string, url: string) {
  const a = document.createElement('a'); a.href = url; a.download = nombre; a.click();
}
export function csv(nombre: string, rows: Row[]) {
  if (!rows.length) return;
  const k = Object.keys(rows[0]);
  const esc = (v: any) => `"${String(typeof v === 'number' ? String(v).replace('.', ',') : v ?? '').replace(/"/g, '""')}"`;
  const txt = [k, ...rows.map(r => k.map(c => r[c]))].map(f => f.map(esc).join(';')).join('\n');
  bajar(`${nombre}.csv`, URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/csv' })));
}

export function Chart({ title, data, keys, x = 'name', horizontal = false, unit, agrupado = false }: { title: string; data: Row[]; keys: string[]; x?: string; horizontal?: boolean; unit: string; agrupado?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const png = () => {
    const svg = ref.current?.querySelector('svg.recharts-surface'); if (!svg) return;
    const { width: w, height: h } = svg.getBoundingClientRect();
    const copia = svg.cloneNode(true) as SVGElement;
    copia.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copia.setAttribute('font-family', 'Arial');
    const img = new Image();
    img.onload = () => {
      const filas = Math.ceil(keys.length / 3), alto = h + 70 + filas * 18;
      const c = document.createElement('canvas'); c.width = w * 3; c.height = alto * 3;
      const g = c.getContext('2d')!; g.scale(3, 3); g.fillStyle = '#fff'; g.fillRect(0, 0, w, alto);
      g.fillStyle = '#000'; g.font = 'bold 14px Arial'; g.fillText(`${title} (${unit})`, 8, 20);
      g.drawImage(img, 0, 30, w, h); g.font = '11px Arial';
      if (keys.length > 1) keys.forEach((k, i) => {
        const px = 8 + (i % 3) * (w / 3), py = h + 42 + Math.floor(i / 3) * 18;
        g.fillStyle = COLORS[i % COLORS.length]; g.fillRect(px, py - 9, 10, 10); g.fillStyle = '#000'; g.fillText(k, px + 14, py);
      });
      g.fillStyle = '#555'; g.fillText(FUENTE, 8, alto - 10);
      bajar(`${title}.png`, c.toDataURL('image/png'));
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copia));
  };
  const cat = <XAxis key="x" {...(horizontal ? { type: 'number' as const, tickFormatter: (v: number) => fmt(v) } : { dataKey: x })} fontSize={11} />;
  return (
    <section className="card">
      <header><h3>{title} <small>{unit}</small></h3>
        <span><button onClick={png}>PNG</button><button onClick={() => csv(title, data)}>CSV</button></span></header>
      {!data.length ? <p>Sin datos para esta selección.</p> : <div ref={ref}>
        <ResponsiveContainer width="100%" height={horizontal ? Math.max(220, data.length * 30) : 300}>
          <BarChart stackOffset="sign" data={data} layout={horizontal ? 'vertical' : 'horizontal'}>
            <CartesianGrid stroke="#d9d9d9" />
            {cat}
            <YAxis {...(horizontal ? { type: 'category' as const, dataKey: x, width: 140 } : { width: 80, tickFormatter: (v: number) => fmt(v) })} fontSize={11} />
            <Tooltip formatter={(v: any) => fmt(v, 2)} />
            {keys.map((k, i) => <Bar key={k} dataKey={k} stackId={agrupado ? undefined : 'a'} fill={COLORS[i % COLORS.length]} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer></div>}
      {keys.length > 1 && <div className="leyenda">{keys.map((k, i) => <span key={k}><i style={{ background: COLORS[i % COLORS.length] }} />{k}</span>)}</div>}
      <footer>{FUENTE}</footer>
    </section>);
}

export function Table({ title, rows }: { title: string; rows: Row[] }) {
  const [pag, setPag] = useState(0);
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const n = Math.max(1, Math.ceil(rows.length / 25)), p = Math.min(pag, n - 1);
  return (
    <section className="card ancho">
      <header><h3>{title} <small>{rows.length} filas</small></h3><button onClick={() => csv(title, rows)}>CSV</button></header>
      <div className="scroll"><table><thead><tr>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{rows.slice(p * 25, p * 25 + 25).map((r, i) => <tr key={i}>{cols.map(c => <td key={c} className={typeof r[c] === 'number' ? 'n' : ''}>{fmt(r[c], 2)}</td>)}</tr>)}</tbody></table></div>
      {n > 1 && <footer><button disabled={!p} onClick={() => setPag(p - 1)}>Anterior</button> {p + 1} / {n} <button disabled={p === n - 1} onClick={() => setPag(p + 1)}>Siguiente</button></footer>}
    </section>);
}
