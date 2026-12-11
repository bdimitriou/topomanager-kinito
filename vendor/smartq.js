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
    const years = [], typeSet = new Set(), statusSet = new Set(), placeStems = [], placeNames = [], rest = [];
    let debt = false, paid = false, relYear = false;
    for (const tok of q.split(/[\s,;]+/).filter(Boolean)) {
      const st = stem(tok);
      if (/^(19[5-9]\d|20\d\d)$/.test(tok) && +tok <= now + 1 && !isPerson(tok)) { years.push(tok); continue }
      if (/^(φετος|εφετος|φετιν(α|ες|ο|ος|η|οι|ων))$/.test(tok)) { years.push(String(now)); relYear = true; continue }
      if (/^(περσι|περυσι|περσιν(α|ες|ο|ος|η|οι|ων))$/.test(tok)) { years.push(String(now - 1)); relYear = true; continue }
      if (DEBT.some(d => tok.startsWith(norm(d)))) { debt = true; continue }
      if (PAID.some(d => tok.startsWith(norm(d)))) { paid = true; continue }
      const si = sStem.map((ws, i) => ws.some(w => near(w, st)) ? i : -1).filter(i => i >= 0);
      if (st.length >= 5 && si.length) { si.forEach(i => statusSet.add(statuses[i])); continue }
      const ti = tStem.map((ws, i) => ws.some(w => near(w, st)) ? i : -1).filter(i => i >= 0);
      if (st.length >= 5 && ti.length) { ti.forEach(i => typeSet.add(types[i])); continue }
      // περιοχή: η λέξη πρέπει να είναι αρχή του ονόματος (όχι το αντίθετο) και να μην είναι όνομα πελάτη
      const pm = st.length >= 4 && !isPerson(tok) ? [...places.keys()].filter(p => p.startsWith(st) || st === p) : [];
      if (pm.length) { placeStems.push(pm); placeNames.push(places.get(pm[0])); continue }
      rest.push(tok);
    }
    const lab = [];
    if (typeSet.size) lab.push('Είδος: ' + [...typeSet].join(' ή '));
    if (placeNames.length) lab.push('Περιοχή: ' + placeNames.join(', '));
    if (years.length) lab.push('Έτος: ' + [...new Set(years)].join(' ή '));
    if (statusSet.size) lab.push('Κατάσταση: ' + [...statusSet].join(' ή '));
    if (debt) lab.push('χρωστούν');
    if (paid) lab.push('εξοφλημένες');
    if (rest.length) lab.push('κείμενο: «' + rest.join(' ') + '»');
    // «έξυπνη» μόνο αν αναγνωρίστηκαν 2+ πράγματα, ή ένα «καθαρό» φίλτρο (είδος, κατάσταση, οφειλή)
    const nRec = (typeSet.size ? 1 : 0) + placeNames.length + (years.length ? 1 : 0) + (statusSet.size ? 1 : 0) + (debt ? 1 : 0) + (paid ? 1 : 0);
    const smart = nRec >= 2 || typeSet.size > 0 || statusSet.size > 0 || debt || paid || placeNames.length > 0 || relYear;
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
      if (placeStems.length) { const ps = jPlace(j); if (!placeStems.every(m => m.some(p => ps.some(x => near(x, p))))) return false }
      const s = j._s || '';
      return restSt.every(o => s.includes(o.w) || (o.s.length >= 4 && s.includes(o.s)));
    };
    return out;
  }
  window.SmartQ = { parse, norm, stem };
})();
