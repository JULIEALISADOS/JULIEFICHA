/**
 * Recuperar usuario o contraseña (10-dic-2026, orden del Director).
 * 1) En la pantalla de acceso: "¿Olvidaste tu usuario o contraseña?" pide el correo y Supabase manda un enlace.
 * 2) Al abrir el enlace, la app muestra "Crea tu nueva contraseña", la guarda y cierra la sesión para entrar con la nueva.
 * El usuario SIEMPRE es el correo de la cuenta. La app nunca guarda ni muestra contraseñas.
 */
import { getDb } from './db.js';
import { MODO_ABIERTO } from './config.js';

const URL_APP = location.origin + location.pathname;
const $ = (id) => document.getElementById(id);
const mostrar = (id, si) => $(id)?.classList.toggle('hidden', !si);

function aviso(id, texto, ok) {
    const el = $(id);
    if (!el) return;
    el.textContent = texto;
    el.style.color = ok ? '#2e7d32' : '';
    el.classList.remove('hidden');
}

window.abrirRecuperar = () => {
    mostrar('loginForm', false); mostrar('loginError', false); mostrar('recuperarBox', true);
    const correo = $('loginEmail')?.value.trim();
    if (correo && $('recuperarEmail')) $('recuperarEmail').value = correo;
};

window.cerrarRecuperar = () => {
    mostrar('recuperarBox', false); mostrar('recuperarMsg', false); mostrar('loginForm', true);
};

window.enviarRecuperar = async () => {
    const correo = ($('recuperarEmail')?.value || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return aviso('recuperarMsg', 'Escribe el correo completo de tu cuenta.');
    if (MODO_ABIERTO) return aviso('recuperarMsg', 'Modo de prueba: no se envían correos.');
    const btn = $('recuperarBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando...'; }
    try {
        const { error } = await getDb().auth.resetPasswordForEmail(correo, { redirectTo: URL_APP });
        if (error && /rate|seconds|limit/i.test(error.message)) aviso('recuperarMsg', 'Ya se pidió un enlace hace poco. Espera unos minutos y vuelve a intentar.');
        else aviso('recuperarMsg', 'Listo. Si ese correo tiene cuenta, te llegó un enlace para crear una contraseña nueva (revisa también Spam). Si no recuerdas tu usuario: es tu correo de la empresa; pídelo a Administración.', true);
    } catch (e) {
        aviso('recuperarMsg', 'No se pudo enviar. Revisa tu internet y vuelve a intentar.');
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'ENVIAR ENLACE'; }
    }
};

window.guardarClaveNueva = async () => {
    const a = $('claveNueva1')?.value || '', b = $('claveNueva2')?.value || '';
    if (a.length < 8) return aviso('claveNuevaMsg', 'La contraseña debe tener mínimo 8 caracteres.');
    if (a !== b) return aviso('claveNuevaMsg', 'Las dos contraseñas no coinciden.');
    const btn = $('claveNuevaBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }
    try {
        const { error } = await getDb().auth.updateUser({ password: a });
        if (error) throw error;
        await getDb().auth.signOut();
        ['julie_session', 'julie_role'].forEach((k) => localStorage.removeItem(k));
        $('claveNueva1').value = ''; $('claveNueva2').value = '';
        window.__recuperandoClave = false;
        history.replaceState(null, '', location.pathname);
        mostrar('claveNuevaBox', false); mostrar('loginForm', true);
        aviso('loginError', 'Contraseña cambiada. Entra con tu correo y la contraseña nueva.', true);
    } catch (e) {
        const vencido = /expired|invalid|session/i.test(e?.message || '');
        aviso('claveNuevaMsg', vencido ? 'El enlace venció. Pide uno nuevo en "¿Olvidaste tu usuario o contraseña?".' : 'No se pudo guardar: ' + (e?.message || e));
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'GUARDAR CONTRASEÑA'; }
    }
};

function abrirClaveNueva() {
    $('loginSection')?.classList.remove('hidden');
    $('appMain')?.classList.add('hidden');
    mostrar('loginForm', false); mostrar('recuperarBox', false); mostrar('loginError', false); mostrar('claveNuevaBox', true);
}

window.abrirClaveNueva = abrirClaveNueva;

// El enlace del correo vuelve a la app con "type=recovery" (o con ?code= en el flujo PKCE): se pide la contraseña nueva antes de dejar entrar.
// 11-dic: antes, si el PC tenía una sesión guardada, la app entraba directo al panel y tapaba esta pantalla.
const vieneDeEnlace = /type=recovery/.test(location.hash) || /type=recovery/.test(location.search) || /[?&]code=/.test(location.search);
if (!MODO_ABIERTO && getDb()) {
    getDb().auth.onAuthStateChange((evento) => {
        if (evento === 'PASSWORD_RECOVERY') { window.__recuperandoClave = true; abrirClaveNueva(); }
    });
}
if (vieneDeEnlace) {
    window.__recuperandoClave = true;
    document.addEventListener('DOMContentLoaded', abrirClaveNueva);
    if (document.readyState !== 'loading') setTimeout(abrirClaveNueva, 0);
}
const errHash = new URLSearchParams(location.hash.slice(1));
if (errHash.get('error_code') === 'otp_expired') {
    setTimeout(() => aviso('loginError', 'El enlace para cambiar la contraseña venció o ya se usó. Pide uno nuevo.'), 300);
}
