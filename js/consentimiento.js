/**
 * Consentimiento informado segun el/los procedimientos elegidos (11-dic-2026, orden del Director).
 * El texto cambia solo: alisado, terapia disciplinante, hidratante, nutritiva, restauradora u otros.
 * Las descripciones salen de lo publicado en juliealisados.com (alisados.html y terapias-*.html, leidas 10-dic).
 * ESTADO: borrador pendiente de revision del abogado (igual que el consentimiento anterior).
 */
import { SERVICIOS_ALISADO } from './garantia.js';

export const VERSION_CONSENTIMIENTO = '2026-12-11-v7-alisado-texto-original-pendiente-abogado';

export const GRUPOS = {
    alisado: SERVICIOS_ALISADO,
    disciplinante: ['Reposición Aminoácidos', 'RE-CODE'],
    hidratante: ['Biocomplex', 'Choco Fix', 'Hidra-Complex', 'Hidra-Hair', 'Ozonoterapia', 'Relleno Molecular', 'Hidratación S.O.S'],
    nutritiva: ['Vita Plus', 'Proteína Gold'],
    restauradora: ['R.C.P. Restauración', 'Emulsión Zero'],
    otros: ['Balaca', 'Corte de Puntas', 'Repolarización'],
};
const ORDEN = ['alisado', 'disciplinante', 'hidratante', 'nutritiva', 'restauradora', 'otros'];
const ETIQUETA = {
    alisado: 'alisado capilar',
    disciplinante: 'terapia disciplinante',
    hidratante: 'terapia de hidratación',
    nutritiva: 'terapia de nutrición',
    restauradora: 'terapia restauradora',
    otros: 'servicio capilar',
};

const lista = (p) => (Array.isArray(p) ? p : String(p || '').split(',')).map((s) => String(s).trim()).filter(Boolean);
const unir = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]);

/** Agrupa los servicios elegidos: { alisado: [...], hidratante: [...] } (solo grupos con servicios). */
export function agrupar(procedimiento) {
    const sel = lista(procedimiento);
    const out = {};
    sel.forEach((s) => {
        const g = ORDEN.find((k) => GRUPOS[k].includes(s)) || 'otros';
        (out[g] = out[g] || []).push(s);
    });
    return out;
}

const INFO = {
    alisado: () => 'El alisado capilar consiste en la aplicación de productos químicos diseñados para modificar la estructura del cabello y lograr un efecto liso de manera temporal o semipermanente. El resultado del alisado depende de factores individuales como el tipo de cabello, historial de tratamientos químicos previos y cuidados posteriores al procedimiento. Los productos utilizados en el procedimiento cuentan con registro INVIMA y están aprobados para su uso en Colombia, garantizando su seguridad y cumplimiento con las normativas vigentes. Como todo procedimiento de belleza, el alisado capilar requiere de pos cuidados para que los resultados duren en el tiempo. Se recomienda el uso de productos específicos para el pos cuidado, según las indicaciones de Julie Alisados. El procedimiento de alisado capilar incluye lavado con productos capilares específicos, aplicación de mascarillas capilares, aplicación del producto alisador, secado con secador profesional y uso de plancha profesional.',
    disciplinante: (s) => `La terapia disciplinante (${unir(s)}) aplica aminoácidos, lípidos y otros activos en la fibra capilar para disciplinar el cabello, disminuir el frizz y facilitar el peinado. No es un alisado: puede soltar la onda de forma parcial (en la Reposición de Aminoácidos, hasta un 60 %, según lo publicado) y no busca dejar el cabello liso.`,
    hidratante: (s) => `La terapia de hidratación (${unir(s)}) aplica productos hidratantes y de tratamiento, distintos según el servicio, para devolver humedad, suavidad y brillo al cabello y a la fibra capilar. No modifica la forma del cabello.`,
    nutritiva: (s) => `La terapia de nutrición (${unir(s)}) aplica activos nutritivos (como vitaminas, biotina o queratina, según el servicio) para fortalecer el cabello, rellenar fisuras y sellar puntas. No modifica la forma del cabello.`,
    restauradora: (s) => `La terapia restauradora (${unir(s)}) busca reconstruir y sellar la fibra capilar en cabellos muy porosos, elásticos o quebradizos, para devolver firmeza, suavidad y brillo. No modifica la forma del cabello.`,
    otros: (s) => `El servicio elegido (${unir(s)}) me fue explicado por la profesional antes de comenzar: qué se hará, con qué productos o herramientas y qué cuidados requiere.`,
};

const EXPECT = {
    alisado: 'El resultado final del alisado dependerá de las condiciones específicas del cabello del cliente, incluyendo historial de tratamientos previos y cuidados posteriores. Se acuerda un objetivo de porcentaje de liso acorde con la evaluación realizada previamente y registrada en la ficha técnica firmada por el cliente. Es fundamental seguir las recomendaciones de pos cuidado para maximizar la durabilidad del alisado y que los resultados se mantengan en el tiempo.',
    terapia: 'Las terapias capilares mejoran la hidratación, la suavidad, el brillo y la manejabilidad según el servicio, pero no alisan ni son permanentes; el resultado depende del estado de mi cabello, de mi historial de tratamientos y de mis cuidados posteriores, y algunos casos requieren más de una sesión. Es fundamental seguir las recomendaciones de poscuidado.',
    otros: 'El resultado depende del estado de mi cabello y de seguir las recomendaciones que me dé la profesional.',
};

/** Texto del punto 6 (garantia) segun lo elegido. Solo lo publicado en la politica de garantia. */
function garantiaTexto(g) {
    const partes = [];
    const soloAli = !!g.alisado && !(g.disciplinante || g.hidratante || g.nutritiva || g.restauradora || g.otros);
    if (g.alisado) {
        partes.push((soloAli ? '' : 'Alisados progresivos: ') + 'La garantía dura veinte (20) días calendario contados desde la fecha del procedimiento y cubre defectos del procedimiento o de los productos usados, en los locales de Julie Alisados. Para reclamar debo escribir al WhatsApp 304 358 8180 dentro de ese plazo, enviar un video de mi cabello recién lavado y secado con secador (sin plancha), siguiendo las recomendaciones de cuidado y con los productos recomendados, e indicar qué productos usé. Si el video lo amerita, me citarán en la sede para un lavado de verificación. Si se confirma una falla del procedimiento, se corrige sin costo, nunca antes de ocho (8) días calendario del servicio original y dentro de la vigencia de la garantía. Si el problema se debe a no seguir los cuidados recomendados, el lavado y secado por profesional en la sede cuesta $20.000 COP y la garantía se cierra. La garantía no aplica por: productos con sal o químicos agresivos; piscinas, agua salada, aguas termales, agua caliente excesiva o cloro; procedimientos químicos o con herramientas de calor hechos en otro establecimiento después del alisado; tintes o decoloraciones; estilos o cambios previamente aprobados por mí; ni marcas por memoria capilar (cascos, bandas apretadas, dormir con el cabello húmedo), que son temporales y desaparecen con un buen lavado y secado.');
    }
    const t7 = [].concat(g.disciplinante || [], g.hidratante || [], g.nutritiva || []);
    if (t7.length) {
        partes.push(`Terapias (${unir(t7)}): la garantía dura siete (7) días calendario desde el servicio; cubre la correcta aplicación técnica y la calidad de los productos, no un resultado estético específico. Para reclamar debo escribir al WhatsApp 304 358 8180 dentro de ese plazo.`);
    }
    const sin = [].concat(g.restauradora || [], g.otros || []);
    if (sin.length) {
        partes.push(`${unir(sin)}: la política de garantía publicada en juliealisados.com no fija un plazo de garantía para ${sin.length > 1 ? 'estos servicios' : 'este servicio'}.`);
    }
    partes.push('Si una visita es la garantía de un folio anterior, no abre una garantía nueva: sigue la del folio original. Texto completo en juliealisados.com/politica-garantia.');
    return partes.join(' ');
}

/** Arma todo el consentimiento para los servicios elegidos. */
export function consentimientoPara(procedimiento) {
    const g = agrupar(procedimiento);
    const claves = ORDEN.filter((k) => g[k]);
    const nombres = lista(procedimiento);
    if (!claves.length) {
        // Sin servicio elegido todavia: se muestra el texto de alisado (el mismo de antes)
        claves.push('alisado'); g.alisado = [];
    }
    const soloAlisado = claves.length === 1 && claves[0] === 'alisado';
    const hayAlisado = claves.includes('alisado');
    const soloTerapias = claves.every((k) => ['disciplinante', 'hidratante', 'nutritiva', 'restauradora'].includes(k));

    let titulo;
    if (soloAlisado) titulo = 'CONSENTIMIENTO INFORMADO PARA PROCEDIMIENTO DE ALISADO – JULIE ALISADOS';
    else if (soloTerapias) titulo = 'CONSENTIMIENTO INFORMADO PARA TERAPIA CAPILAR – JULIE ALISADOS';
    else titulo = 'CONSENTIMIENTO INFORMADO PARA SERVICIOS CAPILARES – JULIE ALISADOS';

    const hayTerapia = claves.some((k) => ['disciplinante', 'hidratante', 'nutritiva', 'restauradora'].includes(k));
    const info = claves.map((k) => (k === 'alisado' ? INFO.alisado() : INFO[k](g[k]))).join(' ')
        + (hayTerapia ? ' Las terapias no son un alisado; según el servicio, incluyen lavado, aplicación del tratamiento, secado y, cuando la profesional lo indique, plancha.' : '');
    const expect = [hayAlisado ? EXPECT.alisado : null, claves.some((k) => ['disciplinante', 'hidratante', 'nutritiva', 'restauradora'].includes(k)) ? EXPECT.terapia : null, claves.includes('otros') ? EXPECT.otros : null].filter(Boolean).join(' ');
    const que = nombres.length ? unir(nombres) : 'el servicio capilar';
    const declaracion = `Declaro de manera libre, voluntaria y consciente que he sido debidamente informado(a) por el personal de Julie Alisados sobre ${soloAlisado ? 'el procedimiento de alisado capilar que se me va a realizar' : 'el/los servicio(s) que se me va(n) a realizar (' + que + ')'}, incluyendo los cuidados posteriores y las condiciones de la garantía.`;
    const garantia = garantiaTexto(g);
    const etiquetas = claves.map((k) => ETIQUETA[k]);

    // Resumen corto para el PDF (una pagina)
    const pdf = [
        `DECLARACIÓN Y ACEPTACIÓN: ${claves.map((k) => (k === 'alisado' ? 'El alisado capilar consiste en la aplicación de productos diseñados para modificar la estructura del cabello; el resultado depende del tipo de cabello y de su historial previo.' : INFO[k](g[k]))).join(' ')}`,
        'Fui informada sobre los resultados esperados, los cuidados y el plan de trabajo propuesto.',
        `POLÍTICA DE GARANTÍA (Ley 1480 de 2011): ${garantia}`,
        'Autorizo el tratamiento de mis datos personales según la Ley 1581 de 2012. He leído y comprendido toda la información y acepto voluntariamente el servicio.',
    ].join(' ');

    return { titulo, informacion: info, expectativas: expect, garantia, declaracion, pdf, etiquetas, grupos: claves, servicios: nombres };
}
