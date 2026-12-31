import type { Serie, Series } from './bcra';
type Op = Record<string, any>;
export type Supuestos = { infl: number; deva: number; tamar: number | null };
export type Flujo = { fecha: string; especie: string; instrumento: string; moneda: string; baja: boolean; operacion: string; vn: number; capital: number; ajuste: number; interes: number; total: number; tc: number };

const ms = 864e5;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dias = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / ms;
/** último índice con fecha <= f */
const pos = (s: Serie, f: string) => { let a = 0, b = s.length; while (a < b) { const m = (a + b) >> 1; if (s[m][0] <= f) a = m + 1; else b = m; } return a - 1; };
/** n días hábiles antes (lunes a viernes; no considera feriados) */
const habiles = (f: string, n: number) => { const d = new Date(f); while (n) { d.setUTCDate(d.getUTCDate() - 1); if (d.getUTCDay() % 6) n--; } return iso(d); };
/** valor a la fecha; si es posterior al último dato, proyecta con tasa mensual */
function valor(s: Serie, f: string, mensual: number) {
  if (!s.length) return 1;
  const [uf, uv] = s[s.length - 1];
  return f > uf ? uv * (1 + mensual / 100) ** (dias(uf, f) / 30.4375) : s[Math.max(0, pos(s, f))][1];
}
const d30 = (a: string, b: string) => { const [y, m, d] = a.split('-').map(Number), [Y, M, D] = b.split('-').map(Number); return (Y - y) * 360 + (M - m) * 30 + Math.min(D, 30) - Math.min(d, 30); };
const numero = (s?: string) => s ? Number(s.replace(',', '.')) : 0;

function temTamar(s: Series, o: Op, p: Supuestos) {
  if (!s.tamar.length) return 0;
  const a = habiles(o.emision, 10), b = habiles(o.vencimiento, 10), [ult, v] = s.tamar[s.tamar.length - 1];
  const conocidos = s.tamar.filter(([f]) => f >= a && f <= b).map(x => x[1]);
  const futuros = Math.max(0, Math.round(dias(a > ult ? a : ult, b) * 5 / 7));
  const n = conocidos.length + futuros;
  const tna = (n ? (conocidos.reduce((x, y) => x + y, 0) + futuros * (p.tamar ?? v)) / n : v) + numero(o.especie.match(/TAMAR\s*\+?\s*(\d+(?:,\d+)?)/)?.[1]);
  return (1 + tna / 100 * 32 / 365) ** (365 / 32 / 12) - 1;
}

/** Flujos de una operación (vn en millones). signo -1 = baja por conversión */
function flujos(o: Op, vn: number, signo: 1 | -1, s: Series, p: Supuestos): Flujo[] {
  const e = o.especie.toUpperCase(), vto = o.vencimiento;
  const tc = (f: string) => valor(s.a3500, f, p.deva);
  const linked = o.ajuste === 'Dólar linked', dura = o.ajuste === 'Dólar';
  const tcBase = tc(habiles(o.emision, 3)), tcVto = tc(habiles(vto, 3));
  const base = vn * signo * (linked ? tcBase : dura ? tcVto : 1);
  const meses = d30(o.emision, vto) / 30;
  const rLinked = tcVto / tcBase;
  const rCer = valor(s.cer, habiles(vto, 10), p.infl) / valor(s.cer, habiles(o.emision, 10), p.infl);
  let ka = 1, ki = 1; // factor de ajuste e interés
  if (linked) ka = rLinked;
  else if (o.tasa === 'Dual') {
    const fTamar = (1 + temTamar(s, o, p)) ** meses;
    const fija = numero((e + ' ' + (o.cupon ?? '')).match(/(\d+,\d+)\s*%\s*[ÓO]/)?.[1]) || (o.tem_dual ?? 0);
    if (e.includes('CER')) rCer >= fTamar ? ka = rCer : ki = fTamar;
    else if (e.includes('DLK')) rLinked >= fTamar ? ka = rLinked : ki = fTamar;
    else ki = Math.max(fTamar, (1 + fija / 100) ** meses);
  } else if (o.moneda === 'Pesos CER') ka = rCer;
  else if (o.tasa === 'TAMAR') ki = (1 + temTamar(s, o, p)) ** meses;
  else if (o.tem) ki = (1 + o.tem / 100) ** meses;

  const info = { especie: o.especie, instrumento: o.instrumento, moneda: o.moneda, baja: signo < 0, operacion: o.operacion };
  const flujo = (fecha: string, v: number, capital: number, ajuste: number, interes: number): Flujo => ({ ...info, fecha, vn: v, capital, ajuste, interes, total: capital + ajuste + interes, tc: tc(fecha) });
  const res = [flujo(vto, vn * signo, base, base * (ka - 1), base * (ki - 1))];
  if (o.tna) { // cupones periódicos
    const paso = o.frecuencia, d = new Date(vto);
    for (let i = 0; ; i++) {
      const c = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i * paso + 1, 0));
      c.setUTCDate(Math.min(d.getUTCDate(), c.getUTCDate()));
      const f = iso(c); if (f <= o.fecha) break;
      const interes = vn * signo * (dura ? tc(f) : 1) * o.tna / 100 * paso / 12;
      if (i === 0) { res[0].interes += interes; res[0].total += interes; } else res.push(flujo(f, 0, 0, 0, interes));
    }
  }
  return res;
}

export function calcular(ops: Op[], s: Series, p: Supuestos) {
  const porNombre = new Map(ops.map(o => [o.especie, o]));
  const clave = (n: string) => n.includes('DUAL') ? 'DUAL' : n.includes('CER') ? 'CER' : n.split('/')[0];
  return ops.flatMap(o => {
    const res = o.vn ? flujos(o, o.vn, 1, s, p) : [];
    if (o.baja && o.vn_baja) {
      // si el nombre de la baja no coincide, se busca por vencimiento y familia
      const t = porNombre.get(o.baja) ?? ops.find(x => x.vencimiento === o.vto_baja && clave(x.especie) === clave(o.baja));
      if (t) res.push(...flujos(t, o.vn_baja, -1, s, p).map(f => ({ ...f, especie: t.especie, operacion: o.operacion })));
    }
    return res;
  });
}
