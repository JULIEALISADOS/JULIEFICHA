/**
 * Autoguardado de la ficha a medias (10-dic-2026, piloto iPad Moniquirá).
 * Si el iPad se bloquea o iOS cierra la app durante el servicio, los datos escritos y las opciones tocadas
 * quedan guardados SOLO en este aparato y se ofrecen al abrir "Nueva ficha".
 * No se guardan fotos, video ni firmas (hay que repetirlos). Se borra al guardar la ficha, al cerrar sesión
 * o si la estilista dice que no la quiere continuar; vence a las 12 horas.
 */
import { setSede, setHairType } from './ui.js';

const KEY = 'julie_ficha_borrador';
const VENCE_MS = 12 * 60 * 60 * 1000;

export function guardarBorrador(form, paso) {
    if (!form || window.isLocked) return;
    const campos = {};
    form.querySelectorAll('[name]').forEach((el) => {
        if (el.type === 'file' || el.type === 'password' || el.type === 'button') return;
        if (el.type === 'checkbox') campos[el.name] = el.checked;
        else if (el.type === 'radio') { if (el.checked) campos[el.name] = el.value; }
        else if (el.value !== '') campos[el.name] = el.value;
    });
    // Sin nada escrito no hay borrador (evita ofrecer fichas vacías)
    const util = Object.keys(campos).filter((k) => !['sede', 'fecha_diligenciamiento', 'tipo_documento'].includes(k) && campos[k] !== false);
    if (!util.length) { borrarBorrador(); return; }
    try {
        localStorage.setItem(KEY, JSON.stringify({ ts: Date.now(), paso: paso || 1, campos }));
    } catch (e) { console.warn('No se pudo autoguardar', e); }
}

export function leerBorrador() {
    try {
        const b = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (!b || !b.campos) return null;
        if (Date.now() - (b.ts || 0) > VENCE_MS) { borrarBorrador(); return null; }
        return b;
    } catch { borrarBorrador(); return null; }
}

export function borrarBorrador() {
    try { localStorage.removeItem(KEY); } catch { /* nada */ }
}

// 11-dic (auditoría de GPT): al restaurar, un servicio quedaba guardado pero desmarcado. Se compara sin tildes,
// sin guiones suaves ("Ozono­terapia") y, en las opciones con descripción, solo la palabra en negrita.
const norm = (t) => String(t || '').replace(/­/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

export function aplicarBorrador(form, b) {
    const c = b.campos;
    Object.entries(c).forEach(([name, val]) => {
        form.querySelectorAll(`[name="${CSS.escape(name)}"]`).forEach((el) => {
            if (el.type === 'checkbox') el.checked = !!val;
            else if (el.type === 'radio') el.checked = el.value === val;
            else el.value = val;
        });
    });
    // Volver a marcar las opciones tocadas (chips): el valor vive en un campo oculto "<x>Input"
    form.querySelectorAll('input[type="hidden"][id$="Input"]').forEach((h) => {
        if (!h.value || h.id === 'sedeInput' || h.id === 'hairTypeInput') return;
        const vals = h.value.split(',').map(norm).filter(Boolean);
        const cont = h.closest('.form-group') || h.closest('.form-grid > div');
        cont?.querySelectorAll('.chip, .chip-sm, .btn-option').forEach((ch) => {
            if (ch.getAttribute('onclick')?.includes('agregarTexto')) return; // botones de llenar texto, no de elegir
            ch.classList.toggle('active', vals.includes(norm(ch.querySelector('strong')?.innerText || ch.innerText)));
        });
    });
    const sede = form.querySelector('#sedeInput')?.value; if (sede) setSede(sede);
    const pelo = form.querySelector('#hairTypeInput')?.value;
    if (pelo) setHairType(pelo.split(':')[0]?.trim() || '', pelo);
    const alerg = form.querySelector('#alergiasInput')?.value;
    document.getElementById('alergiasDescGroup')?.classList.toggle('hidden', alerg !== 'Si');
    form.querySelector('#edadInput')?.dispatchEvent(new Event('input'));
}

export function textoOferta(b) {
    const nombre = b.campos.nombre || b.campos.nombre_completo || 'sin nombre';
    const hora = new Date(b.ts).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    return `Hay una ficha SIN TERMINAR de ${nombre} (iba en el paso ${b.paso}, ${hora}).\n\n¿Continuarla?\n\nAceptar = continuar (las fotos y las firmas se vuelven a tomar).\nCancelar = empezar una ficha nueva (la anterior se borra).`;
}
