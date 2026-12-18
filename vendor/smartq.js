/* Έξυπνη αναζήτηση TopoManager (υπολογιστής και κινητό, χωρίς internet).
   «τοπογραφικά Φιλιππιάδα 2025 ανεξόφλητα» → είδος + περιοχή + έτος + οφειλή.
   SmartQ.parse(κείμενο, εργασίες, {types, statuses, balOf}) → {test(j), label[], smart}
   Ό,τι δεν αναγνωρίζεται ψάχνεται ως απλό κείμενο (και με κατάληξη: «τοπογραφικά» βρίσκει «τοπογραφικό»). */
(function () {
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const ENDS = ['ματων', 'ματος', 'ματα', 'εως', 'ους', 'ων', 'ου', 'ες', 'ας', 'ης', 'ος', 'οι', 'αι', 'ει', 'α', 'ο', 'η', 'ι', 'ε', 'ς', 'υ'];
  function stem(w) {
    w = norm(w);
    if (w.length <= 4) return w;
    for (const e of ENDS) if (w.length - e.length >= 4 && w.endsWith(e)) return w.slice(0, -e.length);
    return w;
  }
  const words = s => norm(s).split(/[^0-9a-zα-ω]+/).filter(Boolean);
  const near = (a, b) => a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.min(a.length, b.length) >= 5 || (a === b && a.length >= 3);
  // συντομογραφίες/συνώνυμα ειδών: «ΔΓΜ», «κατάτμηση», «χάραξη», «ΗΤΚ», «επιμέτρηση»…
  const SYN = { 'δγμ': 'Διάγραμμα Γεωμετρικών Μεταβολών', 'κατατμησ': 'Διάγραμμα Γεωμετρικών Μεταβολών', 'συνενωσ': 'Διάγραμμα Γεωμετρικών Μεταβολών',
    'χαραξ': 'Οριοθέτηση – Χάραξη', 'ητκ': 'ΗΤΚ', 'ταυτοτητ': 'ΗΤΚ', 'επιμετρ': 'Ογκομέτρηση – Επιμέτρηση', 'ογκομετρ': 'Ογκομέτρηση – Επιμέτρηση',
'μηκοτομ': 'Υψομετρία – Μηκοτομές – Διατομές', 'διατομ': 'Υψομετρία – Μηκοτομές – Διατομές',
    'υψομετρ': 'Υψομετρία – Μηκοτομές – Διατομές', 'πραγματογν': 'Πραγματογνωμοσύνη', 'τοπογραφικ': 'Τοπογραφικό Διάγραμμα' };
  const DEBT = ['ανεξοφλ', 'χρωστ', 'οφειλ', 'απληρ', 'απλήρ'];
  const PAID = ['εξοφλημ', 'πληρωμεν', 'εξοφληθ'];
  const PHRASES = [[/σε εξελιξη/g, 'εξελιξη'], [/δεν (εχουν )?πληρω\w*/g, 'ανεξοφλητα'], [/χωρις πληρωμη/g, 'ανεξοφλητα']];

  function parse(text, jobs, ctx) {
    ctx = ctx || {};
    let q = norm(text).trim();
    const out = { test: () => true, label: [], smart: false };
    if (!q) return out;
    PHRASES.forEach(([re, to]) => { q = q.replace(re, to) });
    const now = new Date().getFullYear();
    const types = ctx.types || [], statuses = ctx.statuses || [];
    const tStem = types.map(t => words(t).filter(w => w.length >= 5).map(stem));
    const sStem = statuses.map(t => words(t).filter(w => w.length >= 5).map(stem));
    // περιοχές από τις ίδιες τις εργασίες (ΟΤΑ, δήμος, νομός)
    const places = new Map();
    // λέξεις από πελάτες/τίτλους: ένα επώνυμο (π.χ. «Ιωάννου») δεν θεωρείται περιοχή ή έτος
    const people = new Set();
    (jobs || []).forEach(j => words((j.client || '') + ' ' + (j.title || '')).forEach(w => { if (w.length >= 3) people.add(w) }));
    const isPerson = tok => [...people].some(w => w.startsWith(tok));
    (jobs || []).forEach(j => ['ota', 'dimos', 'nomos'].forEach(f => words(j[f]).forEach(w => {
      if (w.length >= 4) { const s = stem(w); if (!places.has(s)) places.set(s, j[f]) }
    })));
    const years = [], typeSets = [], statusSet = new Set(), placeStems = [], placeNames = [], rest = [];
    let debt = false, paid = false, relYear = false, refMode = false;
    const refWords = [];
    for (const tok of q.split(/[\s,;]+/).filter(Boolean)) {
      const st = stem(tok);
      // «σύσταση Παπαδόπουλος»: οι λέξεις μετά είναι το όνομα (ή το είδος) της σύστασης
      if (/^(συστασ|συστη)/.test(tok)) { refMode = true; continue }
      if (/^(19[5-9]\d|20\d\d)$/.test(tok) && +tok <= now + 1 && !isPerson(tok)) { years.push(tok); continue }
      if (/^(φετος|εφετος|φετιν(α|ες|ο|ος|η|οι|ων))$/.test(tok)) { years.push(String(now)); relYear = true; continue }
      if (/^(περσι|περυσι|περσιν(α|ες|ο|ος|η|οι|ων))$/.test(tok)) { years.push(String(now - 1)); relYear = true; continue }
      if (DEBT.some(d => tok.startsWith(norm(d)))) { debt = true; continue }
      if (PAID.some(d => tok.startsWith(norm(d)))) { paid = true; continue }
      const si = sStem.map((ws, i) => ws.some(w => near(w, st)) ? i : -1).filter(i => i >= 0);
      if (st.length >= 5 && si.length) { si.forEach(i => statusSet.add(statuses[i])); continue }
      const syn = isPerson(tok) ? null : Object.keys(SYN).find(k => tok.startsWith(k));
      if (syn) { const t = types.find(x => norm(x) === norm(SYN[syn])); if (t) { typeSets.push(new Set([t])); continue } }
      const ti = tStem.map((ws, i) => ws.some(w => near(w, st)) ? i : -1).filter(i => i >= 0);
      if (st.length >= 5 && ti.length) { typeSets.push(new Set(ti.map(i => types[i]))); continue }
      // περιοχή: η λέξη πρέπει να είναι αρχή του ονόματος (όχι το αντίθετο) και να μην είναι όνομα πελάτη
      const pm = st.length >= 4 && !isPerson(tok) ? [...places.keys()].filter(p => p.startsWith(st) || st === p) : [];
      if (pm.length) { placeStems.push(pm); placeNames.push(places.get(pm[0])); continue }
      if (refMode) { refWords.push(tok); continue }
      rest.push(tok);
    }
    // πολλές λέξεις είδους («διορθώσεις κτηματολογίου»): το είδος που ταιριάζει σε όλες· αλλιώς όλα όσα βρέθηκαν
    let typeSet = new Set();
    if (typeSets.length) {
      const inter = [...typeSets[0]].filter(t => typeSets.every(ts => ts.has(t)));
      typeSet = new Set(inter.length ? inter : typeSets.flatMap(ts => [...ts]));
    }
    const lab = [];
    if (typeSet.size) lab.push('Είδος: ' + [...typeSet].join(' ή '));
    if (placeNames.length) lab.push('Περιοχή: ' + placeNames.join(', '));
    if (years.length) lab.push('Έτος: ' + [...new Set(years)].join(' ή '));
    if (statusSet.size) lab.push('Κατάσταση: ' + [...statusSet].join(' ή '));
    if (debt) lab.push('χρωστούν');
    if (paid) lab.push('εξοφλημένες');
    if (refMode) lab.push('Σύσταση' + (refWords.length ? ': ' + refWords.join(' ') : ''));
    if (rest.length) lab.push('κείμενο: «' + rest.join(' ') + '»');
    // «έξυπνη» μόνο αν αναγνωρίστηκαν 2+ πράγματα, ή ένα «καθαρό» φίλτρο (είδος, κατάσταση, οφειλή)
    const nRec = (typeSet.size ? 1 : 0) + placeNames.length + (years.length ? 1 : 0) + (statusSet.size ? 1 : 0) + (debt ? 1 : 0) + (paid ? 1 : 0);
    const smart = nRec >= 2 || typeSet.size > 0 || statusSet.size > 0 || debt || paid || placeNames.length > 0 || relYear || refMode;
    const restSt = rest.map(w => ({ w, s: stem(w) }));
    const jPlace = j => ['ota', 'dimos', 'nomos'].flatMap(f => words(j[f]).map(stem));
    out.smart = smart;
    out.label = smart ? lab : [];
    out.test = j => {
      if (years.length && !years.some(y => String(j.date || '').startsWith(y))) return false;
      if (typeSet.size && !typeSet.has(j.type)) return false;
      if (statusSet.size && !statusSet.has(j.status)) return false;
      if (debt && !(ctx.balOf ? ctx.balOf(j) > 0 : false)) return false;
      if (paid && j.status !== 'Εξοφλήθηκε') return false;
      if (refMode) { const r = norm((j.ref_name || '') + ' ' + (j.ref_kind || ''));
        if (!r.trim() || !refWords.every(w => r.includes(w) || (stem(w).length >= 4 && r.includes(stem(w))))) return false }
      if (placeStems.length) { const ps = jPlace(j); if (!placeStems.every(m => m.some(p => ps.some(x => near(x, p))))) return false }
      const s = j._s || '';
      return restSt.every(o => s.includes(o.w) || (o.s.length >= 4 && s.includes(o.s)));
    };
    return out;
  }
  /* Συντεταγμένες στην αναζήτηση: ΕΓΣΑ87 «476012.35 4204018.20» (και με κόμμα δεκαδικών, και «Σ1 x y»),
     WGS84 «39.1975, 20.8845» (και ανάποδα), μοίρες-λεπτά-δεύτερα «39°11'51"N 20°53'04"E».
     → {egsa:[x,y]} ή {ll:[lat,lon]} ή null */
  function coord(s) {
    s = String(s || '').trim();
    if (!s) return null;
    const fix = v => parseFloat(String(v).replace(',', '.'));
    // μοίρες-λεπτά-δεύτερα: μόνο για την Ελλάδα, άρα τα γράμματα ημισφαιρίου (N/E, Β/Α…) αγνοούνται· και με τη σειρά λ-φ
    if (/[°º'′"″]/.test(s)) {
      const n = s.replace(/[NSEWΒΝΑΔnsewβναδ]/g, ' ').match(/\d+(?:[.,]\d+)?/g) || [];
      if (n.length !== 6) return null;
      const d = n.map(fix), ok = d[1] < 60 && d[2] < 60 && d[4] < 60 && d[5] < 60;
      return ok ? wgs(d[0] + d[1] / 60 + d[2] / 3600, d[3] + d[4] / 60 + d[5] / 3600) : null;
    }
    let t = s.split(/[\s;]+/).map(x => x.replace(/^,+|,+$/g, '')).filter(Boolean);
    if (t.length === 1 && (t[0].match(/,/g) || []).length === 1) t = t[0].split(',');
    const num = x => /^-?\d+(?:[.,]\d+)?$/.test(x);
    // επιτρέπεται το πολύ ΕΝΑ όνομα σημείου μπροστά (π.χ. «Σ1 x y» ή «12 x y h»)· λέξεις αλλού = απλή αναζήτηση κειμένου
    if (t.length && !num(t[0])) t = t.slice(1);
    if (t.length < 2 || t.length > 4 || !t.every(num)) return null;
    const v = t.map(fix);
    // ΕΓΣΑ87: οποιοδήποτε διαδοχικό ζεύγος x,y (ή y,x) μέσα στα όρια της Ελλάδας (π.χ. «α/α x y h»)
    for (let k = 0; k + 1 < v.length; k++) {
      const a = v[k], b = v[k + 1];
      if (a > 100000 && a < 1100000 && b > 3800000 && b < 4700000) return { egsa: [a, b] };
      if (b > 100000 && b < 1100000 && a > 3800000 && a < 4700000) return { egsa: [b, a] };
    }
    // WGS84: ακριβώς δύο αριθμοί με δεκαδικά (όχι «Ζηρός 39 20» ή ακέραιοι αριθμοί)
    if (t.length === 2 && t.every(x => /[.,]\d/.test(x))) return wgs(v[0], v[1]);
    return null;
  }
  function wgs(a, b) {
    if (a >= 34 && a <= 42.5 && b >= 19 && b <= 30) return { ll: [a, b] };
    if (b >= 34 && b <= 42.5 && a >= 19 && a <= 30) return { ll: [b, a] };
    return null;
  }
  // ΚΑΕΚ: ακριβώς 12 ψηφία (και γραμμένο 5-2-5 με κενά)· όχι τηλέφωνα (10 ψηφία) ή ΑΦΜ (9 ψηφία)
  const isKaek = s => { s = String(s || '').trim(); return /^\d{12}(?:\/\d+){0,2}$/.test(s) || /^\d{5}\s\d{2}\s\d{5}$/.test(s) };
  window.SmartQ = { parse, norm, stem, coord, isKaek };
})();
