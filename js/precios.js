/**
 * Precio SUGERIDO del servicio (11-dic-2026, idea del Director: "la ficha debe saber de las promociones de la web en vivo").
 *
 * Fuente 1 (en vivo): https://juliealisados.com/precios.json  -> lo publica la charla WEB desde la misma fuente que las tarjetas de promoción
 *                      (hoy NO existe; si no está o no es válido, se usa la tabla de respaldo).
 * Fuente 2 (respaldo): TABLA_RESPALDO = lo que decía la web el 11-dic-2026 y la lista aprobada ADMIN_PRECIOS-Y-PROMOCIONES-DEL-MES (30-nov-2026).
 *
 * Reglas de la web (promociones-condiciones.html, 11-dic-2026):
 *  - Precio por largo: Saludable axila / mitad de espalda / cintura; Classic hasta mitad de espalda / cintura; los demás, precio único.
 *  - "Cabello muy abundante o más largo que la cintura": recargo por servicio (Saludable +40.000, Classic +30.000, Emulsión +30.000, Reposición y Re-Code +20.000).
 *  - Cabello afro o pago con Addi: TARIFA REGULAR (no se publica en la web): NO se sugiere precio, lo escribe la estilista.
 * La ficha SUGIERE; la estilista confirma o cambia (y si cambia, dice por qué). Nada se cobra solo.
 *
 * Formato de precios.json (para la charla WEB):
 * { "version": "2026-12", "vigente_desde": "2026-12-01", "vigente_hasta": "2026-12-31", "fuente": "juliealisados.com",
 *   "servicios": { "Alisado Saludable": { "por_largo": { "axila": 200000, "mitad_espalda": 230000, "cintura": 250000 }, "recargo": 40000 },
 *                  "Emulsión Zero": { "precio": 170000, "recargo": 30000 } } }
 */
export const TABLA_RESPALDO = {
    version: '2026-12',
    vigente_desde: '2026-12-01',
    vigente_hasta: '2026-12-31',
    fuente: 'tabla de respaldo (web del 11-dic-2026)',
    servicios: {
        'Alisado Saludable': { por_largo: { axila: 200000, mitad_espalda: 230000, cintura: 250000 }, recargo: 40000 },
        'Alisado Classic': { por_largo: { axila: 160000, mitad_espalda: 160000, cintura: 180000 }, recargo: 30000 },
        'Emulsión Zero': { precio: 170000, recargo: 30000 },
        'Reposición Aminoácidos': { precio: 160000, recargo: 20000 },
        'RE-CODE': { precio: 150000, recargo: 20000 }
    }
};

// Puntos del cuerpo (lo que ve la clienta en la web) -> clave del precio
export const LARGOS = [
    { valor: 'Hasta la axila', clave: 'axila' },
    { valor: 'Mitad de espalda', clave: 'mitad_espalda' },
    { valor: 'Hasta la cintura', clave: 'cintura' },
    { valor: 'Debajo de la cintura', clave: 'debajo_cintura' }
];
const claveDe = (valor) => (LARGOS.find((l) => l.valor === valor) || {}).clave || null;

let cache = null;
const hoyCol = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); // AAAA-MM-DD

function validar(t) {
    return !!(t && typeof t === 'object' && t.servicios && typeof t.servicios === 'object' && t.vigente_hasta && Object.values(t.servicios).every((s) => s && (Number.isFinite(s.precio) || (s.por_largo && Object.values(s.por_largo).every(Number.isFinite)))));
}

/** Intenta leer la web en vivo (3 s); si no hay archivo válido usa la tabla de respaldo. Una sola vez por sesión. */
export async function cargarPrecios() {
    if (cache) return cache;
    let t = null;
    try {
        const c = new AbortController(); const to = setTimeout(() => c.abort(), 3000);
        const r = await fetch('https://juliealisados.com/precios.json', { cache: 'no-store', signal: c.signal });
        clearTimeout(to);
        if (r.ok) { const j = await r.json(); if (validar(j)) t = { ...j, en_vivo: true }; }
    } catch (e) { /* sin archivo o sin red: respaldo */ }
    cache = t || { ...TABLA_RESPALDO, en_vivo: false };
    return cache;
}

/**
 * @param {{ procedimientos: string[], longitud: string, recargo: boolean, afro: boolean, addi: boolean }} datos
 * @returns {{ total: number|null, lineas: {servicio:string, precio:number, nota:string}[], sinPrecio: string[], avisos: string[], aplica: boolean, fuente: string, vencida: boolean }}
 */
export function sugerirPrecio(tabla, { procedimientos = [], longitud = '', recargo = false, afro = false, addi = false } = {}) {
    const out = { total: null, lineas: [], sinPrecio: [], avisos: [], aplica: true, fuente: tabla.en_vivo ? 'la web en vivo' : tabla.fuente, vencida: false, version: tabla.version };
    if (!procedimientos.length) { out.aplica = false; return out; }
    if (hoyCol() > tabla.vigente_hasta) { out.vencida = true; out.aplica = false; out.avisos.push(`La tabla de precios es de ${tabla.version} y ya venció: mira el precio vigente en juliealisados.com y escríbelo.`); return out; }
    if (afro) { out.aplica = false; out.avisos.push('Cabello afro (tipo 4): se cobra la TARIFA REGULAR, no la promoción. Escribe el valor.'); return out; }
    if (addi) { out.aplica = false; out.avisos.push('Con Addi se cobra la TARIFA REGULAR de salón (más los obsequios de la promoción). Escribe el valor.'); return out; }
    const clave = claveDe(longitud);
    const debajo = clave === 'debajo_cintura';
    let total = 0;
    for (const s of procedimientos) {
        const t = tabla.servicios[s];
        if (!t) { out.sinPrecio.push(s); continue; }
        let base, nota = '';
        if (t.por_largo) {
            if (!clave) { out.sinPrecio.push(`${s} (falta el largo)`); continue; }
            base = t.por_largo[debajo ? 'cintura' : clave];
            nota = debajo ? 'hasta la cintura' : longitud.toLowerCase();
        } else { base = t.precio; }
        const aplicaRecargo = (recargo || debajo) && Number.isFinite(t.recargo);
        const precio = base + (aplicaRecargo ? t.recargo : 0);
        out.lineas.push({ servicio: s, precio, nota: [nota, aplicaRecargo ? `+${t.recargo.toLocaleString('es-CO')} por cabello muy abundante o más largo que la cintura` : ''].filter(Boolean).join(' · ') });
        total += precio;
    }
    if (out.lineas.length) out.total = total;
    if (out.sinPrecio.length) out.avisos.push(`Sin precio en la tabla: ${out.sinPrecio.join(', ')}. Súmalo tú al valor.`);
    return out;
}
