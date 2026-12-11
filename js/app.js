import { haySesion, cerrarSesion, mfaEstado, mfaInscribir, mfaVerificar, fetchBitacora, fetchSyncDrive, fetchNovedades, fetchNextID, fetchStylists, fetchStylistsSecure, loginUserSecure, verifyAdminPasswordSecure, fetchHistory, getFichaByConsecutivo, deleteFichaDb, deleteStylistDb, addStylistDb, insertFicha, uploadImg, urlsDeFicha, getLastFichaByDoc, updateStylistPassword, updateStylistDb, existeFolioAnterior, consultarFolioAnterior, fetchNotas, agregarNota } from './db.js';
import { initSignatures, clearSignature, getSignaturePads, loadSignaturesFromData, toggleSignatures, destroyPads } from './signature.js';
import { generatePDF } from './pdf.js';
import './recuperar.js'; // 10-dic-2026: recuperar usuario o contraseña
import { setSede, setHairType, setChip, previewImage, validateStep, monitorMinorSettings, lockForm, initRealtimeValidation } from './ui.js';
import { initJuliePixel, getMarketingContext } from './pixel-propio.js';
import { esc, safeId, safeUrl } from './sanitize.js';
import { MODO_ABIERTO, SEDES, telefonoParaWhatsApp, POLITICA_GARANTIA, sumarDias, fmtFechaLarga } from './config.js';
import { renderGarantias } from './garantias-ui.js';
import { garantiaDeFicha, retoqueSugerido } from './garantia.js';
import { consentimientoPara, VERSION_CONSENTIMIENTO } from './consentimiento.js';
import { renderClinica, abrirClinicaDe } from './historia-ui.js';
import { initOtp, resetOtp, otpVerificado, getOtpEvidencia, OTP_OBLIGATORIO } from './otp.js';
import { guardarBorrador, leerBorrador, borrarBorrador, aplicarBorrador, textoOferta } from './borrador.js';
import { cargarPrecios, sugerirPrecio } from './precios.js';

const form = document.getElementById('fichaForm');
const steps = Array.from(document.querySelectorAll('.step'));
const saveBtn = document.getElementById('saveBtn');
const nextBtn = document.getElementById('nextBtn');
const prevBtn = document.getElementById('prevBtn');
const loginSection = document.getElementById('loginSection');
const appMain = document.getElementById('appMain');
const homeSection = document.getElementById('homeSection');
const historySection = document.getElementById('historySection');
const stylistSection = document.getElementById('stylistSection');
const controlSection = document.getElementById('controlSection');
const garantiasSection = document.getElementById('garantiasSection');
const clinicaSection = document.getElementById('clinicaSection');
const historyList = document.getElementById('historyList');
const searchInput = document.getElementById('searchInput');
const stylistList = document.getElementById('stylistList');
const stylistInput = document.getElementById('stylistInput');
const stylistPhoneInput = document.getElementById('stylistPhoneInput');
const stylistEmailInput = document.getElementById('stylistEmailInput');
const stylistSearchInput = document.getElementById('stylistSearchInput');
const responsableInput = document.getElementById('responsableInput');

let currentStep = 1;
const totalSteps = 6;
let isLocked = false;
window.isLocked = false;
window.lastGeneratedSignatures = { client: null, tech: null, tutor: null };
window.lastViewedFicha = null;
window.nextFolioID = null;
window.currentLastFicha = null; // Guardar última ficha detectada

// Seguridad: la contraseña y el usuario NUNCA se guardan en el navegador. Se borra lo que hayan dejado versiones anteriores.
localStorage.removeItem('julie_remember_pass');
localStorage.removeItem('julie_remember_user');

function debounce(func, timeout = 500) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => { func.apply(this, args); }, timeout);
    };
}

// ======================== LOGIN ========================
async function login() {
    const userEl = document.getElementById('loginEmail');
    const passEl = document.getElementById('loginPass');
    const errorEl = document.getElementById('loginError');
    const loginBtn = document.querySelector('#loginForm button[type="submit"]');
    if (!userEl || !passEl || !errorEl) return;

    const user = userEl.value.trim();
    const pass = passEl.value;
    errorEl.classList.add('hidden');

    if (!user || !pass) {
        errorEl.innerText = "⚠️ Por favor, completa todos los campos.";
        errorEl.classList.remove('hidden');
        return;
    }

    if (loginBtn) { loginBtn.disabled = true; loginBtn.innerText = 'Verificando...'; }

    try {
        let authResult = await loginUserSecure(user, pass);

        if (authResult && authResult.success) {
            // Nunca se persisten credenciales en el navegador
            localStorage.removeItem('julie_remember_user');
            localStorage.removeItem('julie_remember_pass');
            localStorage.setItem('julie_role', authResult.role);
            localStorage.setItem('julie_session', 'true');
            localStorage.setItem('julie_user_name', authResult.nombre);
            // La cuenta de la tablet ya sabe su sede: se guarda y no se vuelve a preguntar
            if (authResult.sede) localStorage.setItem('julie_tablet_sede', authResult.sede);
            else localStorage.removeItem('julie_tablet_sede');

            if (authResult.role === 'admin') {
                sessionStorage.setItem('julie_admin_auth', 'true');
            } else {
                sessionStorage.removeItem('julie_admin_auth');
            }
            if (authResult.role === 'admin' && !(await exigirMfa())) {
                await cerrarSesion();
                localStorage.removeItem('julie_session'); localStorage.removeItem('julie_role');
                errorEl.innerText = '❌ No se completó la verificación en dos pasos.';
                errorEl.classList.remove('hidden');
                return;
            }
            loginSuccess(authResult.role);
        } else {
            errorEl.innerText = "Revisa el correo de tu cuenta y la contraseña. Si olvidaste la contraseña, puedes pedir un enlace."; 
            errorEl.classList.remove('hidden');
        }
    } catch (e) {
        console.error('Login Error:', e);
        errorEl.innerText = "❌ Error de conexión con la base de datos.";
        errorEl.classList.remove('hidden');
    } finally {
        if (loginBtn) { loginBtn.disabled = false; loginBtn.innerText = 'ENTRAR'; }
    }
}


// Segundo factor del administrador (aplicacion de autenticacion en el celular). Sin esto la base no le muestra las fichas.
async function exigirMfa() {
    const est = await mfaEstado();
    if (est.nivel === 'aal2') return true;
    const modal = document.getElementById('mfaModal');
    const msg = document.getElementById('mfaMsg');
    const qrBox = document.getElementById('mfaQrBox');
    const input = document.getElementById('mfaCodigo');
    let factorId = est.factorId;
    if (!factorId) {
        const ins = await mfaInscribir();
        factorId = ins.factorId;
        qrBox.innerHTML = `<img src="${String(ins.qr).startsWith('data:image/svg+xml') ? esc(ins.qr) : ''}" alt="QR" style="width:180px; height:180px;"><p style="font-size:0.75rem; color:var(--text-secondary); word-break:break-all;">Si no puedes escanear, escribe esta clave: <strong>${esc(ins.secreto)}</strong></p>`;
        document.getElementById('mfaTexto').textContent = 'Escanea este código con Google Authenticator (o similar) y escribe el número de 6 dígitos.';
    } else {
        qrBox.innerHTML = '';
        document.getElementById('mfaTexto').textContent = 'Escribe el número de 6 dígitos de tu aplicación de autenticación.';
    }
    input.value = ''; msg.textContent = '';
    modal.classList.remove('hidden');
    return new Promise((resolve) => {
        document.getElementById('mfaConfirmar').onclick = async () => {
            try { await mfaVerificar(factorId, input.value.trim()); modal.classList.add('hidden'); resolve(true); }
            catch (e) { msg.textContent = 'Código incorrecto. Intenta de nuevo.'; }
        };
        document.getElementById('mfaCancelar').onclick = () => { modal.classList.add('hidden'); resolve(false); };
    });
}

// Si la cuenta de la tablet tiene sede, se fija sola y se oculta la pregunta de sede
function aplicarSedeFija() {
    const sede = localStorage.getItem('julie_tablet_sede');
    if (!sede) return;
    setSede(sede);
    document.getElementById('sedeButtons')?.closest('.form-group')?.classList.add('hidden');
}

function loginSuccess(role) {
    if (loginSection) loginSection.classList.add('hidden');
    if (appMain) appMain.classList.remove('hidden');
    applyRoleUI(role);
    aplicarSedeFija();
    switchTab('home');
}

function applyRoleUI(role) {
    const isOwnerOrAdmin = (role === 'admin');
    // 11-dic (orden del Director): CALL CENTER = atención al usuario. Ve historial, historia clínica y garantías (y trabaja las garantías),
    // agrega notas; NO crea fichas, NO borra, NO ve Control ni Estilistas, NO cierra servicios. La base lo impone (es_consulta()).
    const isCC = (role === 'callcenter');
    const verTodo = isOwnerOrAdmin || isCC;

    // 1. Botones de Cabecera
    const headerHistoryBtn = document.getElementById('headerHistoryBtn');
    const btnPdf = document.querySelector('.btn-pdf') || document.getElementById('pdfBtn');
    const changePassBtn = document.getElementById('changePassBtn');

    if (headerHistoryBtn) headerHistoryBtn.style.display = verTodo ? 'inline-flex' : 'none';
    if (btnPdf) btnPdf.style.display = isOwnerOrAdmin ? 'inline-flex' : 'none'; // PDF solo administrador
    // La clave de la cuenta de la sede la cambia solo la administracion (la tablet no la puede cambiar).
    if (changePassBtn) changePassBtn.style.display = 'none';

    // 2. Tarjetas del Menú Principal (Modo Kiosco Tablet)
    const cardHistory = document.getElementById('cardHistory');
    const cardStylists = document.getElementById('cardStylists');
    const cardControl = document.getElementById('cardControl');
    // 11-dic (orden del Director): Control, Historia clínica y Garantías vuelven, SOLO para el administrador (la tableta no las ve;
    // además la base solo entrega esos datos a es_admin). Estaban ocultas desde el 19-nov ("beta simple").
    if (cardControl) cardControl.style.display = isOwnerOrAdmin ? 'flex' : 'none';
    const cardClinica = document.getElementById('cardClinica');
    if (cardClinica) cardClinica.style.display = verTodo ? 'flex' : 'none';
    const cardGarantias = document.getElementById('cardGarantias');
    if (cardGarantias) cardGarantias.style.display = verTodo ? 'flex' : 'none';
    const cardNewFicha = document.getElementById('cardNewFicha');

    // 24-nov: la tablet tambien ve "Fichas de hoy" (solo las de HOY de su sede, solo lectura + notas adicionales)
    if (cardHistory) {
        cardHistory.style.display = 'flex';
        const h = cardHistory.querySelector('h3'); if (h) h.textContent = verTodo ? 'HISTORIAL' : 'FICHAS DE HOY';
        const p = cardHistory.querySelector('p, span:not(:first-child)'); if (p && !verTodo) p.textContent = 'Revisar y agregar nota o foto del después';
    }
    if (cardStylists) cardStylists.style.display = isOwnerOrAdmin ? 'flex' : 'none';

    if (cardNewFicha) {
        cardNewFicha.style.display = isCC ? 'none' : '';
        if (!isOwnerOrAdmin) {
            cardNewFicha.style.gridColumn = '1 / -1';
            cardNewFicha.style.padding = '35px 25px';
        } else {
            cardNewFicha.style.gridColumn = 'span 2';
            cardNewFicha.style.padding = '20px';
        }
    }

    // 3. Barra de Navegación Inferior (Bloquear accesos no autorizados)
    const navHistory = document.getElementById('navItemHistory') || document.querySelector('.nav-item:nth-child(3)');
    const navTeam = document.getElementById('navItemStylists') || document.querySelector('.nav-item:nth-child(4)');
    if (navHistory) navHistory.style.display = 'flex';
    if (navTeam) navTeam.style.display = isOwnerOrAdmin ? 'flex' : 'none';
    // El call center no crea fichas: se oculta "Nuevo" en la barra inferior
    const navNuevo = document.querySelectorAll('.nav-item')[1]; if (navNuevo) navNuevo.style.display = isCC ? 'none' : '';

    // 4. Modal de Éxito: Ocultar PDF en modo Tablet
    const modalPdfBtn = document.getElementById('modalPdfBtn');
    const modalNextFichaBtn = document.getElementById('modalNextFichaBtn');
    const modalActionGroup = document.getElementById('modalActionGroup');

    if (modalPdfBtn) modalPdfBtn.style.display = verTodo ? 'flex' : 'none';
    if (modalActionGroup && !isOwnerOrAdmin) {
        modalActionGroup.style.gridTemplateColumns = '1fr';
    } else if (modalActionGroup) {
        modalActionGroup.style.gridTemplateColumns = '1fr 1fr';
    }

    // 5. Blindaje de Secciones: Ocultar módulos administrativos
    if (!isOwnerOrAdmin) {
        document.getElementById('stylistSection')?.classList.add('hidden');
        document.getElementById('controlSection')?.classList.add('hidden');
    }
    if (!verTodo) {
        document.getElementById('garantiasSection')?.classList.add('hidden');
        document.getElementById('clinicaSection')?.classList.add('hidden');
    }
}

window.openChangePassModal = () => document.getElementById('changePassModal').classList.remove('hidden');
window.closeChangePassModal = () => document.getElementById('changePassModal').classList.add('hidden');

window.processChangePassword = async () => {
    const newPass = document.getElementById('newPassInput').value.trim();
    const name = localStorage.getItem('julie_user_name');
    if (!newPass || newPass.length < 8) { alert('La clave debe tener al menos 8 caracteres.'); return; }

    try {
        await updateStylistPassword(name, '', newPass);
        // La clave nunca se guarda en el navegador: la sesion la maneja Supabase Auth.
        alert('✅ Contraseña actualizada. Úsala en tu próximo ingreso.');
        closeChangePassModal();
    } catch (e) { alert('Error al actualizar clave. Verifica tu contraseña actual.'); }
};

if (document.getElementById('loginForm')) {
    document.getElementById('loginForm').addEventListener('submit', (e) => { e.preventDefault(); login(); });
}

window.togglePass = function () {
    const campo = document.getElementById('loginPass');
    campo.type = campo.type === 'password' ? 'text' : 'password';
    document.getElementById('toggleLoginPass').textContent = campo.type === 'password' ? 'Mostrar contraseña' : 'Ocultar contraseña';
};

function logout() {
    if (confirm('¿Cerrar sesión segura?')) {
        localStorage.removeItem('julie_session');
        localStorage.removeItem('julie_tablet_sede');
        borrarBorrador();
        cerrarSesion().finally(() => window.location.reload());
    }
}
window.logout = logout;

    // --- Verificación y Restauración Segura de Sesión ---
    const savedSession = localStorage.getItem('julie_session');
    const savedRole = localStorage.getItem('julie_role') || 'tablet';
    if (MODO_ABIERTO && loginSection && appMain) {
        // Modo abierto (sin clave, datos de prueba locales): entra directo como administradora.
        localStorage.setItem('julie_role', 'admin');
        localStorage.setItem('julie_session', 'true');
        localStorage.setItem('julie_user_name', 'Modo abierto');
        sessionStorage.setItem('julie_admin_auth', 'true');
        loginSection.classList.add('hidden');
        appMain.classList.remove('hidden');
        applyRoleUI('admin');
    } else if (!window.__recuperandoClave && savedSession === 'true' && (await haySesion()) && !window.__recuperandoClave && loginSection && appMain) {
        loginSection.classList.add('hidden');
        appMain.classList.remove('hidden');
        // El rol guardado es solo una pista de interfaz y puede ser falsificado desde el inspector:
        // nunca se muestra como 'admin' sin que el servidor confirme la clave de administrador.
        applyRoleUI(savedRole === 'admin' ? 'tablet' : savedRole);
        if (savedRole === 'admin') {
            verifyAdminPasswordSecure()
                .then((ok) => {
                    if (ok && !(Array.isArray(ok) && ok.length === 0)) applyRoleUI('admin');
                    else localStorage.setItem('julie_role', 'tablet');
                })
                .catch(() => localStorage.setItem('julie_role', 'tablet'));
        }
    } else if (loginSection) {
        loginSection.classList.remove('hidden');
        if (appMain) appMain.classList.add('hidden');
    }
    // 11-dic: si se llegó con el enlace de "cambiar contraseña", esa pantalla manda sobre la sesión guardada.
    if (window.__recuperandoClave) window.abrirClaveNueva?.();

// ======================== NAVIGATION ========================
function updateStep(direction) {
    if (direction === 'next') {
        if (!validateStep(currentStep, steps)) return;
        // Paso 5 (estilista): su firma antes de devolver la tablet
        if (currentStep === 5 && !isLocked) {
            const { padTech } = getSignaturePads();
            if (!padTech || padTech.isEmpty()) { alert('⚠️ Falta la firma de la estilista.'); return; }
        }
        // Cambio de manos (orden de la ficha original): paso 1 (datos) -> estilista; paso 5 -> vuelve a la clienta para el consentimiento y la firma
        if ((currentStep === 1 || currentStep === 5) && !isLocked && !window.__entregaOk) {
            const aClienta = currentStep === 5;
            document.getElementById('handoffTitulo').textContent = aClienta ? 'Diagnóstico y procedimiento listos' : '¡Gracias! Tus datos están listos';
            document.getElementById('handoffTexto').textContent = aClienta ? (OTP_OBLIGATORIO ?'Devuelve la tablet a la clienta para que revise su plan, confirme con el código y firme.' : 'Devuelve la tablet a la clienta para que revise su plan y firme.') : 'Ahora entrega la tablet a tu estilista para continuar con el diagnóstico de tu cabello.';
            document.getElementById('handoffBoton').textContent = aClienta ? 'Soy la clienta · Revisar y firmar' : 'Soy la estilista · Continuar';
            document.getElementById('handoffModal')?.classList.remove('hidden');
            return;
        }
        window.__entregaOk = false;
        currentStep++;
    } else if (direction === 'prev') {
        currentStep--;
    } else if (direction === 'init') {
        currentStep = 1;
    }
    // 'jump' — currentStep already set externally

    steps.forEach((s, i) => s.classList.toggle('active', i === currentStep - 1));
    document.querySelectorAll('.btn-step').forEach((b, i) => b.classList.toggle('active', i === currentStep - 1));
    if (nextBtn) nextBtn.classList.toggle('hidden', currentStep === totalSteps);
    if (saveBtn) {
        if (isLocked) saveBtn.classList.add('hidden');
        else saveBtn.classList.toggle('hidden', currentStep !== totalSteps);
    }
    if (prevBtn) prevBtn.classList.toggle('hidden', currentStep === 1);
    // 10-dic-2026 (Ley 1581): mientras la clienta tiene la tablet (pasos 1 y 6) no ve menú, Historial ni datos de otras clientas
    document.body.classList.toggle('modo-clienta', !isLocked && (currentStep === 1 || currentStep === 6));
    document.getElementById('progressBar')?.style.setProperty('--progress', (currentStep / totalSteps * 100) + '%');
    document.getElementById('currentStepNum').innerText = currentStep;
    window.scrollTo(0, 0);

    if (currentStep === 5 || currentStep === 6) {
        const g = pintarGarantia();
        if (currentStep === 6) pintarResumenFirma(g.corto);
        window.ajustarCamposPorServicio?.(); // también tras recuperar un borrador
        if (currentStep === 5) window.recalcularPrecio?.();
    }
    if (currentStep === 5 || currentStep === 6) {
        // Marketing: AddPaymentInfo en TikTok al llegar a firmas
        if (false /* rastreador quitado 18-nov */) {
            ttq.track('AddPaymentInfo', {
                contents: [{
                    content_id: 'diagnostico_final',
                    content_name: 'Consentimiento y Firmas',
                    content_type: 'product'
                }]
            });
        }
        setTimeout(() => {
            initSignatures();
            if (isLocked && window.lastViewedFicha) {
                loadSignaturesFromData(window.lastViewedFicha);
            }
        }, 400);
    }
}

// 10-dic-2026: garantía según el servicio y la política publicada (alisado 20 días, terapias 7; si es visita de garantía, la del folio de origen)
function garantiaActual() {
    const proc = document.getElementById('procedimientoInput')?.value || '';
    const esGarantia = (document.getElementById('motivo_visitaInput')?.value || '') === 'Garantía';
    return garantiaDeFicha(proc, esGarantia ? window.currentLastFicha : null);
}
function pintarGarantia() {
    const g = garantiaActual();
    const gt = document.getElementById('garantiaTexto');
    if (gt) gt.innerHTML = esc(g.texto) + ' Cubre defectos del procedimiento o de los productos en nuestros locales; no cubre las exclusiones de la política.' + (g.avisos.length ? `<br><strong style="color:#c0392b;">⚠️ ${g.avisos.map(esc).join('<br>⚠️ ')}</strong>` : '');
    return g;
}
document.getElementById('step5')?.addEventListener('click', () => setTimeout(pintarGarantia, 0));

window.verHistoriaClinica = (doc) => { abrirClinicaDe(doc); switchTab('clinica'); };

// 11-dic-2026: valor acordado, recargo y abono (la clienta los ve antes de firmar y quedan en la prueba del consentimiento)
const soloDigitos = (s) => String(s || '').replace(/\D/g, '');
const pesos = (n) => '$' + Number(n || 0).toLocaleString('es-CO');
window.formatearPesos = (el) => { const d = soloDigitos(el.value); el.value = d ? Number(d).toLocaleString('es-CO') : ''; if (el.id === 'valorAcordadoInput') window.actualizarMotivoPrecio?.(); };

// 11-dic-2026 (idea del Director): PRECIO SUGERIDO según servicio, largo (puntos del cuerpo como en la web), recargo, afro y Addi.
// La ficha sugiere; la estilista confirma o cambia (y dice por qué). Ver js/precios.js.
let __tablaPrecios = null;
window.actualizarMotivoPrecio = () => {
    const sug = window.__precioSugerido;
    const valor = Number(soloDigitos(document.getElementById('valorAcordadoInput')?.value));
    const g = document.getElementById('motivoPrecioGroup');
    if (!g) return;
    const pide = !!sug && valor > 0 && valor !== sug;
    g.classList.toggle('hidden', !pide);
    if (!pide) { const s = document.getElementById('motivoPrecioInput'); if (s) s.value = ''; g.classList.remove('error'); }
};
window.usarPrecioSugerido = () => {
    const sug = window.__precioSugerido; const el = document.getElementById('valorAcordadoInput');
    if (!sug || !el) return;
    el.value = Number(sug).toLocaleString('es-CO'); el.dispatchEvent(new Event('input', { bubbles: true }));
    el.closest('.form-group')?.classList.remove('error');
    window.actualizarMotivoPrecio();
};
window.recalcularPrecio = async () => {
    const box = document.getElementById('precioSugeridoBox');
    if (!box) return;
    try {
        if (!__tablaPrecios) __tablaPrecios = await cargarPrecios();
        const v = (id) => (document.getElementById(id)?.value || '').trim();
        const procs = v('procedimientoInput').split(',').map((s) => s.trim()).filter(Boolean);
        const afro = /^4/.test(v('hairTypeInput'));
        const addi = v('addiInput') === 'Si';
        const auto = v('densidadInput') === 'Abundante' || v('longitudInput') === 'Debajo de la cintura';
        // El recargo lo propone el diagnóstico (abundante o debajo de la cintura); si la estilista lo cambia, manda lo suyo
        if (procs.length && (!v('recargoInput') || v('recargoInput') === window.__recargoAutoValor)) {
            const nuevo = auto ? 'Si' : 'No';
            if (v('recargoInput') !== nuevo) { window.__recargoAutoValor = nuevo; window.setChip('recargo', nuevo); return; }
            window.__recargoAutoValor = nuevo;
        }
        const r = sugerirPrecio(__tablaPrecios, { procedimientos: procs, longitud: v('longitudInput'), recargo: v('recargoInput') === 'Si', afro, addi });
        const completo = r.aplica && r.total != null && !r.sinPrecio.length;
        window.__precioSugerido = completo ? r.total : null;
        window.__precioInfo = completo ? { fuente: r.fuente, version: r.version, lineas: r.lineas } : null;
        if (!procs.length) { box.classList.add('hidden'); box.innerHTML = ''; }
        else {
            const pesosTxt = (n) => '$' + Number(n).toLocaleString('es-CO');
            const lineas = r.lineas.map((l) => `<div style="display:flex; justify-content:space-between; gap:10px;"><span>${esc(l.servicio)}${l.nota ? ` <span style="color:#777;">(${esc(l.nota)})</span>` : ''}</span><strong>${pesosTxt(l.precio)}</strong></div>`).join('');
            const avisos = r.avisos.map((a) => `<div style="color:#8a5a00; margin-top:6px;">⚠️ ${esc(a)}</div>`).join('');
            const falta = !v('longitudInput') && procs.some((s) => (__tablaPrecios.servicios[s] || {}).por_largo) ? '<div style="color:#8a5a00; margin-top:6px;">⚠️ Falta el largo del cabello (paso 2) para calcular el alisado.</div>' : '';
            box.innerHTML = (lineas ? `<strong style="color:#1b5e20;">PRECIO SUGERIDO</strong>${lineas}` : '<strong style="color:#8a5a00;">SIN PRECIO SUGERIDO</strong>')
                + (completo ? `<div style="display:flex; justify-content:space-between; margin-top:6px; padding-top:6px; border-top:1px solid #cfe8d3;"><strong>Total sugerido</strong><strong>${pesosTxt(r.total)}</strong></div><button type="button" onclick="usarPrecioSugerido()" style="margin-top:8px; width:100%; background:#1b5e20; color:#fff; border:none; padding:12px; border-radius:10px; font-weight:bold; cursor:pointer;">USAR ${pesosTxt(r.total)}</button><div style="color:#777; margin-top:6px; font-size:0.72rem;">Fuente: ${esc(r.fuente)} · tabla ${esc(r.version)}. Tú confirmas o cambias el valor.</div>` : '')
                + avisos + falta;
            box.classList.remove('hidden');
        }
        window.actualizarMotivoPrecio();
    } catch (e) { console.warn('precio sugerido', e); }
};
function planAcordado() {
    const valor = Number(soloDigitos(document.getElementById('valorAcordadoInput')?.value));
    const abono = Number(soloDigitos(document.getElementById('abonoInput')?.value));
    return { valor, abono, saldo: Math.max(valor - abono, 0), recargo: document.getElementById('recargoInput')?.value || '' };
}
window.planAcordado = planAcordado;

// 11-dic: botones que llenan los cuadros de texto (menos escribir en el iPad)
window.agregarTexto = (name, txt, esTiempo = false) => {
    const el = document.querySelector(`[name="${name}"]`);
    if (!el || el.readOnly || el.disabled) return;
    const actual = el.value.trim();
    if (/^ningun/i.test(txt)) el.value = txt;
    else if (esTiempo) el.value = actual && !/^ningun/i.test(actual) ? `${actual} ${txt}` : actual;
    else el.value = !actual || /^ningun/i.test(actual) ? txt : `${actual}, ${txt}`;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.closest('.form-group')?.classList.remove('error');
};

// 11-dic (Director): la estilista firma CADA ficha, por seguridad. No se guarda ninguna firma en la tableta;
// se borran las que una prueba anterior hubiera dejado.
try { Object.keys(localStorage).filter((k) => k.startsWith('julie_firma_')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* sin acceso */ }

// Resumen que la clienta lee antes de firmar al final (lo acordado con la estilista)
function pintarResumenFirma(venceTxt) {
    const box = document.getElementById('resumenFirma');
    if (!box) return;
    const v = (id) => (document.getElementById(id)?.value || '').trim();
    const esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const sel = document.getElementById('responsableInput');
    const estilista = sel && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex].text : '';
    const alertas = [];
    if (v('alergiasInput') === 'Si') alertas.push('Alergias a productos' +(document.querySelector('[name="alergias_descripcion"]')?.value ? ': ' + document.querySelector('[name="alergias_descripcion"]').value : ''));
    const fila = (k, val) => `<div class="rf-fila"><span>${k}</span><strong>${esc(val || '—')}</strong></div>`;
    const plan = planAcordado();
    // 11-dic: la clienta ya no repite lo que la estilista anotó: "¿químicos previos?" se marca solo (ella puede cambiarlo)
    if (!v('consentQuimicosInput')) {
        const pq = (document.querySelector('[name="procesos_quimicos"]')?.value || '').trim();
        if (pq) window.setChip('consentQuimicos', /^ningun/i.test(pq) ? 'No' : 'Si');
    }
    // 11-dic (prueba como clienta): menor de edad = sin casillas de publicidad y el nombre del tutor no se escribe dos veces
    const menor = parseInt(v('edadInput')) < 18;
    document.getElementById('opcionalesBox')?.classList.toggle('hidden', menor);
    if (menor) {
        ['marketingCheckbox', 'photoPublicCheckbox'].forEach((id) => { const c = document.getElementById(id); if (c) c.checked = false; });
        const tn = document.getElementById('tutorNameInput');
        if (tn && !tn.value.trim()) tn.value = (document.getElementById('tutorInput')?.value || '').trim();
    }
    // 11-dic: los bloques visibles se numeran seguidos (antes saltaba de 3 a 5 si no se usa el código)
    let nBloque = 0;
    document.querySelectorAll('#step6 .firma-bloque').forEach((b) => { const s = b.querySelector('.fb-titulo span'); if (s && b.offsetParent !== null && !b.classList.contains('hidden')) s.textContent = String(++nBloque); });
    // 11-dic: el punto 8 del consentimiento dice lo que la clienta declaró (antes decía "sin alergias" aunque las tuviera)
    const txt8 = document.getElementById('consentAlergiasTxt');
    if (txt8) {
        const det = (document.querySelector('[name="alergias_descripcion"]')?.value || '').trim();
        txt8.textContent = v('alergiasInput') === 'Si'
            ? `Declaré que tengo alergias a productos capilares o cosméticos${det ? ' (' + det + ')' : ''}; mi estilista lo registró y lo tuvo en cuenta. Declaro que no tengo dermatitis severa, caída de cabello patológica ni tratamientos recientes distintos a los que informé, y que avisaré de inmediato cualquier ardor, picazón o reacción durante o después del procedimiento.`
            : 'Declaro que no tengo antecedentes de alergias a productos capilares, dermatitis severa, caída de cabello patológica o tratamientos recientes que puedan afectar los resultados.';
    }
    // 11-dic (Director): el consentimiento se arma solo con el/los procedimientos elegidos
    const cons = consentimientoPara(v('procedimientoInput'));
    const poner = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
    poner('consTitulo', cons.titulo); poner('consInfo', cons.informacion); poner('consExpect', cons.expectativas);
    poner('consGarantia', cons.garantia); poner('consDecl', cons.declaracion);
    poner('poscGarantia', cons.garantia); // la política de garantía también se muestra junto a los poscuidados (11-dic, Director)
    box.innerHTML =
        fila('Clienta', document.querySelector('[name="nombre_completo"]')?.value) +
        fila('Sede', v('sedeInput')) +
        fila('Estilista', estilista) +
        fila('Procedimiento', v('procedimientoInput').split(',').map(s => s.trim()).filter(Boolean).join(' · ')) +
        // 11-dic: el objetivo de liso solo aplica si hay un alisado (en una terapia confundía a la clienta)
        (v('procedimientoInput').split(',').map((s) => s.trim()).some((s) => /alisado|retoque/i.test(s)) ? fila('Objetivo de liso acordado', v('porcentajeInput')) : '') +
        fila('Garantía', venceTxt) +
        fila('Valor total del servicio', plan.valor ? pesos(plan.valor) + (plan.recargo === 'Si' ? ' (incluye recargo por cabello largo o abundante)' : '') : '') +
        (plan.abono ? fila('Abono recibido', pesos(plan.abono)) + fila('Saldo por pagar', pesos(plan.saldo)) : '') +
        (alertas.length ? `<div class="rf-alerta">Declaraste: ${esc(alertas.join(' · '))}. Tu estilista lo tuvo en cuenta.</div>` : '');
}

// Una sola casilla visible: "He leído y acepto" cubre plan, datos (Ley 1581) y firma electrónica (Ley 527),
// que quedan registrados por separado en la evidencia. Publicidad y fotos siguen siendo opcionales aparte.
function sincronizarAcepto() {
    const ok = !!document.getElementById('authCheckbox')?.checked;
    ['planTrabajoCheckbox', 'datosCheckbox', 'acuerdoFirmaCheckbox'].forEach(id => { const c = document.getElementById(id); if (c) c.checked = ok; });
}
document.getElementById('authCheckbox')?.addEventListener('change', sincronizarAcepto);

window.confirmarEntregaTablet = () => {
    document.getElementById('handoffModal')?.classList.add('hidden');
    // 11-dic: la estilista recibe la tablet = empieza el diagnóstico (horas de silla reales)
    const hi = document.getElementById('horaInicioInput');
    if (hi && !hi.value && currentStep === 1) hi.value = new Date().toISOString();
    window.__entregaOk = true;
    updateStep('next');
    window.__entregaOk = false;
};

// 10-dic-2026: autoguardado de la ficha a medias (si el iPad se bloquea o iOS cierra la app, no se pierde)
let __tAuto = null;
const autoguardar = () => { clearTimeout(__tAuto); __tAuto = setTimeout(() => { if (!isLocked && !window.__fichaGuardada && !document.querySelector('.form-wrapper')?.classList.contains('hidden')) guardarBorrador(form, currentStep); }, 400); };
['input', 'change', 'click'].forEach((ev) => form?.addEventListener(ev, autoguardar));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && !isLocked && !window.__fichaGuardada && !document.querySelector('.form-wrapper')?.classList.contains('hidden')) guardarBorrador(form, currentStep); });

if (nextBtn) nextBtn.addEventListener('click', () => updateStep('next'));
if (prevBtn) prevBtn.addEventListener('click', () => updateStep('prev'));

// Deja el formulario COMPLETAMENTE limpio: form.reset() no borra los campos ocultos de los chips (heredaban la ficha anterior).
function limpiarFormulario() {
    form.reset();
    form.querySelectorAll('input[type="hidden"]').forEach((h) => { h.value = ''; });
    window.ajustarCamposPorServicio?.();
    lockForm(false, form);
    isLocked = false;
    window.isLocked = false;
    window.lastViewedFicha = null;
    window.__fichaGuardada = false;
    window.currentLastFicha = null;
    window.__idCliente = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); // 1 formulario = 1 ficha
    destroyPads();
    resetOtp();
    ['previewAntes', 'previewDespues', 'previewObsDiag', 'previewObsCarac', 'previewObsCuero', 'previewExtra', 'previewVideo'].forEach((id) => { const e = document.getElementById(id); if (e) e.innerHTML = ''; });
    const lbl = document.getElementById('hairTypeSelectedLabel'); if (lbl) lbl.innerText = 'Ningún patrón seleccionado';
    const fl = document.getElementById('currentFolioNum'); if (fl) fl.innerText = 'se asigna al guardar';
    document.getElementById('alergiasDescGroup')?.classList.add('hidden');
    window.__precioSugerido = null; window.__precioInfo = null; window.__recargoAutoValor = null;
    document.getElementById('precioSugeridoBox')?.classList.add('hidden');
    document.getElementById('motivoPrecioGroup')?.classList.add('hidden');
    document.getElementById('clinicalBackgroundArea')?.classList.add('hidden');
    document.getElementById('motivoVisitaGroup')?.classList.add('hidden');
    document.getElementById('headerHistoryBtn')?.classList.add('hidden');
    const vb = document.getElementById('visitTypeBadge'); if (vb) { vb.innerText = 'NUEVA CLIENTE'; vb.className = 'visit-badge'; }
    window.__olvidarCedula?.();
    document.querySelectorAll('.chip.active, .chip-sm.active, .btn-hair.active, .btn-option.active').forEach((c) => c.classList.remove('active'));
    document.querySelectorAll('.form-group.error, .form-group.valid').forEach((g) => g.classList.remove('error', 'valid'));
    aplicarSedeFija();
}

// ======================== TAB SWITCHING ========================
window.switchTab = function (tab) {
    window.scrollTo(0, 0);
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    document.querySelector('.form-wrapper')?.classList.add('hidden');
    document.querySelector('.form-footer')?.classList.add('hidden');
    homeSection?.classList.add('hidden');
    historySection?.classList.add('hidden');
    stylistSection?.classList.add('hidden');
    controlSection?.classList.add('hidden');
    garantiasSection?.classList.add('hidden');
    clinicaSection?.classList.add('hidden');
    document.querySelector('.progress-container')?.classList.add('hidden');
    document.querySelector('.btn-back')?.classList.add('hidden');
    document.body.classList.remove('modo-clienta');

    if (tab === 'home') {
        homeSection?.classList.remove('hidden');
    } else if (tab === 'new' && localStorage.getItem('julie_role') === 'callcenter') {
        alert('🔒 El call center no crea fichas. Usa Historial, Historia clínica o Garantías.');
        homeSection?.classList.remove('hidden');
    } else if (tab === 'new') {
        // Marketing: ViewContent y AddToCart en TikTok al iniciar nueva ficha
        if (false /* rastreador quitado 18-nov */) {
            ttq.track('ViewContent', {
                contents: [{
                    content_id: 'nuevo_folio',
                    content_name: 'Nueva Ficha Técnica',
                    content_type: 'product'
                }]
            });
            ttq.track('AddToCart', {
                contents: [{
                    content_id: 'nuevo_folio',
                    content_name: 'Nueva Ficha Técnica',
                    content_type: 'product'
                }],
                value: 0,
                currency: 'COP'
            });
        }

        document.querySelector('.form-wrapper')?.classList.remove('hidden');
        document.querySelector('.form-footer')?.classList.remove('hidden');
        document.querySelector('.progress-container')?.classList.remove('hidden');
        document.querySelector('.btn-back')?.classList.remove('hidden');
        document.querySelectorAll('.nav-item')[1]?.classList.add('active');
        
        limpiarFormulario();
        window.__entregaOk = false;

        currentStep = 1;
        updateStep('init');
        const pendiente = leerBorrador();
        Promise.resolve(loadInitialData()).finally(() => {
            if (!pendiente) return;
            if (confirm(textoOferta(pendiente))) {
                aplicarBorrador(form, pendiente);
                currentStep = Math.min(Math.max(parseInt(pendiente.paso) || 1, 1), totalSteps);
                updateStep('jump');
            } else {
                borrarBorrador();
            }
        });
    } else if (tab === 'history') {
        // La tablet ve SOLO las fichas de HOY de su sede (lo controla la base); el administrador ve todas.
        const role = localStorage.getItem('julie_role');
        const aviso = document.getElementById('avisoHistorialHoy');
        if (aviso) aviso.classList.toggle('hidden', role === 'admin' || role === 'callcenter');
        historySection?.classList.remove('hidden');
        document.querySelectorAll('.nav-item')[2]?.classList.add('active');
        document.querySelector('.btn-back')?.classList.remove('hidden');
        renderHistory();
    } else if (tab === 'clinica') {
        if (!['admin', 'callcenter'].includes(localStorage.getItem('julie_role'))) {
            alert('🔒 Acceso restringido. Solo la administración y el call center pueden ver la historia clínica.');
            homeSection?.classList.remove('hidden');
            return;
        }
        clinicaSection?.classList.remove('hidden');
        document.querySelector('.btn-back')?.classList.remove('hidden');
        renderClinica();
    } else if (tab === 'garantias') {
        if (!['admin', 'callcenter'].includes(localStorage.getItem('julie_role'))) {
            alert('🔒 Acceso restringido. Solo la administración y el call center pueden ver las garantías.');
            homeSection?.classList.remove('hidden');
            return;
        }
        garantiasSection?.classList.remove('hidden');
        document.querySelector('.btn-back')?.classList.remove('hidden');
        renderGarantias();
    } else if (tab === 'control') {
        if (localStorage.getItem('julie_role') !== 'admin') {
            alert('🔒 Acceso restringido. Solo la administración puede ver el control.');
            homeSection?.classList.remove('hidden');
            return;
        }
        controlSection?.classList.remove('hidden');
        document.querySelector('.btn-back')?.classList.remove('hidden');
        window.controlTab('accesos');
    } else if (tab === 'stylists') {
        stylistSection?.classList.remove('hidden');
        document.querySelectorAll('.nav-item')[3]?.classList.add('active');
        document.querySelector('.btn-back')?.classList.remove('hidden');
        renderStylists();
    }
};

// Saltar a un paso: hacia atras siempre; hacia adelante solo si TODOS los pasos intermedios estan completos
// (antes se podian saltar campos obligatorios). Mientras se ve una ficha guardada se puede navegar libre (solo lectura).
window.jumpToStep = (step) => {
    if (document.querySelector('.form-wrapper')?.classList.contains('hidden')) return;
    if (step > currentStep && !isLocked) {
        for (let s = currentStep; s < step; s++) {
            if (!validateStep(s, steps)) { currentStep = s; updateStep('jump'); return; }
        }
    }
    currentStep = step;
    updateStep('jump');
};

if (searchInput) searchInput.addEventListener('input', (e) => renderHistory(e.target.value.trim()));
if (stylistSearchInput) stylistSearchInput.addEventListener('input', (e) => renderStylists(e.target.value.trim()));

// ======================== HISTORY ========================
async function renderHistory(filter = '') {
    const listEl = document.getElementById('historyList');
    if (!listEl) return;
    listEl.innerHTML = '<div class="loading-spinner">Cargando folios...</div>';
    try {
        const passcode = sessionStorage.getItem('julie_pass_token') || 'none';
        const history = await fetchHistory(passcode);
        if (!history || history.length === 0) { 
            listEl.innerHTML = '<div class="empty-msg" style="text-align:center; padding:40px; color:#888;"><i data-lucide="database-backup" style="width:40px; height:40px; margin-bottom:10px;"></i><p>No hay fichas registradas en la base de datos.</p></div>'; 
            if (window.lucide) window.lucide.createIcons();
            return; 
        }
        
        const filterNorm = filter.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const filtered = history.filter(item => {
            const nom = (item.nombre_completo || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const doc = String(item.numero_documento || '');
            const fol = String(item.consecutivo || '');
            return nom.includes(filterNorm) || doc.includes(filterNorm) || fol.includes(filterNorm);
        });

        listEl.innerHTML = '';
        if (filtered.length === 0) {
            listEl.innerHTML = '<p class="empty-msg" style="text-align:center; padding:20px;">No se encontraron resultados para su búsqueda.</p>';
            return;
        }

        filtered.forEach(item => {
            const card = document.createElement('div');
            card.className = 'history-card';
            card.style = 'background: white; padding: 16px; border-radius: 16px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); display: flex; justify-content: space-between; align-items: center; border-left: 5px solid var(--gold-primary); margin-bottom: 10px;';
            const fecha = item.created_at ? new Date(item.created_at).toLocaleDateString('es-CO') : 'Sin fecha';
            
            card.innerHTML = `
                <div style="flex: 1;">
                    <h4 style="margin:0; color: var(--gold-dark); font-size: 1rem;">${esc(item.nombre_completo)}</h4>
                    <p style="margin:3px 0; font-size:0.8rem; color:#666;">Folio: <strong>#${esc(item.consecutivo)}</strong> | Doc: ${esc(item.numero_documento)}</p>
                    <div style="display:flex; gap:10px; margin-top:5px;">
                        <span style="font-size:0.7rem; background:#f0f0f0; padding:2px 8px; border-radius:10px;">${fecha}</span>
                        <span style="font-size:0.7rem; background:rgba(255,61,154,0.1); color:var(--gold-dark); padding:2px 8px; border-radius:10px;">${esc(item.sede || 'Sede Julie')}</span>
                        <span class="estado-servicio" data-folio="${safeId(item.consecutivo)}" data-hoy="${item.created_at && new Date(item.created_at).toDateString() === new Date().toDateString() ? '1' : ''}" style="font-size:0.7rem; padding:2px 8px; border-radius:10px;"></span>
                    </div>
                </div>
                <div style="display:flex; gap:8px;">
                    <button onclick="openFichaDetail('${safeId(item.consecutivo)}')" class="btn-view" title="Ver ficha con fotos y video" style="background:#f8f9fa; border:1px solid #ddd; padding:8px 12px; border-radius:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                    </button>
                    <button onclick="borrarFicha('${safeId(item.consecutivo)}')" class="btn-delete-mini${localStorage.getItem('julie_role') === 'admin' ? '' : ' hidden'}" title="Borrar ficha (solo administrador)" style="background:#fff0f0; border:1px solid #ffcccc; padding:8px 12px; border-radius:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff4d4d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                    <button onclick="directPDF('${safeId(item.consecutivo)}')" class="btn-pdf-list${localStorage.getItem('julie_role') === 'admin' ? '' : ' hidden'}" style="background:var(--gold-gradient); color:white; border:none; padding:8px 12px; border-radius:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/><line x1="10" x2="8" y1="9" y2="9"/></svg>
                    </button>
                </div>`;
            listEl.appendChild(card);
        });
        // 11-dic: estado de cada ficha de HOY (en servicio / terminada / con factura) para que el cierre no se olvide
        listEl.querySelectorAll('.estado-servicio[data-activo="1"]').forEach(async (sp) => {
            try {
                const ns = await fetchNotas(sp.dataset.folio);
                const fin = ns.find((n) => /^SERVICIO TERMINADO/.test(n.texto || ''));
                const fac = ns.some((n) => /^FACTURA SIIGO/.test(n.texto || '') || /factura [A-Za-z]{1,4}-\d/i.test(n.texto || ''));
                if (!fin) { sp.textContent = '⏳ En servicio'; sp.style.cssText += 'background:#fff3cd; color:#856404;'; }
                else if (!fac && !/cobrado \$0\b/.test(fin.texto || '')) { sp.textContent = '🧾 Falta factura'; sp.style.cssText += 'background:#fde2e2; color:#c0392b; font-weight:bold;'; }
                else { sp.textContent = '✅ Cerrada'; sp.style.cssText += 'background:#e3f4e6; color:#1b5e20;'; }
            } catch (e) { /* sin permiso o sin red: no se muestra estado */ }
        });
        window.lucide?.createIcons();
    } catch (e) { 
        console.error('Error renderHistory:', e); 
        listEl.innerHTML = '<div class="error-card" style="padding:20px; color:red; text-align:center;">Error al conectar con Supabase. Verifica tu internet.</div>'; 
    }
}

// ======================== STYLISTS ========================
async function renderStylists(filter = '') {
    const listEl = document.getElementById('stylistList');
    if (!listEl) return;
    listEl.innerHTML = '<div class="loading-spinner">Cargando...</div>';
    try {
        const passcode = sessionStorage.getItem('julie_pass_token') || 'none';
        const stylists = await fetchStylistsSecure(passcode);
        listEl.innerHTML = '';
        if (!stylists || stylists.length === 0) { 
            listEl.innerHTML = '<p class="empty-msg">No hay estilistas registrados aún.</p>'; 
            return; 
        }
        
        const filterNorm = filter.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const filtered = stylists.filter(s => {
            const nom = (s.nombre || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const tel = String(s.telefono || '');
            const mail = (s.email || '').toLowerCase();
            return nom.includes(filterNorm) || tel.includes(filterNorm) || mail.includes(filterNorm);
        });

        filtered.forEach(s => {
            const item = document.createElement('div');
            item.className = 'stylist-item';
            item.style = 'display: flex; justify-content: space-between; align-items: center; background: white; padding: 12px; border-radius: 12px; margin-bottom: 10px; border-left: 4px solid var(--gold-primary); box-shadow: 0 2px 8px rgba(0,0,0,0.05);';
            item.innerHTML = `
                <div style="flex: 1;">
                    <strong style="display: block; color: var(--gold-dark);">${esc(s.nombre)}</strong>
                    <small style="display: block; color: var(--text-secondary);">${esc(s.sede || 'Sin sede fija')} · ${esc(s.telefono || 'Sin tel')} · ${esc(s.email || 'Sin correo')}</small>
                </div>
                <button onclick="editStylist('${safeId(s.id)}')" title="Editar datos" style="background: #f8f9fa; color: #555; border: 1px solid #ddd; padding: 8px; border-radius: 8px; cursor: pointer; margin-right: 6px;">
                    <i data-lucide="pencil"></i>
                </button>
                <button onclick="deleteStylist('${safeId(s.id)}')" title="Quitar estilista" class="btn-delete-mini" style="background: #fff0f0; color: #ff4d4d; border: 1px solid #ffcccc; padding: 8px; border-radius: 8px; cursor: pointer;">
                    <i data-lucide="trash-2"></i>
                </button>`;
            listEl.appendChild(item);
        });
        window.lucide?.createIcons();
    } catch (e) { 
        console.error('Error renderStylists:', e); 
        listEl.innerHTML = `
            <div class="error-card" style="padding:20px; text-align:center; color:var(--error);">
                <p><strong>Error al cargar equipo</strong></p>
                <small>${esc(e.message || 'Error de conexión o base de datos')}</small>
                <p style="font-size:0.75rem; margin-top:10px;">Asegúrate de haber actualizado la tabla en Supabase.</p>
            </div>`; 
    }
}

window.deleteStylist = async (id) => { 
    if (confirm('¿Eliminar estilista?')) { 
        const passcode = sessionStorage.getItem('julie_pass_token') || 'none';
        await deleteStylistDb(id, passcode); 
        renderStylists(); 
        loadInitialData(); 
    } 
};
window.borrarFicha = async (consecutivo) => {
    if (!confirm(`¿BORRAR la ficha #${consecutivo}? Se eliminan también sus fotos y video. Esto NO se puede deshacer.`)) return;
    if (!confirm(`Confirma otra vez: borrar definitivamente el folio #${consecutivo}.`)) return;
    try {
        const ok = await deleteFichaDb(consecutivo);
        if (!ok) { alert('No se encontró la ficha.'); return; }
        alert(`Ficha #${consecutivo} borrada.`);
        renderHistory(searchInput?.value.trim() || '');
    } catch (e) { console.error(e); alert('No se pudo borrar: ' + (e.message || 'solo el administrador con verificación en 2 pasos puede borrar.')); }
};
window.editStylist = async (id) => {
    try {
        const lista = await fetchStylistsSecure();
        const s = lista.find((x) => String(x.id) === String(id));
        if (!s) { alert('No se encontró la estilista.'); return; }
        const nombre = prompt('Nombre de la estilista:', s.nombre || ''); if (nombre === null) return;
        if (!nombre.trim()) { alert('El nombre es obligatorio.'); return; }
        const telefono = prompt('Teléfono:', s.telefono || ''); if (telefono === null) return;
        const email = prompt('Correo:', s.email || ''); if (email === null) return;
        const sede = prompt(`Sede (${SEDES.map((x) => x.nombre).join(' / ')}). Déjala vacía si trabaja en todas:`, s.sede || ''); if (sede === null) return;
        const sedeOk = sede.trim() ? (SEDES.find((x) => x.nombre.toLowerCase() === sede.trim().toLowerCase())?.nombre) : '';
        if (sede.trim() && !sedeOk) { alert('Sede no válida. Escribe exactamente una de las sedes.'); return; }
        await updateStylistDb(id, { nombre: nombre.trim(), telefono: telefono.trim(), email: email.trim(), sede: sedeOk });
        renderStylists(); loadInitialData();
        alert('Datos actualizados.');
    } catch (e) { console.error(e); alert('No se pudo actualizar: ' + (e.message || '')); }
};
window.addStylist = async () => {
    const name = stylistInput.value.trim(); 
    const phone = document.getElementById('stylistPhoneInput').value.trim();
    const email = document.getElementById('stylistEmailInput').value.trim();
    const sedeSel = document.getElementById('stylistSedeInput')?.value || '';

    if (!name) { alert('El nombre es obligatorio'); return; }
    try {
        const passcode = sessionStorage.getItem('julie_pass_token') || 'none';
        await addStylistDb({ nombre: name, telefono: phone, email: email, sede: sedeSel }, passcode);
        document.getElementById('stylistInput').value = '';
        document.getElementById('stylistPhoneInput').value = '';
        document.getElementById('stylistEmailInput').value = '';
        const ss = document.getElementById('stylistSedeInput'); if (ss) ss.value = '';
        renderStylists();
        loadInitialData();
        alert('Estilista agregada con éxito');
    } catch (e) { alert('Error al agregar'); }
};

// ======================== VIEW FICHA ========================
window.viewFicha = async (consecutivo) => {
    try {
        const passcode = sessionStorage.getItem('julie_pass_token') || 'none';
        const data = await getFichaByConsecutivo(consecutivo, passcode);
        if (!data) { alert('No se encontró la ficha.'); return false; }
        switchTab('new');
        isLocked = true;
        window.isLocked = true;
        lockForm(true, form);

        // Llenar campos del formulario
        for (let key in data) {
            const input = form.querySelector(`[name="${key}"]`);
            if (input) {
                if (input.type === 'checkbox') input.checked = data[key];
                else input.value = (data[key] !== null && typeof data[key] === 'object') ? JSON.stringify(data[key]) : data[key];
            }
            // Activar chips visuales
            if (['longitud', 'crecimiento', 'medios', 'puntas', 'textura', 'elasticidad', 'resistencia', 'porosidad', 'densidad', 'piel', 'lavado', 'dermatitis', 'caida', 'descamacion', 'embarazo', 'alergias', 'procedimiento', 'porcentaje'].includes(key) && data[key]) {
                setChip(key, data[key]);
            }
        }
        if (data.sede) setSede(data.sede);
        const lblFolio = document.getElementById('currentFolioNum');
        if (lblFolio && data.consecutivo) lblFolio.innerText = '#' + data.consecutivo;
        if (data.tipo_cabello) {
            const code = data.tipo_cabello.split(':')[0]?.trim() || '';
            setHairType(code, data.tipo_cabello);
        }
        // Fotos y video: enlaces firmados temporales (solo el administrador puede pedirlos)
        const m = await urlsDeFicha(data).catch((e) => { console.error('urlsDeFicha', e); return null; });
        const put = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
        // crossorigin: la misma foto se reutiliza para el PDF (sin esto el navegador puede negarla desde su caché y el PDF sale sin ella)
        const imgTag = (u, cls = '') => `<img src="${safeUrl(u)}" crossorigin="anonymous" ${cls ? `class="${cls}"` : 'style="width:100%; border-radius:12px;"'} onclick="window.open(this.src,'_blank')">`;
        const tec = /^Técnica (Completa|Mixta)/.exec(data.tecnica_utilizada || '');
        if (tec) setChip('tecnica', tec[1]);
        if (m) {
            if (m.foto_antes_url) put('previewAntes', imgTag(m.foto_antes_url));
            if (m.foto_despues_url) put('previewDespues', imgTag(m.foto_despues_url));
            if (m.foto_obs_diag_url) put('previewObsDiag', imgTag(m.foto_obs_diag_url));
            if (m.foto_obs_carac_url) put('previewObsCarac', imgTag(m.foto_obs_carac_url));
            if (m.foto_obs_cuero_url) put('previewObsCuero', imgTag(m.foto_obs_cuero_url));
            if (m.extras.length) put('previewExtra', m.extras.map((u) => imgTag(u, 'preview-thumb')).join(''));
            if (m.video_url) put('previewVideo', `<video src="${safeUrl(m.video_url)}" controls playsinline preload="metadata" style="width:100%; border-radius:8px;"></video>`);
        } else if (data.foto_antes_url || data.foto_despues_url) {
            alert('No se pudieron cargar las fotos (revisa tu conexión). El resto de la ficha sí se muestra.');
        }

        // Marcar autorización como aceptada
        const authCb = document.getElementById('authCheckbox');
        if (authCb) authCb.checked = true;

        window.lastViewedFicha = data;
        updateStep('init');
        return true;
    } catch (e) { console.error(e); alert('Error al cargar la ficha.'); return false; }
};

// Solo genera el PDF si la ficha pedida se cargó de verdad (antes podía exportar el formulario de OTRA clienta si la consulta fallaba).
window.directPDF = async (consecutivo, opciones = {}) => {
    if (localStorage.getItem('julie_role') !== 'admin') { alert('🔒 El PDF y la copia a la clienta los saca solo la administración.'); return; }
    try {
        const ok = await window.viewFicha(consecutivo);
        if (!ok || String(window.lastViewedFicha?.consecutivo) !== String(consecutivo)) { alert('No se pudo cargar esa ficha: no se generó el PDF.'); return; }
        // Esperar a que se carguen firmas y fotos
        setTimeout(async () => {
            if (String(window.lastViewedFicha?.consecutivo) !== String(consecutivo)) return;
            if (!opciones.copiaClienta) { generatePDF(); return; }
            // Copia para la clienta (solo administración): PDF + texto con garantía y cuidados; se envía por WhatsApp
            const f = window.lastViewedFicha;
            const nombre = String(f.nombre_completo || '').split(' ')[0];
            const g = garantiaDeFicha(f.procedimiento, null, new Date(f.created_at));
            const rs = retoqueSugerido(f.procedimiento);
            const texto = `Hola ${nombre}, te enviamos la copia de tu ficha y consentimiento de tu servicio en Julie Alisados (folio #${f.consecutivo}, ${f.procedimiento || ''}).\n\nGarantía: ${g.corto}.${rs ? `\nTu próximo retoque: ${rs.texto} (el alisado dura de 4 a 6 meses según tu cabello y tus cuidados).` : ''}\nPara solicitarla, escríbenos a este WhatsApp dentro de ese plazo con un video de tu cabello recién lavado y secado con secador, sin plancha, y cuéntanos qué productos usaste.\n\nCuidados: champú y productos sin sal y de pH balanceado; lava tu cabello como mínimo cada 2 días (lo ideal es a diario) y sécalo con secador después de cada lavado; no duermas con el cabello mojado; evita piscina, mar, aguas termales, agua muy caliente y cloro.\n\nPolítica de garantía: https://juliealisados.com/politica-garantia.html`;
            const compartido = await generatePDF({ texto });
            if (compartido === 'cancelado') { alert('Cancelaste "Compartir". La copia todavía NO se envió a la clienta.'); return; }
            if (compartido !== true) {
                const tel = telefonoParaWhatsApp(f.telefono, f.sede);
                window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto + '\n\n(Te adjuntamos el PDF.)')}`, '_blank');
            }
        }, 2200);
    } catch (e) { console.error(e); }
};

// ======================== DOCUMENT LOOKUP ========================
const docInput = document.getElementById('docNumberInput');
if (docInput) {
    // 11-dic (auditoría de GPT): el campo era numérico y Chrome borraba las letras de un pasaporte.
    // Ahora es texto: CC, TI y CE solo dígitos (teclado numérico); pasaporte letras y números.
    const soloNumerico = () => ['CC', 'TI', 'CE'].includes(document.getElementById('docType')?.value || 'CC');
    const ajustarDoc = () => {
        docInput.setAttribute('inputmode', soloNumerico() ? 'numeric' : 'text');
        const limpio = soloNumerico() ? docInput.value.replace(/\D/g, '') : docInput.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
        if (limpio !== docInput.value) docInput.value = limpio;
    };
    docInput.addEventListener('input', ajustarDoc);
    document.getElementById('docType')?.addEventListener('change', ajustarDoc);
    // Campos que la app llenó sola (para poder deshacerlos si cambian la cédula)
    let autollenados = [];
    const limpiarAutollenado = () => {
        autollenados.forEach(({ el, v }) => { if (el.value === v) el.value = ''; });
        autollenados = [];
    };
    const mostrarMotivo = (ver) => {
        const g = document.getElementById('motivoVisitaGroup');
        if (g) g.classList.toggle('hidden', !ver);
        if (!ver) { const m = document.getElementById('motivo_visitaInput'); if (m) m.value = ''; document.querySelectorAll('#motivoVisitaGroup .chip').forEach((c) => c.classList.remove('active')); }
    };
    let ultimaCedula = '';
    window.__olvidarCedula = () => { ultimaCedula = ''; autollenados = []; window.__visitaN = null; }; // ficha nueva: la misma cédula se vuelve a consultar
    const performCheck = async () => {
        const val = docInput.value.trim();
        if (val === ultimaCedula) return;
        const badge = document.getElementById('visitTypeBadge');
        const area = document.getElementById('clinicalBackgroundArea');
        const bgText = document.getElementById('backgroundText');
        const hBtn = document.getElementById('headerHistoryBtn');
        const comoNueva = () => {
            if (badge) { badge.innerText = 'NUEVA CLIENTE'; badge.className = 'visit-badge'; }
            setChip('tipo_cliente', 'Nueva');
            if (area) area.classList.add('hidden');
            if (hBtn) hBtn.classList.add('hidden');
            mostrarMotivo(false);
            window.currentLastFicha = null;
        };
        if (val.length < 5) { ultimaCedula = ''; limpiarAutollenado(); comoNueva(); return; }
        try {
            const info = await existeFolioAnterior(val);
            if (docInput.value.trim() !== val) return; // cambió mientras consultaba
            ultimaCedula = val;
            limpiarAutollenado();
            if (!(info && info.existe)) { comoNueva(); return; }
            const d = await consultarFolioAnterior(val);
            if (docInput.value.trim() !== val || !d) { if (!d) comoNueva(); return; }
            window.currentLastFicha = d;
            if (badge) { badge.innerText = 'CLIENTE RECURRENTE'; badge.className = 'visit-badge recurring'; }
            setChip('tipo_cliente', 'Recurrente');
            window.traerAntecedentes(true);
            mostrarMotivo(true);
            if (area && bgText) {
                area.classList.remove('hidden');
                const nVisita = (Number(info.total) || 1) + 1;
                window.__visitaN = nVisita;
                bgText.innerHTML = `Esta será su <strong>visita ${nVisita}</strong> (${nVisita - 1} folio(s) antes). Último: folio #${esc(d.consecutivo)} del ${new Date(d.created_at).toLocaleDateString('es-CO')} (${esc(d.procedimiento || 'sin servicio')}).<br>
                    Nombre en ese folio: <strong>${esc(d.nombre_completo || '—')}</strong>. Si no es ella, revisa la cédula del paso 1.<br>
                    Sus antecedentes (químicos, terapias, alergias) se llenaron solos: revísalos con ella.<br>
                    <button type="button" onclick="consultarFolioPrevio()" style="margin-top:10px; background:var(--gold-dark); color:white; border:none; padding:10px 12px; border-radius:8px; font-size:0.8rem; cursor:pointer; width:100%;">
                        📂 VER HISTORIAL DEL CABELLO
                    </button>`;
            }
            if (hBtn) hBtn.classList.remove('hidden');
        } catch (e) { console.error('Recurrence check error:', e); }
    };

    // Se consulta al terminar de escribir la cédula (salir del campo o Enter), no con cada número: así no trae datos de otra persona por una cédula a medias.
    docInput.addEventListener('change', performCheck);
    docInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); performCheck(); } });
    docInput.addEventListener('input', debounce(() => { if (docInput.value.trim().length < 5) performCheck(); }, 400));

    // Garantía o procedimiento nuevo (solo clienta recurrente)
    window.setMotivoVisita = (m) => {
        setChip('motivo_visita', m);
        // Secuencia de folios de la misma clienta: visita N y de qué folio viene (queda en la ficha, el historial y el PDF)
        const dd = window.currentLastFicha;
        setChip('tipo_cliente', 'Recurrente - ' + m + (dd ? ` · visita ${window.__visitaN || 2} · viene del folio #${dd.consecutivo}` : ''));
        const d = window.currentLastFicha;
        const obs = form.querySelector('[name="observaciones_diagnostico"]');
        if (obs && d) {
            const marca = `GARANTÍA DEL FOLIO #${d.consecutivo}. `;
            obs.value = obs.value.replace(marca, '');
            if (m === 'Garantía') obs.value = marca + obs.value;
        }
        // Política publicada: fuera de plazo no se procesa; la re-aplicación de alisado nunca antes de 8 días
        if (m === 'Garantía' && d) {
            const g = garantiaDeFicha('', d);
            alert('GARANTÍA DEL FOLIO #' + d.consecutivo + '\n\n' + g.texto + (g.avisos.length ? '\n\n⚠️ ' + g.avisos.join('\n⚠️ ') : ''));
        }
    };

    // Lógica de Importación de Datos Previos (silencioso = automático al poner la cédula; solo llena campos vacíos)
    window.traerAntecedentes = (silencioso = false) => {
        const data = window.currentLastFicha;
        if (!data) { if (!silencioso) alert('No hay datos previos detectados para esta cliente.'); return; }
        const poner = (name, v) => {
            const el = form.querySelector(`[name="${name}"]`);
            if (!el || !v || el.value.trim()) return;
            el.value = v;
            autollenados.push({ el, v });
        };
        // 10-dic-2026 (Ley 1581): al poner la cédula la clienta tiene la tablet; sus datos personales NO se llenan solos
        // (si alguien escribe una cédula ajena vería nombre y teléfono de otra persona). Solo con el botón de la estilista.
        if (!silencioso) {
            poner('nombre_completo', data.nombre_completo);
            poner('telefono', data.telefono);
            poner('email', data.email);
            poner('edad', data.edad);
            if (data.genero && !document.getElementById('generoInput')?.value) setChip('genero', data.genero);
            monitorMinorSettings();
        }

        const note = `\n[Del folio #${data.consecutivo} del ${new Date(data.created_at).toLocaleDateString('es-CO')}]`;
        if (data.procesos_quimicos) poner('procesos_quimicos', data.procesos_quimicos + note);
        if (data.terapias_capilares) poner('terapias_capilares', data.terapias_capilares + note);
        poner('observaciones_diagnostico', `ÚLTIMO SERVICIO: ${data.procedimiento || '—'} (${data.porcentaje_liso || '—'} liso) el ${new Date(data.created_at).toLocaleDateString('es-CO')}.`);

        if (data.alergias && !document.getElementById('alergiasInput')?.value) setChip('alergias', data.alergias);
        poner('alergias_descripcion', data.alergias_descripcion);

        if (!silencioso) {
            document.getElementById('quickHistoryModal')?.classList.add('hidden');
            alert('✅ Datos personales y antecedentes traídos al folio nuevo. Revisa con la clienta y haz el nuevo diagnóstico capilar.');
        }
    };
}

// Muestra el historial capilar del folio anterior (solo al pulsar el botón) y permite traer los antecedentes al folio nuevo.
window.consultarFolioPrevio = async () => {
    const doc = document.getElementById('docNumberInput')?.value.trim();
    if (!doc || doc.length < 5) { alert('Primero escribe el documento de la clienta.'); return; }
    try {
        const d = await consultarFolioAnterior(doc);
        if (!d) { alert('Esta cédula no tiene folio anterior.'); return; }
        window.currentLastFicha = d;
        const fila = (t, v) => v ? `<p style="margin:3px 0; font-size:0.85rem;"><strong>${t}:</strong> ${esc(v)}</p>` : '';
        const folios = (d.folios || []).map((f) => `<li>#${esc(f.consecutivo)} · ${f.fecha ? new Date(f.fecha).toLocaleDateString('es-CO') : ''} · ${esc(f.procedimiento || '')} · ${esc(f.sede || '')}</li>`).join('');
        const html = `<div style="max-height:60vh; overflow-y:auto; padding:5px;">
            <div style="border:1px solid #eee; border-radius:12px; padding:12px; background:#fafafa;">
                <strong style="color:var(--gold-dark);">Último folio #${esc(d.consecutivo)} · ${new Date(d.created_at).toLocaleDateString('es-CO')}</strong>
                ${fila('Clienta', d.nombre_completo)}${fila('Servicio', d.procedimiento)}${fila('Técnica', d.tecnica_utilizada)}${fila('Resultado liso', d.porcentaje_liso)}${fila('Estilista', d.estilista_responsable)}
                <hr style="margin:8px 0; border:0; border-top:1px solid #eee;">
                ${fila('Patrón de cabello', d.tipo_cabello)}${fila('Longitud', d.longitud)}${fila('Crecimiento', d.estado_crecimiento)}${fila('Medios', d.estado_medios)}${fila('Puntas', d.estado_puntas)}
                ${fila('Textura', d.textura)}${fila('Elasticidad', d.elasticidad)}${fila('Resistencia', d.resistencia)}${fila('Porosidad', d.porosidad)}${fila('Densidad', d.densidad)}
                ${fila('Cuero cabelludo', d.piel_cabelluda)}${fila('Caída', d.caida)}${fila('Descamación', d.descamacion)}${fila('Dermatitis', d.dermatitis)}
                <hr style="margin:8px 0; border:0; border-top:1px solid #eee;">
                ${fila('Procesos químicos', d.procesos_quimicos)}${fila('Terapias capilares', d.terapias_capilares)}
                ${fila('Alergias', d.alergias)}${fila('Detalle alergias', d.alergias_descripcion)}
                ${fila('Observaciones', d.observaciones_diagnostico)}${fila('Obs. características', d.observaciones_caracteristicas)}
            </div>
            <p style="margin:10px 0 4px; font-size:0.8rem; font-weight:bold;">Folios de esta cédula:</p><ul style="margin:0; padding-left:18px; font-size:0.8rem;">${folios}</ul>
            <button type="button" onclick="traerAntecedentes()" style="margin-top:12px; background:var(--gold-gradient); color:white; border:none; padding:12px; border-radius:10px; font-weight:bold; cursor:pointer; width:100%;">
                ⬇️ TRAER DATOS Y ANTECEDENTES AL FOLIO NUEVO
            </button></div>`;
        document.getElementById('quickHistoryBody').innerHTML = html;
        document.getElementById('quickHistoryModal').classList.remove('hidden');
    } catch (e) { console.error(e); alert('No se pudo consultar el folio anterior: ' + (e.message || '')); }
};
window.viewQuickHistory = () => window.consultarFolioPrevio();

window.openFichaDetail = async (consecutivo) => {
    try {
        const passcode = sessionStorage.getItem('julie_pass_token') || 'none';
        const data = await getFichaByConsecutivo(consecutivo, passcode);
        if (!data) return alert('No se encontró la ficha.');

        const body = document.getElementById('fichaDetailBody');
        document.getElementById('detailFichaTitle').innerText = `Detalle Folio #${data.consecutivo}`;
        
        let html = `
            <div style="display: grid; gap: 15px;">
                <div style="background: #FAFAFA; padding: 12px; border-radius: 12px; border: 1px solid var(--border-gold);">
                    <h4 style="color: var(--gold-dark); margin-bottom: 5px; border-bottom: 1px solid var(--gold-light);">DATOS GENERALES</h4>
                    <p><strong>Fecha:</strong> ${esc(data.fecha_diligenciamiento)}</p>
                    <p><strong>Estilista:</strong> ${esc(data.estilista_responsable)}</p>
                    <p><strong>Sede:</strong> ${esc(data.sede)} · <strong>Visita:</strong> ${esc(data.tipo_cliente || '—')}</p>
                    <p><strong>Clienta:</strong> ${esc(data.nombre_completo)} · ${esc(data.telefono || '')}</p>
                    <p><strong>Alergias a productos:</strong> ${esc(data.alergias || '—')}${data.alergias_descripcion ? ': ' + esc(data.alergias_descripcion) : ''}</p>
                </div>
                
                <div style="padding: 10px;">
                    <h4 style="color: var(--gold-dark); margin-bottom: 5px;">DIAGNÓSTICO Y TÉCNICA</h4>
                    <p><strong>Patrón:</strong> ${esc(data.tipo_cabello)}</p>
                    <p><strong>Procedimiento:</strong> ${esc(data.procedimiento)}</p>
                    ${data.tecnica_utilizada ? `<p><strong>Técnica:</strong> ${esc(data.tecnica_utilizada)}</p>` : ''}
                    ${data.porcentaje_liso ? `<p><strong>Objetivo de liso:</strong> ${esc(data.porcentaje_liso)}</p>` : ''}
                    ${(() => { const r = retoqueSugerido(data.procedimiento, data.created_at ? new Date(data.created_at) : new Date()); return r ? `<p><strong>Retoque sugerido:</strong> ${esc(r.texto)}</p>` : ''; })()}
                    ${(() => { try { const ev = typeof data.consent_evidencia === 'string' ? JSON.parse(data.consent_evidencia) : data.consent_evidencia; return ev?.consentimiento_para?.length ? `<p><strong>Consentimiento firmado:</strong> ${esc(ev.consentimiento_para.join(' + '))} <span style="color:#888;">(texto ${esc(ev.version_texto || '')})</span></p>` : ''; } catch (e) { return ''; } })()}
                    ${(() => { try { const ev = typeof data.consent_evidencia === 'string' ? JSON.parse(data.consent_evidencia) : data.consent_evidencia; const pa = ev?.plan_acordado; return pa?.valor_cop ? `<p><strong>Valor acordado:</strong> $${Number(pa.valor_cop).toLocaleString('es-CO')}${pa.incluye_recargo_largo_abundante ? ' (incluye recargo)' : ''}${pa.abono_cop ? ` · abono $${Number(pa.abono_cop).toLocaleString('es-CO')} · saldo $${Number(pa.saldo_cop).toLocaleString('es-CO')}` : ''}</p>` : ''; } catch (e) { return ''; } })()}
                </div>

                <div style="padding: 10px; background: #fafafa; border-radius: 10px;">
                    <h4 style="color: var(--gold-dark); margin-bottom: 5px;">OBSERVACIONES</h4>
                    ${[['Medios / puntas', [data.estado_medios, data.estado_puntas].filter(Boolean).join(' / ')], ['Procesos químicos', data.procesos_quimicos], ['Terapias previas', data.terapias_capilares], ['Porosidad · elasticidad · densidad', [data.porosidad, data.elasticidad, data.densidad].filter(Boolean).join(' · ')], ['Cuero cabelludo', [data.dermatitis && `dermatitis ${data.dermatitis}`, data.caida && `caída ${data.caida}`, data.descamacion && `descamación ${data.descamacion}`].filter(Boolean).join(', ')], ['Diagnóstico', data.observaciones_diagnostico], ['Características', data.observaciones_caracteristicas], ['Cuero (notas)', data.observaciones_cuero]].filter(([, val]) => val && String(val).trim()).map(([k, val]) => `<p${/Heridas o irritación: Sí/.test(String(val)) ? ' style="color:#c0392b; font-weight:bold;"' : ''}><strong>${k}:</strong> ${esc(val)}</p>`).join('') || '<p style="color:#888;">Sin observaciones.</p>'}
                </div>

                <div id="detalleMedia" style="display:grid; gap:10px;"><p style="color:#888;">Cargando fotos y video…</p></div>
                <div id="detalleNotas"></div>
            </div>
        `;

        body.innerHTML = html;
        // 11-dic (Director: "sin filtraciones"): PDF y copia por WhatsApp SOLO para el administrador, desde su panel
        const esAdminPanel = localStorage.getItem('julie_role') === 'admin';
        const bPdf = document.getElementById('btnPdfDetail'), bCopia = document.getElementById('btnCopiaDetail');
        bPdf?.classList.toggle('hidden', !esAdminPanel); bCopia?.classList.toggle('hidden', !esAdminPanel);
        if (esAdminPanel) {
            bPdf.onclick = () => window.directPDF(consecutivo);
            bCopia.onclick = () => window.directPDF(consecutivo, { copiaClienta: true });
        }
        // Fotos y video con enlace firmado temporal
        urlsDeFicha(data).then((m) => {
            const box = document.getElementById('detalleMedia'); if (!box) return;
            const foto = (t, u) => u ? `<div><p style="font-size:0.7rem; font-weight:bold; color:var(--gold-dark); margin:0 0 4px;">${t}</p><img src="${safeUrl(u)}" loading="lazy" style="width:100%; border-radius:8px; cursor:zoom-in;" onclick="window.open(this.src,'_blank')"></div>` : '';
            const fotos = foto('ANTES', m.foto_antes_url) + foto('DESPUÉS', m.foto_despues_url) + foto('DIAGNÓSTICO', m.foto_obs_diag_url) + foto('CARACTERÍSTICAS', m.foto_obs_carac_url) + foto('CUERO CABELLUDO', m.foto_obs_cuero_url) + m.extras.map((u, i) => foto('EXTRA ' + (i + 1), u)).join('');
            const video = m.video_url ? `<div><p style="font-size:0.7rem; font-weight:bold; color:var(--gold-dark); margin:0 0 4px;">VIDEO</p><video src="${safeUrl(m.video_url)}" controls playsinline preload="metadata" style="width:100%; border-radius:8px;"></video></div>` : '';
            box.innerHTML = (fotos ? `<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">${fotos}</div>` : '') + video || '<p style="color:#888;">Esta ficha no tiene fotos ni video.</p>';
        }).catch((e) => { console.error(e); const box = document.getElementById('detalleMedia'); if (box) box.innerHTML = '<p style="color:var(--error);">No se pudieron cargar las fotos (revisa la conexión).</p>'; });
        document.getElementById('fichaDetailModal').classList.remove('hidden');
        pintarNotas(data);
        if (window.lucide) window.lucide.createIcons();
    } catch (e) { console.error(e); alert('Error al cargar detalle.'); }
};

// ---------- NOTAS ADICIONALES (24-nov): la ficha cerrada NO se cambia; se le suman notas con su hora y la foto del después ----------
const horaCol = (iso) => new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
async function pintarNotas(ficha) {
    const box = document.getElementById('detalleNotas');
    if (!box) return;
    box.innerHTML = '<p style="color:#888;">Cargando notas…</p>';
    let notas = [];
    try { notas = await fetchNotas(ficha.consecutivo); } catch (e) { console.error('notas', e); }
    const lista = notas.length ? notas.map((n) => `
        <div style="border:1px solid #eee; border-radius:10px; padding:10px; background:#fff;">
            <p style="margin:0 0 4px; font-size:0.72rem; color:var(--gold-dark); font-weight:bold;">${esc(horaCol(n.creado_en))}${n.autor_nombre ? ' · ' + esc(n.autor_nombre) : ''}</p>
            ${n.texto ? `<p style="margin:0; font-size:0.85rem; white-space:pre-wrap;">${esc(n.texto)}</p>` : ''}
            ${n.foto ? `<img src="${safeUrl(n.foto)}" crossorigin="anonymous" style="width:100%; border-radius:8px; margin-top:6px; cursor:zoom-in;" onclick="window.open(this.src,'_blank')">` : ''}
        </div>`).join('') : '<p style="color:#888; font-size:0.85rem;">Sin notas adicionales.</p>';
    // 11-dic-2026: hora de fin del servicio = una nota "SERVICIO TERMINADO" (la ficha guardada no se toca)
    const MARCA_FIN = 'SERVICIO TERMINADO';
    const fin = notas.find((n) => (n.texto || '').startsWith(MARCA_FIN));
    let inicioIso = null;
    try { const ev = typeof ficha.consent_evidencia === 'string' ? JSON.parse(ficha.consent_evidencia) : ficha.consent_evidencia; inicioIso = ev?.tiempos?.inicio_diagnostico_iso || null; } catch (e) { inicioIso = null; }
    inicioIso = inicioIso || ficha.created_at;
    const duracion = (a, b) => { const m = Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)); return `${Math.floor(m / 60)} h ${m % 60} min`; };
    // 11-dic (Director): la ficha se abre al inicio y la factura sale al final; el cierre amarra las dos (cobrado real, medio de pago y N.º de factura de Siigo)
    let acordado = 0;
    try { const ev = typeof ficha.consent_evidencia === 'string' ? JSON.parse(ficha.consent_evidencia) : ficha.consent_evidencia; acordado = Number(ev?.plan_acordado?.valor_cop) || 0; } catch (e) { acordado = 0; }
    const dinero = (n) => '$' + Number(n || 0).toLocaleString('es-CO');
    const cobradoDe = (t) => { const m = /cobrado \$([\d.]+)/.exec(t || ''); return m ? Number(m[1].replace(/\./g, '')) : null; };
    const facturaDe = (t) => { const m = /factura(?: siigo)?[ :·]*([A-Za-z]{1,4}-\d{1,2}-\d{1,8})/i.exec(t || ''); return m ? m[1].toUpperCase() : null; };
    const notaFactura = notas.find((n) => /^FACTURA SIIGO/.test(n.texto || ''));
    const facturaNo = facturaDe(notaFactura?.texto) || facturaDe(fin?.texto);
    const cobrado = cobradoDe(fin?.texto);
    const inputSt = 'width:100%; padding:12px; border:1px solid #ddd; border-radius:10px; font-size:1rem; box-sizing:border-box;';
    const formFactura = `<div style="display:grid; gap:6px; margin-top:8px;"><label style="font-size:0.78rem; font-weight:bold;">N.º DE FACTURA DE SIIGO (la pone quien factura)</label><input type="text" id="cierreFacturaSolo" placeholder="Ej.: FV-2-5750" autocapitalize="characters" style="${inputSt}"><button type="button" id="btnGuardarFactura" style="background:#37474f; color:#fff; border:none; padding:12px; border-radius:10px; font-weight:bold; cursor:pointer;">GUARDAR N.º DE FACTURA</button></div>`;
    const esCC = localStorage.getItem('julie_role') === 'callcenter'; // el call center ve el cierre, pero no lo hace ni pone facturas
    const bloqueFin = fin
        ? `<div style="padding:10px; border-radius:10px; background:#eef8f0; font-size:0.85rem; margin-bottom:10px;">⏱ Servicio terminado a las ${esc(horaCol(fin.creado_en))} · duración ${esc(duracion(inicioIso, fin.creado_en))} desde el diagnóstico.${cobrado != null ? `<br>💵 Cobrado ${esc(dinero(cobrado))}${acordado ? ` (acordado ${esc(dinero(acordado))})` : ''}${acordado && cobrado !== acordado ? ' <strong style="color:#c0392b;">⚠ distinto de lo acordado</strong>' : ''}${cobrado === 0 ? ` · motivo: ${esc((/sin cobro: ([^·]+)/.exec(fin?.texto || '') || [, '—'])[1].trim())}` : ''}` : ''}<br>${facturaNo ? `🧾 Factura Siigo <strong>${esc(facturaNo)}</strong>` : (cobrado === 0 ? '🧾 Sin cobro: no requiere factura' : '<strong style="color:#c0392b;">🧾 Falta el N.º de factura de Siigo</strong>')}${facturaNo || cobrado === 0 || esCC ? '' : formFactura}</div>`
        : ''; // 11-dic (Director): el cierre del servicio por la estilista NO sirve en la práctica; el cruce con la factura lo hace la IA cada noche
    box.innerHTML = `
        <div style="padding:12px; border-radius:12px; border:1px solid var(--border-gold); background:#fffafd;">
            ${bloqueFin}
            <h4 style="color:var(--gold-dark); margin:0 0 4px;">NOTAS ADICIONALES</h4>
            <p style="font-size:0.72rem; color:#777; margin:0 0 8px;">La ficha original no se modifica. Cada nota queda con su fecha y hora.</p>
            <div style="display:grid; gap:8px;">${lista}</div>
            <div style="margin-top:12px; display:grid; gap:8px;">
                <textarea id="notaTexto" rows="2" maxlength="2000" placeholder="Escribe la nota (ej.: resultado final, recomendaciones). Puedes dictar con el micrófono del teclado."></textarea>
                <label style="font-size:0.8rem; font-weight:bold;">📸 Foto del después (opcional)</label>
                <input type="file" id="notaFoto" accept="image/*">
                <button type="button" id="btnAgregarNota" style="background:var(--gold-gradient); color:white; border:none; padding:12px; border-radius:10px; font-weight:bold; cursor:pointer;">AGREGAR NOTA</button>
            </div>
        </div>`;
    const btnFin = document.getElementById('btnFinServicio');
    if (btnFin) btnFin.onclick = async () => {
        const cob = Number(soloDigitos(document.getElementById('cierreCobrado')?.value));
        const pago = document.getElementById('cierrePago')?.value || '';
        const fac = (document.getElementById('cierreFactura')?.value || '').trim().toUpperCase();
        // 11-dic (auditoría de GPT): un cierre sin cobro es legítimo (garantía, cortesía, abono que cubrió todo) si dice por qué
        const motivo0 = document.getElementById('cierreMotivo0')?.value || '';
        const valorVacio = !String(document.getElementById('cierreCobrado')?.value || '').trim();
        if (valorVacio) { alert('⚠️ Escribe el valor cobrado final (si no se cobró nada, escribe 0 y elige el motivo).'); return; }
        if (!cob && !motivo0) { alert('⚠️ El valor cobrado es $0: elige por qué (garantía, cortesía autorizada o abono que cubrió todo).'); return; }
        if (cob && motivo0) { alert('⚠️ Elegiste un motivo de "no se cobró", pero el valor cobrado no es $0. Revisa.'); return; }
        if (!pago && cob) { alert('⚠️ Elige el medio de pago.'); return; }
        if (fac && !/^[A-Z]{1,4}-\d{1,2}-\d{1,8}$/.test(fac)) { alert('⚠️ El N.º de factura se escribe como en Siigo, por ejemplo FV-2-5750 (o déjalo vacío para agregarlo después).'); return; }
        if (acordado && cob !== acordado && cob > 0 && !confirm(`El valor cobrado (${dinero(cob)}) es distinto del acordado (${dinero(acordado)}). ¿Es correcto?`)) return;
        if (!confirm('¿Marcar que el servicio terminó ahora? Queda la hora y no se puede cambiar.')) return;
        btnFin.disabled = true; btnFin.textContent = '⌛ GUARDANDO…';
        try {
            await agregarNota(ficha.consecutivo, `${MARCA_FIN} · duración ${duracion(inicioIso, new Date())} desde el diagnóstico · cobrado ${dinero(cob)}${cob ? ` · pago ${pago}` : ` · sin cobro: ${motivo0}`}${fac ? ' · factura ' + fac : ''}`, null, ficha.id_cliente, localStorage.getItem('julie_user_name') || '');
            await pintarNotas(ficha);
        } catch (e) {
            console.error(e);
            alert('No se pudo guardar la hora: ' + (e.message || '') + (/sin permiso/.test(e.message || '') ? '\nLa tablet solo puede anotar fichas de HOY de su sede.' : ''));
            btnFin.disabled = false; btnFin.textContent = '⏱ TERMINÉ EL SERVICIO';
        }
    };
    const btnFac = document.getElementById('btnGuardarFactura');
    if (btnFac) btnFac.onclick = async () => {
        const fac = (document.getElementById('cierreFacturaSolo')?.value || '').trim().toUpperCase();
        if (!/^[A-Z]{1,4}-\d{1,2}-\d{1,8}$/.test(fac)) { alert('⚠️ Escríbelo como en Siigo, por ejemplo FV-2-5750.'); return; }
        btnFac.disabled = true; btnFac.textContent = '⌛ GUARDANDO…';
        try {
            await agregarNota(ficha.consecutivo, `FACTURA SIIGO · ${fac}`, null, ficha.id_cliente, localStorage.getItem('julie_user_name') || '');
            await pintarNotas(ficha);
        } catch (e) {
            console.error(e);
            alert('No se pudo guardar la factura: ' + (e.message || ''));
            btnFac.disabled = false; btnFac.textContent = 'GUARDAR N.º DE FACTURA';
        }
    };
    document.getElementById('btnAgregarNota').onclick = async () => {
        const btn = document.getElementById('btnAgregarNota');
        const texto = document.getElementById('notaTexto').value.trim();
        const foto = document.getElementById('notaFoto').files[0] || null;
        if (!texto && !foto) { alert('Escribe una nota o elige la foto del después.'); return; }
        if (foto && foto.size > 50 * 1024 * 1024) { alert('La foto pesa más de 50 MB.'); return; }
        btn.disabled = true; btn.textContent = '⌛ GUARDANDO…';
        try {
            await agregarNota(ficha.consecutivo, texto, foto, ficha.id_cliente, localStorage.getItem('julie_user_name') || '');
            await pintarNotas(ficha);
        } catch (e) {
            console.error(e);
            alert('No se pudo guardar la nota: ' + (e.message || '') + (/sin permiso/.test(e.message || '') ? '\nLa tablet solo puede anotar fichas de HOY de su sede.' : ''));
            btn.disabled = false; btn.textContent = 'AGREGAR NOTA';
        }
    };
}
// Para el PDF: notas con enlace de foto
window.cargarNotasPdf = async (folio) => { try { return await fetchNotas(folio); } catch (e) { return []; } };


window.triggerQuickHistory = () => {
    const doc = document.getElementById('docNumberInput')?.value.trim();
    if (doc && doc.length >= 5) {
        window.viewQuickHistory(doc);
    } else {
        alert('⚠️ Por favor ingresa el documento de la cliente primero en el Paso 1.');
    }
};

// ======================== CONTROL (accesos, copia a Drive, novedades) ========================
const fmtFecha = (iso) => { try { return new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return ''; } };
const ACCION_TXT = { crear_ficha: 'Creó la ficha', ver_ficha: 'Abrió la ficha', registrar_acceso: 'Abrió la ficha' };
const caja = (html, extra = '') => `<div style="background:#fff; padding:12px 14px; border-radius:14px; border:1px solid var(--border-gold); font-size:0.85rem; ${extra}">${html}</div>`;
const SYNC_TXT = { ok: '✔ En Drive', pendiente: '⏳ Pendiente', error: '⚠ Con error', modo_prueba: 'Modo prueba (sin Drive)' };

window.controlFiltro = (f) => { window.__ctlFiltro = f; window.controlTab('accesos'); };
window.controlTab = async (name) => {
    ['Accesos', 'Drive', 'Novedades'].forEach((n) => document.getElementById('ctlBtn' + n)?.classList.toggle('active', n.toLowerCase() === name));
    const body = document.getElementById('controlBody');
    if (!body) return;
    body.innerHTML = caja('Cargando…');
    try {
        if (name === 'accesos') {
            const rows = await fetchBitacora();
            // 11-dic (Director: "no muestra datos que sirvan"): hora de Colombia, QUIÉN (nombre y rol), QUÉ hizo y SOBRE QUÉ ficha, con filtros y conteo de hoy
            const GRUPO = { crear_ficha: 'crear', ver_ficha: 'abrir', registrar_acceso: 'abrir', nota_ficha: 'nota', borrar_ficha: 'borrar' };
            const ACC = { crear_ficha: '🆕 Creó la ficha', ver_ficha: '👁 Abrió la ficha', registrar_acceso: '👁 Abrió la ficha', nota_ficha: '📝 Agregó una nota', borrar_ficha: '🗑 Borró la ficha', cambiar_clave: '🔑 Cambió su clave', consultar_folio_anterior: '🔎 Consultó fichas anteriores de una clienta', historial_por_cedula: '🔎 Abrió la historia de una clienta' };
            const ROL = { admin: 'Administración', tablet: 'Tableta', estilista: 'Estilista', callcenter: 'Call center' };
            const hoyCo = new Date().toLocaleDateString('es-CO', { timeZone: 'America/Bogota' });
            const esHoy = (r) => new Date(r.creado_en).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' }) === hoyCo;
            const filtro = window.__ctlFiltro || 'todo';
            const lista = rows.filter((r) => filtro === 'todo' || (GRUPO[r.accion] || 'otro') === filtro);
            const n = (g) => rows.filter((r) => esHoy(r) && (GRUPO[r.accion] || 'otro') === g).length;
            const chipF = (k, t) => `<button type="button" onclick="controlFiltro('${k}')" class="chip${filtro === k ? ' active' : ''}" style="padding:8px 14px; margin:0 6px 6px 0;">${t}</button>`;
            const resumen = caja(`<strong>Hoy:</strong> ${n('crear')} fichas creadas · ${n('abrir')} aperturas · ${n('nota')} notas · ${n('borrar')} borradas<div style="margin-top:10px;">${chipF('todo', 'Todo')}${chipF('crear', 'Creadas')}${chipF('abrir', 'Aperturas')}${chipF('nota', 'Notas')}${chipF('borrar', 'Borradas')}</div>`, 'background:var(--ivory);');
            const fila = (r) => {
                const q = r.quien ? `${r.quien.nombre || 'Sin nombre'} <span style="color:var(--text-secondary);">(${esc(ROL[r.quien.rol] || r.quien.rol || '')}${r.quien.sede ? ' · ' + esc(r.quien.sede) : ''})</span>` : (r.detalle?.por ? esc(r.detalle.por) : (r.usuario ? `<span style="color:var(--text-secondary);">cuenta ${esc(String(r.usuario).slice(0, 8))}…</span>` : '<span style="color:var(--text-secondary);">sistema</span>'));
                const fi = r.ficha ? ` · <strong>#${esc(r.ficha.consecutivo)}</strong> ${esc(r.ficha.nombre_completo || '')}${r.ficha.sede ? ' · ' + esc(r.ficha.sede) : ''}` : (r.folio ? ` · <strong>#${esc(r.folio)}</strong> <span style="color:var(--text-secondary);">(ficha ya eliminada)</span>` : '');
                const extra = [r.detalle?.con_foto ? 'con foto' : '', r.detalle?.motivo ? 'motivo: ' + r.detalle.motivo : ''].filter(Boolean).join(' · ');
                return caja(`<strong>${esc(ACC[r.accion] || String(r.accion || '').replace(/_/g, ' '))}</strong>${fi}<br>${q}<br><span style="color:var(--text-secondary);">${esc(horaCol(r.creado_en))}${extra ? ' · ' + esc(extra) : ''}</span>`);
            };
            body.innerHTML = resumen + (lista.length ? lista.map(fila).join('') : caja('No hay movimientos de ese tipo.'));
        } else if (name === 'drive') {
            const rows = await fetchSyncDrive();
            const cuenta = (e) => rows.filter((r) => r.drive_sync_estado === e).length;
            const sinDrive = rows.length > 0 && cuenta('ok') === 0;
            const aviso = sinDrive ? caja('<strong>La copia automática a Drive todavía no está activa.</strong> Hoy las fichas viven solo en la base de datos (Supabase). "Pendiente" aquí significa "aún no hay copia", no que algo se haya perdido. Cuando se active, esta pantalla mostrará qué fichas ya están respaldadas en Drive y cuáles fallaron.', 'background:#fff8e1; border-color:#f0d98a;') : '';
            const resumen = aviso + caja(`<strong>${rows.length} fichas</strong> · ✔ ${cuenta('ok')} en Drive · ⏳ ${cuenta('pendiente')} pendientes · ⚠ ${cuenta('error')} con error`, 'background:var(--ivory);');
            body.innerHTML = resumen + (rows.length ? rows.map((r) => caja(`<strong>Folio #${esc(r.consecutivo)}</strong> · ${esc(r.sede || '')}<br><span>${esc(SYNC_TXT[r.drive_sync_estado] || r.drive_sync_estado)}</span>${r.drive_sync_error ? `<br><span style="color:var(--error);">${esc(r.drive_sync_error)}</span>` : ''}<br><span style="color:var(--text-secondary);">${esc(fmtFecha(r.created_at))}</span>`)).join('') : '');
        } else {
            const rows = await fetchNovedades();
            const menor = (r) => parseInt(r.edad, 10) < 18;
            const aceptan = rows.filter((r) => r.autoriza_marketing && !menor(r));
            const nota = caja('Antes de escribir a alguien: que haya aceptado, que no sea menor, que no haya pedido BAJA y que hayan pasado 21 días desde el último envío comercial. Nada se envía sin el OK del Director.', 'background:var(--ivory);');
            const resumen = caja(`<strong>${aceptan.length} de ${rows.length}</strong> aceptan recibir novedades · ${rows.filter((r) => r.autoriza_publicidad && !menor(r)).length} autorizan fotos en publicidad`);
            const fila = (r) => caja(`<strong>#${esc(r.consecutivo)} · ${esc(r.nombre_completo)}</strong>${menor(r) ? ' <em>(menor)</em>' : ''}<br><span style="color:var(--text-secondary);">${esc(r.telefono || '')} · ${esc(r.email || '')}</span><br>Novedades: <strong>${r.autoriza_marketing && !menor(r) ? 'Sí' : 'No'}</strong> · Fotos en publicidad: <strong>${r.autoriza_publicidad && !menor(r) ? 'Sí' : 'No'}</strong>`, r.autoriza_marketing && !menor(r) ? '' : 'opacity:0.7;');
            body.innerHTML = nota + resumen + rows.map(fila).join('');
        }
    } catch (e) {
        body.innerHTML = caja('No se pudo cargar: ' + esc(e.message || 'error'));
    }
};

// ======================== INITIAL DATA ========================
async function loadInitialData() {
    try {
        if (!(await haySesion())) return; // sin sesion no hay nada que pedir a la base
        if (document.getElementById('currentDateTime')) {
            document.getElementById('currentDateTime').value = new Date().toLocaleString('es-CO');
        }
        // El folio lo asigna el servidor al GUARDAR (antes se anunciaba uno que podia no coincidir).
        // Si se esta viendo una ficha ya guardada (bloqueada), no pisar su folio ni su estilista con los datos de una ficha nueva.
        const viendoFicha = !!window.isLocked;

        const stylists = await fetchStylists();
        const drop = document.getElementById('responsableInput');
        if (drop && viendoFicha) {
            const actual = drop.value;
            if (actual && ![...drop.options].some(o => o.value === actual)) {
                const opt = document.createElement('option'); opt.value = actual; opt.textContent = actual; drop.appendChild(opt); drop.value = actual;
            }
        } else if (drop) {
            drop.innerHTML = '<option value="">Seleccione Estilista...</option>';
            if (stylists && stylists.length > 0) {
                stylists.forEach(s => {
                    const opt = document.createElement('option');
                    opt.value = s.nombre;
                    opt.textContent = s.nombre;
                    drop.appendChild(opt);
                });
            } else {
                drop.innerHTML = '<option value="">⚠️ No hay estilistas creados</option>';
            }
        }
    } catch (e) { console.error('Error loadInitialData:', e); }
}



// ======================== GLOBAL BINDINGS ========================
window.setSede = setSede;
window.setHairType = setHairType;
window.setChip = setChip;
window.previewImage = previewImage;
window.clearSignature = (type) => clearSignature(type, isLocked);
window.generatePDF = generatePDF;
window.resetForm = () => window.location.reload();
window.goBack = function () {
    if (document.body.classList.contains('modo-clienta') && !confirm('Esta flecha es para la estilista: sale de la ficha (lo escrito queda guardado para continuar). ¿Salir?')) return;
    if (homeSection && !homeSection.classList.contains('hidden')) {
        if (confirm('¿Salir?')) window.location.reload();
    } else {
        switchTab('home');
    }
};

// ======================== SAVE HANDLER ========================
if (saveBtn) saveBtn.addEventListener('click', async () => {
    sincronizarAcepto();
    for (let s = 1; s <= 6; s++) { if (!validateStep(s, steps)) { currentStep = s; updateStep('jump'); return; } }

    const { padClient, padTech, padTutor } = getSignaturePads();
    if (!padClient || padClient.isEmpty() || !padTech || padTech.isEmpty()) {
        alert('⚠️ Firmas obligatorias. Debes firmar como CLIENTE y como TÉCNICO.');
        return;
    }

    // Validación firma tutor para menores
    const isMinor = parseInt(document.getElementById('edadInput')?.value) < 18;
    if (isMinor && (!padTutor || padTutor.isEmpty())) {
        alert('⚠️ Firma del TUTOR obligatoria para menores de edad.');
        return;
    }
    if (isMinor) {
        const tDoc = (document.getElementById('tutorDocInput')?.value || '').trim();
        const tPar = (document.getElementById('tutorParentescoInput')?.value || '').trim();
        const tNom = (document.getElementById('tutorNameInput')?.value || '').trim();
        if (tNom.length < 5 || tDoc.length < 5 || tPar.length < 3) {
            alert('⚠️ Para menores de edad escribe nombre, documento y parentesco del tutor.');
            return;
        }
    }

    if (OTP_OBLIGATORIO && !otpVerificado()) {
        alert('⚠️ Falta confirmar el consentimiento con el código de WhatsApp o correo (paso 6).');
        document.getElementById('otpSend')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }

    const fileA = document.getElementById('fotoAntesInput')?.files[0];
    const fileD = document.getElementById('fotoDespuesInput')?.files[0];
    if (!fileA) {
        alert('⚠️ FALTA LA FOTO DEL ANTES. (La del DESPUÉS se puede agregar al terminar, desde "Fichas de hoy".)');
        return;
    }


    // Los archivos pesados no caben en el plan actual (50 MB por archivo): avisar ANTES de subir nada
    const LIMITE_MB = 50;
    const grandes = [fileA, fileD, document.getElementById('videoInput')?.files[0], ...Array.from(document.getElementById('fotoExtraInput')?.files || [])]
        .filter((f) => f && f.size > LIMITE_MB * 1024 * 1024);
    if (grandes.length) {
        alert(`⚠️ Un archivo pesa más de ${LIMITE_MB} MB (${(grandes[0].size / 1048576).toFixed(0)} MB). Si es el video, grábalo en menor calidad (1080p) o más corto.`);
        return;
    }
    if (window.__guardando) return; // evita doble envío
    window.__guardando = true;

    saveBtn.innerText = '⌛ SUBIENDO EVIDENCIAS...';
    saveBtn.disabled = true;

    try {
        const formData = new FormData(form);
        const cleanData = Object.fromEntries(formData.entries());
        cleanData.id_cliente = window.__idCliente; // el servidor devuelve la misma ficha si este envío se repite
        delete cleanData.consecutivo;
        // Técnica: Completa / Mixta (obligatorio) + productos y notas (opcional) en el mismo campo
        const tecTipo = document.getElementById('tecnicaInput')?.value || '';
        const tecNotas = (cleanData.tecnica_utilizada || '').trim();
        // 11-dic: plancha y lote (sin columnas nuevas: van en el texto de la técnica)
        const pasadas = (document.getElementById('pasadasInput')?.value || '').trim();
        const temp = document.getElementById('tempInput')?.value || '';
        const lote = (document.getElementById('loteInput')?.value || '').trim().toUpperCase();
        const plancha = [pasadas ? `Plancha: ${pasadas} pasadas` : '', temp ? `${pasadas ? 'a' : 'Plancha a'} ${temp} °C` : '', lote ? `Lote: ${lote}` : ''].filter(Boolean).join(' ').replace(' Lote:', ' · Lote:');
        cleanData.tecnica_utilizada = [tecTipo ? `Técnica ${tecTipo}` : '', plancha, tecNotas].filter(Boolean).join(' — ');
        // 11-dic: heridas en el cuero cabelludo (sin columna nueva: encabeza las observaciones del cuero)
        const heridas = document.getElementById('heridasInput')?.value || '';
        if (heridas) cleanData.observaciones_cuero = [`Heridas o irritación: ${heridas === 'Si' ? 'Sí' : 'No'}`, (cleanData.observaciones_cuero || '').trim()].filter(Boolean).join('. ');
        delete cleanData.heridas_cuero;

        // --- INTEGRACIÓN CRM & MARKETING ---
        const marketing = getMarketingContext();
        cleanData.utm_source = marketing.utm_source;
        cleanData.utm_medium = marketing.utm_medium;
        cleanData.utm_campaign = marketing.utm_campaign;
        cleanData.ubicacion_gps = marketing.ubicacion; // Ubicación capturada por IP
        // El genero ya viene en cleanData por el input hidden
        // --- PROCESAR EVIDENCIAS ---
        const uploadTasks = [];
        const cons = window.__idCliente; // las rutas de archivos usan el id del formulario, no un folio que aun no existe

        // Obligatorias
        uploadTasks.push(uploadImg(fileA, 'antes', cons).then(url => cleanData.foto_antes_url = url));
        if (fileD) uploadTasks.push(uploadImg(fileD, 'despues', cons).then(url => cleanData.foto_despues_url = url));

        // Opcionales Diagnóstico
        const fDiag = document.getElementById('fotoObsDiagInput')?.files[0];
        if (fDiag) uploadTasks.push(uploadImg(fDiag, 'obs_diag', cons).then(url => cleanData.foto_obs_diag_url = url));

        const fCarac = document.getElementById('fotoObsCaracInput')?.files[0];
        if (fCarac) uploadTasks.push(uploadImg(fCarac, 'obs_carac', cons).then(url => cleanData.foto_obs_carac_url = url));

        const fCuero = document.getElementById('fotoObsCueroInput')?.files[0];
        if (fCuero) uploadTasks.push(uploadImg(fCuero, 'obs_cuero', cons).then(url => cleanData.foto_obs_cuero_url = url));

        // Extra Fotos (Multiple)
        const fExtra = document.getElementById('fotoExtraInput')?.files;
        if (fExtra && fExtra.length > 0) {
            const extraPromises = Array.from(fExtra).map((file, i) => uploadImg(file, `extra_${i}`, cons));
            uploadTasks.push(Promise.all(extraPromises).then(urls => cleanData.fotos_extra_urls = JSON.stringify(urls)));
        }

        // Video
        const fVid = document.getElementById('videoInput')?.files[0];
        if (fVid) uploadTasks.push(uploadImg(fVid, 'video_evidencia', cons).then(url => cleanData.video_url = url));

        await Promise.all(uploadTasks);

        // Firmas
        cleanData.firma_cliente = padClient.toDataURL();
        cleanData.firma_tecnico = padTech.toDataURL();
        if (isMinor && padTutor) {
            cleanData.firma_tutor_legal = padTutor.toDataURL();
            cleanData.nombre_tutor = document.getElementById('tutorNameInput')?.value || '---';
            cleanData.documento_tutor = document.getElementById('tutorDocInput')?.value || '';
            cleanData.parentesco_tutor = document.getElementById('tutorParentescoInput')?.value || '';
        }

        // --- PRUEBA DE CONSENTIMIENTOS (version del texto, huella, fecha y dispositivo) ---
        // 11-dic: se guarda el texto COMPLETO que la clienta leyó y firmó (consentimiento + política de garantía y poscuidados), para el PDF y como prueba
        const textoConsent = [...document.querySelectorAll('#step6 .consent-doc')].map((e) => e.innerText.trim()).join('\n\n') || '';
        if (textoConsent.length < 200) throw new Error('No se pudo leer el texto del consentimiento para dejar la prueba. Recarga la página e intenta de nuevo.');
        const huella = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map(b => b.toString(16).padStart(2, '0')).join('');
        const marcado = (id) => !!document.getElementById(id)?.checked;
        cleanData.consent_evidencia = JSON.stringify({
            version_texto: VERSION_CONSENTIMIENTO,
            consentimiento_para: consentimientoPara(cleanData.procedimiento).etiquetas,
            plan_acordado: (() => { const p = planAcordado(); return { valor_cop: p.valor, incluye_recargo_largo_abundante: p.recargo === 'Si', abono_cop: p.abono, saldo_cop: p.saldo, valor_sugerido_cop: window.__precioSugerido || null, precio_fuente: window.__precioInfo ? `${window.__precioInfo.fuente} · tabla ${window.__precioInfo.version}` : null, motivo_diferencia: document.getElementById('motivoPrecioInput')?.value || null, paga_con_addi: document.getElementById('addiInput')?.value === 'Si', texto_visto: document.getElementById('resumenFirma')?.innerText || '' }; })(),
            tiempos: { inicio_diagnostico_iso: document.getElementById('horaInicioInput')?.value || null, firma_clienta_iso: new Date().toISOString() },
            huella_texto_sha256: await huella(textoConsent),
            texto_consentimiento: textoConsent,
            fecha_hora_iso: new Date().toISOString(),
            dispositivo: navigator.userAgent,
            confirmacion_codigo: getOtpEvidencia(),
            aceptados: {
                consentimiento_servicio: marcado('authCheckbox'),
                plan_trabajo: marcado('planTrabajoCheckbox'),
                datos_personales_y_salud: marcado('datosCheckbox'),
                acuerdo_firma_electronica: marcado('acuerdoFirmaCheckbox'),
                cuidados_entregados: marcado('cuidadosCheckbox'),
                leyo_garantia_y_poscuidados: marcado('poscuidadosCheckbox'),
                garantia_vence_iso: garantiaActual().venceIso,
                garantia_texto: garantiaActual().texto,
                marketing_whatsapp_correo: marcado('marketingCheckbox') && !isMinor,
                fotos_publicidad: marcado('photoPublicCheckbox') && !isMinor
            }
        });
        if (isMinor) { delete cleanData.autoriza_marketing; delete cleanData.autoriza_publicidad; }

        // --- ENCRIPTACIÓN DE PRIVACIDAD (HASHING SHA-256) ---
        const hashData = async (str) => {
            if (!str) return null;
            const msgBuffer = new TextEncoder().encode(str.trim().toLowerCase());
            const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        };

        const hashedEmail = await hashData(cleanData.email);
        const hashedPhone = await hashData(cleanData.telefono);

        const dbPayload = { ...cleanData };
        // Remover columnas que puedan no estar creadas en Supabase para evitar errores fatales en la BD
        // La base real (migracion ficha_digital_seguridad) ya tiene las columnas de consentimiento; solo se quitan datos de rastreo que no se guardan.
        delete dbPayload.utm_source;
        delete dbPayload.utm_medium;
        delete dbPayload.utm_campaign;
        delete dbPayload.ubicacion_gps;


        try {
            const folio = await insertFicha(dbPayload);
            if (!folio) throw new Error('El servidor no devolvió el folio');
            cleanData.consecutivo = String(folio); // folio REAL asignado por el servidor
            // 11-dic (auditoría de GPT): la copia para la clienta salía con "Ficha #---" y "sin guardar (borrador)",
            // sin la huella ni la hora de la firma. Se cargan en el formulario el folio real y la prueba firmada
            // (la tableta no puede volver a leer la ficha, solo crearla).
            const campoFolio = document.getElementById('fichaID'); if (campoFolio) campoFolio.value = cleanData.consecutivo;
            let campoEvid = form.querySelector('[name="consent_evidencia"]');
            if (!campoEvid) { campoEvid = document.createElement('input'); campoEvid.type = 'hidden'; campoEvid.name = 'consent_evidencia'; form.appendChild(campoEvid); }
            campoEvid.value = cleanData.consent_evidencia || '';
            window.__fichaGuardada = true; borrarBorrador(); // ya quedó guardada en la base: el borrador local sobra (y no se vuelve a crear)
        } catch (dbError) {
            alert('❌ Error al guardar: ' + (dbError.message || dbError) + '\nNo cierres la página: toca Guardar otra vez (no se duplicará la ficha).');
            throw dbError;
        }

        // Reportar conversión a Google (Enhanced Conversions)
        if (false /* rastreador quitado 18-nov */) {
            gtag('event', 'purchase', {
                'transaction_id': cleanData.consecutivo,
                'value': 0,
                'currency': 'COP',
                'user_data': {
                    'sha256_email_address': hashedEmail,
                    'sha256_phone_number': hashedPhone
                },
                'items': [{ 'item_id': cleanData.procedimiento, 'item_name': 'Servicio de Alisado' }]
            });
        }
        
        // Reportar conversión a Meta (Advanced Matching)
        if (false /* rastreador quitado 18-nov */) {
            fbq('track', 'Purchase', {
                value: 0,
                currency: 'COP',
                content_name: cleanData.procedimiento,
                content_ids: [cleanData.consecutivo]
            }, {
                em: hashedEmail,
                ph: hashedPhone
            });
        }
        
        // Reportar conversión a TikTok (Identify + Track con ID de Contenido)
        if (false /* rastreador quitado 18-nov */) {
            ttq.identify({
                email: hashedEmail,
                phone_number: hashedPhone
            });
            ttq.track('CompletePayment', {
                contents: [{
                    content_id: cleanData.consecutivo,
                    content_name: cleanData.procedimiento,
                    content_type: 'product',
                    quantity: 1,
                    price: 0
                }],
                value: 0,
                currency: 'COP'
            });
        }

        const garantiaGuardada = garantiaActual(); // se calcula al guardar, antes de limpiar el formulario
        // --- COPIA DEL SERVICIO PARA LA CLIENTA (siempre; no es publicidad) ---
        const btnCopia = document.getElementById('btnCopiaClienta');
        if (btnCopia) {
            btnCopia.onclick = async () => {
                const nombre = String(cleanData.nombre_completo || '').split(' ')[0];
                // Textos pegados a https://juliealisados.com/politica-garantia.html (leída en vivo 10-dic-2026)
                const g = garantiaGuardada;
                const texto = `Hola ${nombre}, te enviamos la copia de tu ficha y consentimiento de hoy en Julie Alisados (folio #${cleanData.consecutivo}, ${cleanData.procedimiento || ''}).\n\nGarantía: ${g.corto}.${retoqueSugerido(cleanData.procedimiento) ? `\nTu próximo retoque: ${retoqueSugerido(cleanData.procedimiento).texto} (el alisado dura de 4 a 6 meses según tu cabello y tus cuidados).` : ''}\nPara solicitarla, escríbenos a este WhatsApp dentro de ese plazo con un video de tu cabello recién lavado y secado con secador, sin plancha, y cuéntanos qué productos usaste.\n\nCuidados: champú y productos sin sal y de pH balanceado; lava tu cabello como mínimo cada 2 días (lo ideal es a diario) y sécalo con secador después de cada lavado; no duermas con el cabello mojado; evita piscina, mar, aguas termales, agua muy caliente y cloro.\n\nPolítica de garantía: https://juliealisados.com/politica-garantia.html`;
                const compartido = await generatePDF({ texto });
                // Sin "Compartir" (PC): el PDF se descarga y se abre el chat con el texto para adjuntarlo
                if (compartido === 'cancelado') { alert('Cancelaste "Compartir". La copia todavía NO se envió a la clienta: toca "ENVIAR COPIA A LA CLIENTA" otra vez.'); return; }
                if (compartido !== true) {
                    const tel = telefonoParaWhatsApp(cleanData.telefono, cleanData.sede);
                    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto + '\n\n(Te adjuntamos el PDF.)')}`, '_blank');
                }
            };
        }

        // --- RECOMENDACIONES DE POSCUIDADO (solo si aceptó novedades) ---
        const btnWA = document.getElementById('btnSendWhatsApp');
        // Recomendar productos por WhatsApp es mensaje comercial: solo si la clienta marcó "novedades" y no es menor.
        const quiereNovedades = !!cleanData.autoriza_marketing && !isMinor;
        if (btnWA) btnWA.style.display = quiereNovedades ? 'flex' : 'none';
        const tituloOk = document.querySelector('#successModal h2');
        if (tituloOk) tituloOk.textContent = '¡FOLIO #' + cleanData.consecutivo + ' GUARDADO!';
        if (btnWA && quiereNovedades) {
            btnWA.onclick = () => {
                const nombre = cleanData.nombre_completo.split(' ')[0];
                const folio = cleanData.consecutivo;
                const tel = telefonoParaWhatsApp(cleanData.telefono, cleanData.sede);
                
                // 10-dic-2026: solo productos de casa publicados en juliealisados.com/linea-cuidado.html [V en vivo].
                // NUNCA productos profesionales (R.C.P., Reposición de Aminoácidos, alisadores): al público solo hidratación, nutrición y poscuidado.
                let reco = "";
                if (cleanData.porosidad === 'Alta') reco += "• Mascarilla Oro Líquido\n";
                if (cleanData.elasticidad === 'Baja') reco += "• Ampolla S.O.S\n";
                if (/^(Sec|Gras)/i.test(cleanData.piel_cabelluda || '')) reco += "• Shampoo Extractos Naturales\n";
                if (!reco) reco = "• Línea de Argán (Shampoo + Acondicionador)\n• Termoprotector\n";
                reco += "• Aceite de Argán (para sellar puntas)";

                const texto = `Hola ${nombre}, ¡gracias por elegir Julie Alisados! ✨\n\nSegún tu diagnóstico capilar de hoy (folio #${folio}), para cuidar tu cabello en casa te recomendamos:\n\n${reco}\n\nLos ves aquí: https://juliealisados.com/linea-cuidado.html\nO pídelos por este WhatsApp.\n\nSi no quieres recibir recomendaciones, escribe BAJA. 💖`;
                window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, '_blank');
            };
        }

        document.getElementById('successModal').classList.remove('hidden');
        window.lucide?.createIcons();
    } catch (e) {
        alert('❌ ERROR AL GUARDAR: ' + e.message);
        console.error('Save error:', e);
    } finally {
        window.__guardando = false;
        saveBtn.innerText = 'Guardar';
        saveBtn.disabled = false;
    }
});

// ======================== INIT ========================
window.addEventListener('load', () => {
    window.lucide?.createIcons();
    loadInitialData();
    initRealtimeValidation(steps);
    initJuliePixel(); // Activar rastreo de ventas
    initOtp();        // Confirmacion del consentimiento por codigo
    if (!OTP_OBLIGATORIO) document.querySelector('.otp-box')?.classList.add('hidden'); // beta simple: sin codigo
    // Botones de sede generados desde la configuracion (agregar una sede = una linea en js/config.js)
    const cont = document.getElementById('sedeButtons');
    if (cont) {
        cont.innerHTML = '';
        SEDES.forEach((s) => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'btn-option'; b.dataset.sede = s.nombre; b.textContent = s.nombre.toUpperCase();
            b.addEventListener('click', () => setSede(s.nombre));
            cont.appendChild(b);
        });
        if (SEDES.length === 1) setSede(SEDES[0].nombre);
        aplicarSedeFija();
        const ssel = document.getElementById('stylistSedeInput'); if (ssel) SEDES.forEach((s) => { const op = document.createElement('option'); op.value = s.nombre; op.textContent = s.nombre; ssel.appendChild(op); });
    }

    // Ocultar pantalla de carga (Splash Screen)
    setTimeout(() => {
        const splash = document.getElementById('splashScreen');
        if (splash) splash.classList.add('splash-hidden');
    }, 2500);

    // Monitor menor de edad
    const edadInput = document.getElementById('edadInput');
    const docType = document.getElementById('docType');
    if (edadInput) edadInput.addEventListener('input', monitorMinorSettings);
    if (docType) docType.addEventListener('change', monitorMinorSettings);
});

// ======================== REINICIO LIMPIO DE FICHA (MODO TABLET) ========================
window.resetFormCompletely = function () {
    const successModal = document.getElementById('successModal');
    if (successModal) successModal.classList.add('hidden');
    
    limpiarFormulario();
    currentStep = 1;
    updateStep('init');
    switchTab('new'); // switchTab('new') vuelve a limpiar y carga estilistas
};
