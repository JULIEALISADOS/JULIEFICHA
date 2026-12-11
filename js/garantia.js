/**
 * Logica de garantias (funciones puras, sin DOM) segun la politica publicada en https://juliealisados.com/politica-garantia.html
 * (leida en vivo el 18-nov-2026). Los numeros viven en config.js (POLITICA_GARANTIA); aqui solo se calculan fechas y estados.
 */
import { POLITICA_GARANTIA as P, sumarDias } from './config.js';

const MS_DIA = 86400000;
const soloFecha = (d) => { const x = new Date(d); return new Date(x.getFullYear(), x.getMonth(), x.getDate()); };
const dias = (a, b) => Math.round((soloFecha(b) - soloFecha(a)) / MS_DIA);

export const ESTADOS = {
    solicitada: 'Solicitud recibida',
    video_en_revision: 'Video en revisión',
    cita_lavado: 'Cita para lavado en sede',
    procede_reaplicacion: 'Procede: reaplicación programada',
    cerrada_corregida: 'Cerrada: corregida sin costo',
    cerrada_no_procede_cuidados: 'Cerrada: no procede (cuidados)',
    cerrada_no_procede_exclusion: 'Cerrada: no procede (exclusión de la política)',
    rechazada_fuera_de_plazo: 'No procesada: fuera de los 20 días'
};
export const ESTADOS_ABIERTOS = ['solicitada', 'video_en_revision', 'cita_lavado', 'procede_reaplicacion'];

/** Vigencia de la garantia a partir de la fecha del procedimiento. */
export function vigencia(fechaServicio, hoy = new Date(), diasPlazo = P.diasVigencia) {
    // 11-dic: el plazo depende del servicio (alisado 20 d, terapias 7 d); por defecto el de alisados
    const vence = sumarDias(soloFecha(fechaServicio), diasPlazo);
    const restantes = dias(hoy, vence);
    return {
        vence,
        diasRestantes: restantes,
        vigente: restantes >= 0,
        // La reaplicacion nunca antes de 8 dias del servicio original y siempre dentro de la vigencia.
        reaplicacionDesde: sumarDias(soloFecha(fechaServicio), P.diasMinimosReaplicacion),
        reaplicacionHasta: vence
    };
}

/** Una solicitud presentada en `fechaSolicitud` es procesable solo si cae dentro de los 20 dias. */
export function solicitudEnPlazo(fechaServicio, fechaSolicitud = new Date(), diasPlazo = P.diasVigencia) {
    // 11-dic (auditoría de GPT): una solicitud fechada ANTES del servicio no es válida
    if (soloFecha(fechaSolicitud) < soloFecha(fechaServicio)) return false;
    return soloFecha(fechaSolicitud) <= soloFecha(vigencia(fechaServicio, fechaSolicitud, diasPlazo).vence);
}

/** Valida la fecha propuesta para reaplicar. Devuelve { ok, motivo }. */
export function validarReaplicacion(fechaServicio, fechaReaplicacion, diasPlazo = P.diasVigencia) {
    const v = vigencia(fechaServicio, new Date(), diasPlazo);
    const f = soloFecha(fechaReaplicacion);
    if (isNaN(f)) return { ok: false, motivo: 'Fecha no válida' };
    if (f < soloFecha(v.reaplicacionDesde)) return { ok: false, motivo: `No puede ser antes de ${P.diasMinimosReaplicacion} días del servicio original` };
    if (f > soloFecha(v.reaplicacionHasta)) return { ok: false, motivo: `Debe programarse dentro de la vigencia (${P.diasVigencia} días)` };
    return { ok: true, motivo: '' };
}

// ---- 10-dic-2026: garantia SEGUN EL SERVICIO, pegada a https://juliealisados.com/politica-garantia.html (leida en vivo) ----
// Alisados progresivos: 20 dias. Terapias disciplinantes (terapias-disciplinantes.html), hidratantes y nutritivas: 7 dias.
// Lo que la web no menciona (restauradoras R.C.P./Emulsion Zero, Balaca, corte, repolarizacion) NO se inventa: se dice que no tiene plazo publicado.
export const SERVICIOS_ALISADO = ['Alisado Saludable', 'Alisado Classic', 'Alisado Afro', 'Alisado Light', 'Retoque de Raíz'];
export const SERVICIOS_TERAPIA_7 = ['Reposición Aminoácidos', 'RE-CODE', 'Biocomplex', 'Choco Fix', 'Hidra-Complex', 'Hidra-Hair', 'Ozonoterapia', 'Relleno Molecular', 'Hidratación S.O.S', 'Vita Plus', 'Proteína Gold'];
const lista = (p) => String(p || '').split(',').map((s) => s.trim()).filter(Boolean);
const fmt = (d) => new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });

/** Retoque sugerido (11-dic): la web dice que el alisado dura de 4 a 6 meses segun el cabello y los cuidados (alisados.html, leida 10-dic). Solo para alisados completos. */
export function retoqueSugerido(procedimiento, fecha = new Date()) {
    if (!lista(procedimiento).some((s) => SERVICIOS_ALISADO.includes(s) && s !== 'Retoque de Raíz')) return null;
    const mas = (n) => { const d = new Date(fecha); d.setMonth(d.getMonth() + n); return d; };
    const desde = mas(4), hasta = mas(6);
    const mes = (d) => d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
    return { desde, hasta, texto: `entre ${mes(desde)} y ${mes(hasta)}` };
}

/** Dias de garantia que da la politica publicada a un procedimiento (el mayor si hay varios); null si la web no fija plazo. */
export function diasGarantiaDe(procedimiento) {
    const l = lista(procedimiento);
    if (l.some((s) => SERVICIOS_ALISADO.includes(s))) return P.diasVigencia;
    if (l.some((s) => SERVICIOS_TERAPIA_7.includes(s))) return P.diasTerapias;
    return null;
}

/**
 * Garantia de la ficha que se esta llenando.
 * origen = folio anterior cuando la visita ES una garantia ({ consecutivo, created_at, procedimiento }): no abre garantia nueva.
 * Devuelve { texto, corto, venceIso, avisos[] }.
 */
export function garantiaDeFicha(procedimiento, origen = null, hoy = new Date()) {
    if (origen) {
        const d = diasGarantiaDe(origen.procedimiento);
        const base = soloFecha(origen.created_at);
        if (!d) return { texto: `Esta visita es la garantía del folio #${origen.consecutivo}. La política publicada no fija plazo de garantía para ese servicio (${origen.procedimiento || '—'}).`, corto: `Garantía del folio #${origen.consecutivo}`, venceIso: null, avisos: [] };
        const vence = sumarDias(base, d);
        const avisos = [];
        if (soloFecha(hoy) > vence) avisos.push(`Fuera de plazo: la garantía del folio #${origen.consecutivo} venció el ${fmt(vence)} (${d} días). Según la política publicada no se procesa.`);
        if (d === P.diasVigencia && soloFecha(hoy) < sumarDias(base, P.diasMinimosReaplicacion)) avisos.push(`La re-aplicación nunca se hace antes de ${P.diasMinimosReaplicacion} días del servicio original: desde el ${fmt(sumarDias(base, P.diasMinimosReaplicacion))}.`);
        return {
            texto: `Esta visita es la garantía del folio #${origen.consecutivo}. No abre una garantía nueva: sigue la del folio #${origen.consecutivo} (${d} días calendario), vigente hasta el ${fmt(vence)}.`,
            corto: `Garantía del folio #${origen.consecutivo}, vigente hasta el ${fmt(vence)}`,
            venceIso: vence.toISOString(), avisos
        };
    }
    const l = lista(procedimiento);
    const alis = l.filter((s) => SERVICIOS_ALISADO.includes(s));
    const ter = l.filter((s) => SERVICIOS_TERAPIA_7.includes(s));
    const otros = l.filter((s) => !SERVICIOS_ALISADO.includes(s) && !SERVICIOS_TERAPIA_7.includes(s));
    const partes = []; const cortos = []; let venceMax = null;
    const poner = (servs, dias, nombre) => {
        const v = sumarDias(soloFecha(hoy), dias);
        if (!venceMax || v > venceMax) venceMax = v;
        partes.push(`${nombre} (${servs.join(', ')}): ${dias} días calendario desde hoy, hasta el ${fmt(v)}.`);
        cortos.push(`${servs.join(', ')}: hasta el ${fmt(v)}`);
    };
    if (alis.length) poner(alis, P.diasVigencia, 'Alisado');
    if (ter.length) poner(ter, P.diasTerapias, 'Terapia');
    if (otros.length) { partes.push(`${otros.join(', ')}: la política publicada no fija un plazo de garantía para este servicio.`); cortos.push(`${otros.join(', ')}: sin plazo publicado`); }
    if (!l.length) partes.push('Elige el procedimiento para ver la garantía que da la política publicada.');
    return { texto: partes.join(' '), corto: cortos.join(' · ') || '—', venceIso: venceMax ? venceMax.toISOString() : null, avisos: [] };
}

/** Evalua la lista de verificacion de la solicitud y sugiere el siguiente estado; la decision final es de la administradora. */
export function evaluarSolicitud({ fechaServicio, fechaSolicitud, videoRecibido, exclusiones = [], lavadoResultado = null, diasPlazo = P.diasVigencia }) {
    if (!solicitudEnPlazo(fechaServicio, fechaSolicitud, diasPlazo)) return { estado: 'rechazada_fuera_de_plazo', cobro: 0 };
    if (exclusiones.length) return { estado: 'cerrada_no_procede_exclusion', cobro: 0 };
    if (!videoRecibido) return { estado: 'solicitada', cobro: 0 };
    if (lavadoResultado === 'falla_procedimiento') return { estado: 'procede_reaplicacion', cobro: 0 };
    if (lavadoResultado === 'cuidados') return { estado: 'cerrada_no_procede_cuidados', cobro: P.valorLavadoTecnicoCOP };
    return { estado: 'cita_lavado', cobro: 0 };
}
