import { sedePorNombre } from './config.js';
export function setSede(s) {
    const sede = sedePorNombre(s);
    const nombre = sede ? sede.nombre : s;
    document.getElementById('sedeInput').value = nombre;
    document.querySelectorAll('#sedeButtons .btn-option').forEach(b => b.classList.toggle('active', b.dataset.sede === nombre));
}

export function setHairType(c, f) {
    document.getElementById('hairTypeInput').value = f;
    document.getElementById('hairTypeSelectedLabel').innerText = f;
    document.querySelectorAll('.btn-hair').forEach(b => b.classList.toggle('active', (b.dataset.code || b.innerText.trim()) === c));
}

// 11-dic (prueba como estilista): objetivo de liso, técnica y plancha solo aplican si hay un alisado (sin servicio elegido se ven todos)
export function ajustarCamposPorServicio() {
    const val = (document.getElementById('procedimientoInput')?.value || '').trim();
    const mostrar = !val || val.split(',').some((s) => /alisado|retoque/i.test(s));
    ['porcentajeInput', 'tecnicaInput'].forEach((id) => {
        const el = document.getElementById(id); if (!el) return;
        const g = el.closest('.form-group');
        if (mostrar) el.setAttribute('required', '');
        else { el.removeAttribute('required'); el.value = ''; g?.querySelectorAll('.chip.active').forEach((c) => c.classList.remove('active')); g?.classList.remove('error'); }
        g?.classList.toggle('hidden', !mostrar);
    });
    document.getElementById('planchaBox')?.classList.toggle('hidden', !mostrar);
}
window.ajustarCamposPorServicio = ajustarCamposPorServicio;

export function setChip(p, v, multi = false) {
    const input = document.getElementById(p + 'Input');
    if (!input) return;

    if (multi) {
        let currentValues = input.value ? input.value.split(',').map(x => x.trim()).filter(x => x) : [];
        if (currentValues.includes(v)) {
            currentValues = currentValues.filter(x => x !== v);
        } else {
            currentValues.push(v);
        }
        input.value = currentValues.join(', ');
    } else {
        input.value = v;
    }

    const container = input.closest('.form-group') || input.closest('.form-grid > div');
    if (container) {
        // 11-dic: se compara sin tildes ni guiones suaves ("Sí" = "Si", "Ozono­terapia" = "Ozonoterapia")
        const norm = (s) => String(s || '').replace(/­/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
        container.querySelectorAll('.chip, .chip-sm').forEach(c => {
            if (c.getAttribute('onclick')?.includes('agregarTexto')) return; // botones de llenar texto, no de elegir
            const text = norm(c.querySelector('strong')?.innerText || c.innerText); // chips con descripción: cuenta la palabra en negrita
            if (multi) {
                const vals = input.value.split(',').map(norm);
                c.classList.toggle('active', vals.includes(text));
            } else {
                c.classList.toggle('active', text === norm(v));
            }
        });
    }

    // Si dice que tiene alergias, aparece el campo para describirlas
    if (p === 'alergias') document.getElementById('alergiasDescGroup')?.classList.toggle('hidden', input.value !== 'Si');
    // 11-dic: heridas en el cuero cabelludo = aviso a la estilista
    if (p === 'heridas') document.getElementById('heridasAviso')?.classList.toggle('hidden', input.value !== 'Si');

    // 11-dic (prueba como estilista): el objetivo de liso, la técnica y la plancha solo aplican si hay un alisado
    if (p === 'procedimiento') ajustarCamposPorServicio();

    const group = input.closest('.form-group');
    if (group && input.value) group.classList.remove('error');
    // 11-dic: el precio sugerido se recalcula cuando cambia algo que lo afecta (servicio, largo, recargo, Addi, densidad, patrón)
    if (['procedimiento', 'longitud', 'recargo', 'addi', 'densidad'].includes(p)) window.recalcularPrecio?.();
}

export function previewImage(input, previewId) {
    const prev = document.getElementById(previewId);
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = (e) => {
            prev.innerHTML = '<img src="' + e.target.result + '" style="width:100%; border-radius:12px; margin-top:10px;">';
        };
        reader.readAsDataURL(input.files[0]);
    }
}

export function validateStep(idx, steps) {
    const fields = steps[idx - 1].querySelectorAll('[required]');
    let valid = true;

    if (idx === 1) {
        const age = parseInt(document.getElementById('edadInput').value) || 0;
        const type = document.getElementById('docType').value;
        if (type === 'TI' && age >= 18) { alert('⚠️ Tarjeta de Identidad es solo para menores de 18 años.'); return false; }
        if (type === 'CC' && (age < 18 || age > 99)) { alert('⚠️ Cédula es solo para mayores de 18 años (18-99).'); return false; }
    }
    if (idx === 5) {
        // 11-dic (auditoría de GPT): un abono mayor que el valor mostraba saldo $0 sin avisar el exceso
        const n = (id) => Number(String(document.getElementById(id)?.value || '').replace(/\D/g, '')) || 0;
        const valor = n('valorAcordadoInput'), abono = n('abonoInput');
        // 11-dic: si la ficha sugirió un precio y el valor es otro, hay que decir por qué (queda en la prueba del consentimiento)
        const sug = window.__precioSugerido;
        if (sug && valor > 0 && valor !== sug && !document.getElementById('motivoPrecioInput')?.value) {
            document.getElementById('motivoPrecioGroup')?.classList.add('error');
            alert('⚠️ El valor ($' + valor.toLocaleString('es-CO') + ') es distinto al sugerido ($' + sug.toLocaleString('es-CO') + '). Elige por qué en "¿Por qué el valor es distinto?".');
            return false;
        }
        if (valor > 0 && abono > valor) {
            document.getElementById('abonoInput')?.closest('.form-group')?.classList.add('error');
            alert('⚠️ El abono ($' + abono.toLocaleString('es-CO') + ') es mayor que el valor del servicio ($' + valor.toLocaleString('es-CO') + '). Revisa las cifras.');
            return false;
        }
    }
    if (idx === 2) {
        const motivo = document.getElementById('motivoVisitaGroup');
        if (motivo && !motivo.classList.contains('hidden') && !document.getElementById('motivo_visitaInput')?.value) {
            motivo.classList.add('error');
            alert('⚠️ Es clienta recurrente: marca si es GARANTÍA o NUEVO PROCEDIMIENTO.');
            return false;
        }
    }

    fields.forEach(f => {
        let isValueOk = f.value && f.value.trim().length > 0;
        if (f.tagName === 'TEXTAREA' && f.value.trim().length < 5) isValueOk = false;

        if (!isValueOk || (f.type === 'checkbox' && !f.checked)) {
            const group = f.closest('.form-group') || f.closest('.authorization-check') || f.closest('.form-grid > div');
            if (group) group.classList.add('error');
            valid = false;
        } else {
            const group = f.closest('.form-group') || f.closest('.authorization-check') || f.closest('.form-grid > div');
            if (group) group.classList.remove('error');
        }
    });

    if (!valid) {
        if (idx === 6) {
            const authCheck = steps[idx - 1].querySelector('#authCheckbox');
            if (authCheck && !authCheck.checked) {
                alert('⚠️ Marca "He leído y acepto" para poder firmar.');
                authCheck.closest('.prominent-check')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return false;
            }
        }
        // Buscar primer campo con error y hacer scroll
        const firstError = steps[idx - 1].querySelector('.error');
        if (firstError) firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
        alert('⚠️ Campo obligatorio faltante o muy corto en el Paso ' + idx + '. Los campos con textos requieren mínimo 5 caracteres.');
    }
    return valid;
}

export function monitorMinorSettings() {
    const ageValue = parseInt(document.getElementById('edadInput').value) || 0;
    const typeValue = document.getElementById('docType').value;
    const isMinor = ageValue > 0 && (ageValue < 18 || typeValue === 'TI');

    document.getElementById('tutorGroup').classList.toggle('hidden', !isMinor);
    document.getElementById('tutorInput').required = isMinor;
    document.getElementById('tutorSignatureBox').classList.toggle('hidden', !isMinor);

    document.getElementById('otpMenorAviso')?.classList.toggle('hidden', !isMinor);

    // Menores: sin mensajes comerciales ni fotos publicitarias (decision D6 del plan de ficha digital).
    ['marketingCheckbox', 'photoPublicCheckbox'].forEach((id) => {
        const cb = document.getElementById(id);
        if (!cb) return;
        if (isMinor) cb.checked = false;
        cb.disabled = isMinor;
    });
}

export function lockForm(lock, form) {
    // Bloquear todos los inputs, selects y textareas
    form.querySelectorAll('input, select, textarea').forEach(el => {
        el.disabled = lock;
        if (lock) el.classList.add('locked');
        else el.classList.remove('locked');
    });

    // Ficha cerrada: las firmas quedan congeladas (no se puede dibujar encima ni borrar) y no se ven botones de "Borrar"
    document.body.classList.toggle('ficha-cerrada', !!lock);

    // Bloquear botones interactivos: chips, opciones de sede, tipo de cabello y botones de limpiar firma
    document.querySelectorAll('.btn-option, .btn-hair, .chip, .chip-sm, .btn-clear-sig').forEach(b => {
        b.style.pointerEvents = lock ? 'none' : 'auto';
        b.style.opacity = lock ? '0.7' : '1';
        if (b.tagName === 'BUTTON') b.disabled = lock;
    });

    // Asegurar que el botón de PDF sea la excepción y esté visible al ver fichas antiguas
    const pdfBtn = document.getElementById('pdfBtn');
    if (pdfBtn) {
        pdfBtn.disabled = false;
        pdfBtn.style.pointerEvents = 'auto';
        pdfBtn.style.opacity = '1';
        pdfBtn.classList.toggle('hidden', !lock);
        if (lock && typeof window.lucide !== 'undefined') window.lucide.createIcons();
    }

    // Ocultar el botón de finalizar/guardar si estamos en modo lectura
    const saveBtn = document.getElementById('saveBtn');
    if (saveBtn) saveBtn.classList.toggle('hidden', lock);
}

export function initRealtimeValidation(steps) {
    steps.forEach((step, idx) => {
        step.querySelectorAll('[required]').forEach(field => {
            const event = field.type === 'checkbox' ? 'change' : 'input';
            field.addEventListener(event, () => {
                const group = field.closest('.form-group') || field.closest('.authorization-check') || field.closest('.form-grid > div');
                let isOk = field.value && field.value.trim().length > 0;
                if (field.tagName === 'TEXTAREA' && field.value.trim().length < 5) isOk = false;
                if (field.type === 'checkbox') isOk = field.checked;
                if (group) {
                    group.classList.toggle('error', !isOk);
                    group.classList.toggle('valid', isOk);
                }
            });
        });
    });
}
export function previewMultiple(input, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';
    if (input.files) {
        Array.from(input.files).forEach(file => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = document.createElement('img');
                img.src = e.target.result;
                img.className = 'preview-thumb';
                container.appendChild(img);
            };
            reader.readAsDataURL(file);
        });
    }
}

export function previewVideo(input, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';
    if (input.files && input.files[0]) {
        // 10-dic (piloto iPad): avisar YA si el video no cabe (limite 50 MB), no al final de la ficha.
        const mb = input.files[0].size / 1048576;
        if (mb > 50) {
            alert(`⚠️ El video pesa ${mb.toFixed(0)} MB y el límite es 50 MB. Grábalo más corto (unos 15 s) o en 1080p (Ajustes > Cámara > Grabar video).`);
            input.value = '';
            return;
        }
        const video = document.createElement('video');
        video.src = URL.createObjectURL(input.files[0]);
        video.controls = true;
        video.playsInline = true;
        video.style.width = '100%';
        video.style.marginTop = '10px';
        video.style.borderRadius = '8px';
        container.appendChild(video);
    }
}

window.previewImage = previewImage;
window.previewMultiple = previewMultiple;
window.previewVideo = previewVideo;
