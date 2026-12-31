# Dashboard de colocaciones de deuda del Tesoro Nacional
Next.js + TypeScript + Recharts, con datos del MECON (01/01/2025 a 30/11/2026, preliminares).

## Uso
    npm install && npm run dev                                # http://localhost:3000
    pip install openpyxl && python scripts/procesar.py        # regenera los datos

## GitHub y Vercel
1. Crear un repositorio vacío en GitHub y ejecutar en esta carpeta:
   `git init && git add . && git commit -m "Dashboard de deuda" && git branch -M main && git remote add origin URL_DEL_REPO && git push -u origin main`
2. En vercel.com: Add New > Project > importar el repositorio. Vercel detecta Next.js; no hacen falta variables de entorno.

## Actualizar datos
Reemplazar los Excel en `data/raw/` (no dejar dos cortes del mismo año, porque duplica), ejecutar el script, cambiar `CORTE` y los textos de período en `app/page.tsx` y hacer push.

## Metodología
- **Colocación primaria:** hojas Bonos, Letras y Letras ISP (esta última como segmento intra sector público). Solo estas suman en los montos colocados.
- **Conversiones y otras operaciones:** se informan aparte y no suman, para evitar duplicaciones. Las secciones "Canje" de ambos archivos no traen filas.
- **Montos:** valor efectivo (VE) para primarias; valor nominal (VN) para conversiones, otras y vencimientos.
- **Unidades:** pesos y pesos CER en millones de $. Moneda de origen USD o DLK en millones de US$. **Es un supuesto:** el archivo 2025 rotula "millones de pesos", pero los precios y magnitudes indican dólares. Validar contra la fuente. No se convierten monedas.
- **Ajuste:** UCP = CER; DLK, o USD con pago en pesos = dólar linked; USD extranjera = dólar.
- **Plazo:** vencimiento menos fecha de colocación, en días corridos. Promedios ponderados por VE.
- **TEM implícita:** solo tasa fija capitalizable: (pago final / precio)^(30 / días 30/360) - 1. Es una estimación, no la tasa de corte oficial.
- **Series BCRA** (API v4.0, se consultan en el servidor y se renuevan cada hora): CER (30), A3500 (5), TAMAR (44).
- **Fijas capitalizables (LECAP/BONCAP):** VN x (1+TEM)^meses 30/360 desde la emisión.
- **CER:** VN x CER(vto - 10 hábiles) / CER(emisión - 10 hábiles). **Dólar linked:** A3500 a 3 hábiles.
- **TAMAR:** TEM = (1 + (promedio TNA + margen) x 32/365)^(365/32/12) - 1. **Duales:** la alternativa de mayor valor.
- **Cupones:** BONAR mensual; BONTE semestral (supuesto). Step-up y variables: solo capital.
- **Otras operaciones:** selector en Vencimientos para incluirlas o excluirlas. Incluyen canjes con el BCRA (p. ej. RC 18, 24, 33 y 67 de 2026). La RC 72/2026 (liquidada el 11/12) es posterior al corte y no está en los datos.
- **Tenedor:** `data/tenencia_bcra.json` estima lo recibido por el BCRA en canjes, sin descontar ventas en el secundario. No cambia la deuda total del Tesoro, solo quién la tendría.
- **Posterior al corte:** `data/posteriores.json` incorpora los canjes del 11/12 y 29/12 y ajusta T15E7 y T30A7 al VN listado (A3 #14.885 y ByMA). No incluye licitaciones de diciembre. Vaciarlo si un Excel nuevo ya las trae.
- **Neto:** se restan los flujos del instrumento dado de baja en cada conversión.
- Fechas hábiles de lunes a viernes, sin feriados. Son estimaciones: validar contra las resoluciones de cada emisión.
- La comparación 2025/2026 es de 12 contra 11 meses.
