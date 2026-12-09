// Modul Reklamace — sdílená logika pro reklamace.html (formulář + moje žádosti)
// a posouzeni.html (posuzovatel). Spec: docs/reklamace-spec.md.
// Firestore je obalený do service vrstvy níže (architekturní princip 3);
// demo mód (?demo=1) běží nad localStorage, ať jde projít celý tok bez loginu.

import { initFirebase, CDN, isDemoMode } from '../shared/auth-common.js';

export const DEMO = isDemoMode();
export const DEFAULT_DECIDERS = ['jan-lagron'];

// === ČÍSELNÍKY (z Excel šablony evidence_a_schvalovani_vraceni_zbozi.xlsx) ===

export const TYPE_LABELS = {
    claim: 'Reklamace klienta',
    return: 'Vrácení zboží',
};

export const REASONS = [
    'Vada výrobku',
    'Poškození při dopravě',
    'Změna požadavku klienta',
    'Chybné zaměření',
    'Chybný návrh / objednávka obchodníka',
    'Chyba technické přípravy',
    'Chyba stavby / montáže',
    'Chyba dodavatele',
    'Jiné',
];

export const YES_NO_NA = { yes: 'Ano', no: 'Ne', na: 'Není relevantní' };

export const STATUS_LABELS = {
    submitted: 'Čeká na posouzení',
    needs_info: 'Vráceno k doplnění',
    resubmitted: 'Doplněno, čeká na posouzení',
    approved: 'Schváleno',
    rejected: 'Zamítnuto',
    cancelled: 'Zrušeno',
};

export const OPEN_STATUSES = ['submitted', 'resubmitted'];

export function statusBadgeClass(status) {
    switch (status) {
        case 'approved': return 'badge--confirmed';
        case 'rejected': return 'badge--rejected';
        case 'cancelled': return 'badge--cancelled';
        case 'needs_info': return 'badge--collision';
        default: return 'badge--pending';
    }
}

// Odpovědnost — „Sdílená“ z Excelu nahrazuje víc řádků s podílem v %.
// `person: true` = interní odpovědnost, vybírá se konkrétní člověk (viník).
export const PARTIES = {
    client:      { label: 'Klient' },
    sales:       { label: 'Obchodník', person: true },
    techprep:    { label: 'Technická příprava', person: true },
    build:       { label: 'Stavba / montáž', person: true },
    supplier:    { label: 'Dodavatel' },
    warehouse:   { label: 'Sklad / logistika', person: true },
    other_dept:  { label: 'Jiné oddělení', person: true },
    undetermined:{ label: 'Neurčeno' },
};

export const COMMISSION_LABELS = {
    none: 'Bez dopadu',
    rules: 'Zohlednit podle pravidel',
    individual: 'Individuální posouzení',
    undecided: 'Dosud nerozhodnuto',
};

export const FULFILLMENT_LABELS = {
    waiting: 'Čeká na vrácení',
    sent_supplier: 'Odesláno dodavateli',
    credit_received: 'Dobropis přijat',
    done: 'Dokončeno',
};

// === POMOCNÉ ===

export function toDate(v) {
    if (!v) return null;
    if (v instanceof Date) return v;
    if (typeof v.toDate === 'function') return v.toDate();
    return new Date(v);
}

export function fmtDate(v, withTime = false) {
    const d = toDate(v);
    if (!d || isNaN(d)) return '';
    const s = d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
    if (!withTime) return s;
    return `${s} ${d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}`;
}

export function fmtKc(n) {
    if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
    return `${Number(n).toLocaleString('cs-CZ')} Kč`;
}

export function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function itemsTotal(c) {
    return (c.items || []).reduce((sum, it) => sum + (Number(it.valueKc) || 0), 0);
}

// Kdo má žádost vidět: podávající, obchodník na zakázce, viníci.
export function computeViewers(c) {
    const set = new Set([c.createdBy, c.salesSlug]);
    (c.responsibility || []).forEach(r => { if (r.personSlug) set.add(r.personSlug); });
    return [...set].filter(Boolean);
}

// Kolik z dopadu na provizi a finančního dopadu připadá na konkrétního člověka
// (podle podílu odpovědnosti). Pro souhrn za měsíc.
export function shareForPerson(c, slug) {
    return (c.responsibility || [])
        .filter(r => r.personSlug === slug)
        .reduce((s, r) => s + (Number(r.sharePct) || 0), 0);
}

export function historyEntry(by, action, note = '') {
    return { at: new Date(), by, action, note };
}

export const HISTORY_LABELS = {
    submitted: 'Podáno',
    resubmitted: 'Doplněno',
    cancelled: 'Zrušeno',
    needs_info: 'Vráceno k doplnění',
    approved: 'Schváleno',
    rejected: 'Zamítnuto',
    updated: 'Upraveno vyčíslení',
    fulfillment: 'Změna stavu realizace',
};

// === CSV (středník + BOM pro český Excel, stejně jako Leady a CX) ===

export function csvCell(v) {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename, header, rows) {
    const lines = [header.map(csvCell).join(';'), ...rows.map(r => r.map(csvCell).join(';'))];
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// === FOTKY (stejná HEIC konverze v prohlížeči jako u Realizace) ===

export async function convertIfHeic(file) {
    const name = file.name.toLowerCase();
    const isHeic = name.endsWith('.heic') || name.endsWith('.heif') ||
        file.type === 'image/heic' || file.type === 'image/heif';
    if (!isHeic) return { file, previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null };
    try {
        const bitmap = await createImageBitmap(file);
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        bitmap.close();
        const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.88));
        const converted = new File([blob], file.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
        return { file: converted, previewUrl: URL.createObjectURL(converted) };
    } catch {
        return { file, previewUrl: null };
    }
}

// === SERVICE VRSTVA ===

let fb = null;
async function fs() {
    if (fb) return fb;
    const { db, app } = await initFirebase();
    const mod = await import(`${CDN}/firebase-firestore.js`);
    fb = { db, app, ...mod };
    return fb;
}

// --- demo úložiště ---
const DEMO_KEY = 'ks-reklamace-demo';
function demoLoad() {
    try {
        const raw = localStorage.getItem(DEMO_KEY);
        if (raw) return JSON.parse(raw);
    } catch { /* nic */ }
    const seeded = demoSeed();
    localStorage.setItem(DEMO_KEY, JSON.stringify(seeded));
    return seeded;
}
function demoSave(list) { localStorage.setItem(DEMO_KEY, JSON.stringify(list)); }
export function demoReset() { localStorage.removeItem(DEMO_KEY); }

export const DEMO_USERS = {
    demo: { name: 'Demo Uživatel', department: 'sales', email: 'demo@x.cz' },
    'jan-lagron': { name: 'Jan Lagron', department: 'operations', email: 'x@x.cz' },
    'marek-horcik': { name: 'Marek Hořčík', department: 'sales', email: 'x@x.cz' },
    'tereza-kotasova': { name: 'Tereza Kotasová', department: 'sales', email: 'x@x.cz' },
    'vladimir-jirasek': { name: 'Vladimír Jirásek', department: 'operations', email: 'x@x.cz' },
};

function demoSeed() {
    const ago = d => new Date(Date.now() - d * 86400000).toISOString();
    return [
        {
            id: 'd1', number: 'RK-0001', type: 'return', createdBy: 'demo', createdAt: ago(3), salesSlug: 'demo',
            orderNumber: 'Z-2026-1184', client: { name: 'Novákovi', phone: '' },
            items: [{ name: 'Vana Kaldewei Puro 170×75', code: 'KAL-PURO170', qty: 1, valueKc: 18490 },
                    { name: 'Sifon k vaně', code: 'SIF-12', qty: 1, valueKc: 1290 }],
            reason: 'Chybné zaměření', description: 'Vana se nevejde do niky, chybí 3 cm.', installed: 'no', customMade: 'no',
            proposal: 'Vrátit a objednat 160×75.', urgent: false, links: [], photos: [],
            status: 'submitted', viewers: ['demo'], history: [{ at: ago(3), by: 'demo', action: 'submitted', note: '' }],
        },
        {
            id: 'd2', number: 'RK-0002', type: 'claim', createdBy: 'tereza-kotasova', createdAt: ago(1), salesSlug: 'marek-horcik',
            orderNumber: 'Z-2026-1201', client: { name: 'Pan Dvořák', phone: '+420 600 000 000' },
            items: [{ name: 'Baterie Hansgrohe Talis', code: 'HG-71710', qty: 1, valueKc: 6490 }],
            reason: 'Vada výrobku', description: 'Baterie kape po 2 týdnech.', installed: 'yes', customMade: 'no',
            proposal: 'Výměna kartuše u dodavatele.', urgent: true, links: [], photos: [],
            status: 'resubmitted', viewers: ['tereza-kotasova', 'marek-horcik'],
            history: [{ at: ago(2), by: 'tereza-kotasova', action: 'submitted' },
                      { at: ago(1.5), by: 'jan-lagron', action: 'needs_info', note: 'Doplňte fotku štítku.' },
                      { at: ago(1), by: 'tereza-kotasova', action: 'resubmitted' }],
        },
        {
            id: 'd3', number: 'RK-0003', type: 'return', createdBy: 'marek-horcik', createdAt: ago(20), salesSlug: 'demo',
            orderNumber: 'Z-2026-1090', client: { name: 'Svobodovi', phone: '' },
            items: [{ name: 'Dlažba Marazzi 60×60', code: 'MAR-6060', qty: 12, valueKc: 9600 }],
            reason: 'Chybný návrh / objednávka obchodníka', description: 'Objednána špatná barva.', installed: 'no', customMade: 'no',
            proposal: '', urgent: false, links: [], photos: [],
            status: 'approved', viewers: ['marek-horcik', 'demo'],
            decision: { by: 'jan-lagron', at: ago(18), note: 'Chyba v objednávce, barva v návrhu byla správně.' },
            responsibility: [{ party: 'sales', sharePct: 100, personSlug: 'demo' }],
            impactKc: 2400, impactNote: 'Poplatek dodavatele za vrácení 25 %',
            commission: { kind: 'individual', amountKc: 1200 },
            fulfillment: { state: 'done', doneAt: ago(10) },
            history: [{ at: ago(20), by: 'marek-horcik', action: 'submitted' }, { at: ago(18), by: 'jan-lagron', action: 'approved' }],
        },
    ];
}

function withDates(c) {
    return { ...c, createdAt: toDate(c.createdAt), updatedAt: toDate(c.updatedAt) };
}

export async function loadUsers() {
    if (DEMO) return { ...DEMO_USERS };
    const { db, collection, getDocs } = await fs();
    const snap = await getDocs(collection(db, 'users'));
    const out = {};
    // Jen lidé s e-mailem a slug dokumentem (staré users/{uid} z Adaptace mají jiné ID).
    snap.forEach(d => { const u = d.data(); if (u.name && u.email) out[d.id] = u; });
    return out;
}

export async function loadDeciders() {
    if (DEMO) return DEFAULT_DECIDERS;
    const { db, doc, getDoc } = await fs();
    try {
        const snap = await getDoc(doc(db, 'config', 'reklamace'));
        return snap.exists() && Array.isArray(snap.data().deciders) ? snap.data().deciders : DEFAULT_DECIDERS;
    } catch {
        return DEFAULT_DECIDERS;
    }
}

// Žádosti, které se týkají přihlášeného (podal / obchodník / viník).
export async function listMine(slug) {
    if (DEMO) return demoLoad().filter(c => (c.viewers || []).includes(slug)).map(withDates);
    const { db, collection, query, where, getDocs } = await fs();
    const snap = await getDocs(query(collection(db, 'complaints'), where('viewers', 'array-contains', slug)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// Všechny žádosti — jen posuzovatel / admin (hlídají rules).
export function watchAll(onChange, onError) {
    if (DEMO) {
        onChange(demoLoad().map(withDates));
        return () => {};
    }
    let unsub = () => {};
    fs().then(({ db, collection, onSnapshot }) => {
        unsub = onSnapshot(collection(db, 'complaints'),
            snap => onChange(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
            onError);
    });
    return () => unsub();
}

// Nové ID dokumentu dopředu — fotky se nahrávají do reklamace/{id}/ ještě před zápisem žádosti.
export async function newComplaintId() {
    if (DEMO) return 'd' + Date.now();
    const { db, collection, doc } = await fs();
    return doc(collection(db, 'complaints')).id;
}

export async function uploadPhotos(complaintId, files, onProgress) {
    if (DEMO) return files.map(f => ({ name: f.name, url: '', path: '' }));
    const { app } = await fs();
    const { getStorage, ref, uploadBytes, getDownloadURL } = await import(`${CDN}/firebase-storage.js`);
    const storage = getStorage(app);
    const out = [];
    for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const safe = f.name.replace(/[^\w.\-]+/g, '_');
        const path = `reklamace/${complaintId}/${Date.now()}-${i}-${safe}`;
        const r = ref(storage, path);
        await uploadBytes(r, f, { contentType: f.type || undefined });
        out.push({ name: f.name, url: await getDownloadURL(r), path });
        onProgress?.(i + 1, files.length);
    }
    return out;
}

// Založení žádosti: pořadové číslo přes transakci na config/reklamaceCounter.
export async function createComplaint(id, data, slug) {
    const payload = {
        ...data,
        createdBy: slug,
        status: 'submitted',
        viewers: [...new Set([slug, data.salesSlug])].filter(Boolean),
        history: [historyEntry(slug, 'submitted')],
        updatedBy: slug,
    };
    if (DEMO) {
        const list = demoLoad();
        const number = `RK-${String(list.length + 1).padStart(4, '0')}`;
        list.push({ id, number, ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
        demoSave(list);
        return number;
    }
    const { db, doc, runTransaction, serverTimestamp } = await fs();
    const counterRef = doc(db, 'config', 'reklamaceCounter');
    return runTransaction(db, async tx => {
        const cs = await tx.get(counterRef);
        const seq = cs.exists() ? cs.data().next : 1;
        const number = `RK-${String(seq).padStart(4, '0')}`;
        tx.set(counterRef, { next: seq + 1 });
        tx.set(doc(db, 'complaints', id), {
            ...payload, number, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        return number;
    });
}

// Obecný update se zápisem do historie. `patch` jsou měněná pole.
export async function updateComplaint(c, patch, slug, action, note = '') {
    const history = [...(c.history || []), historyEntry(slug, action, note)];
    if (DEMO) {
        const list = demoLoad();
        const i = list.findIndex(x => x.id === c.id);
        if (i >= 0) {
            list[i] = { ...list[i], ...JSON.parse(JSON.stringify({ ...patch, history })), updatedBy: slug, updatedAt: new Date().toISOString() };
            demoSave(list);
        }
        return;
    }
    const { db, doc, updateDoc, serverTimestamp } = await fs();
    await updateDoc(doc(db, 'complaints', c.id), { ...patch, history, updatedBy: slug, updatedAt: serverTimestamp() });
}
