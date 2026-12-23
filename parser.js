// Herkent vaste woorden in gesproken tekst en rekent de werkbon uit. Geen AI.
(function (root) {
  const GETAL = {een:1, één:1, twee:2, drie:3, vier:4, vijf:5, zes:6, zeven:7, acht:8, negen:9, tien:10, elf:11, twaalf:12,
    half:0.5, anderhalf:1.5, tweeënhalf:2.5, drieënhalf:3.5, vierenhalf:4.5};
  const G = '(?:\\d+(?:[.,]\\d+)?|' + Object.keys(GETAL).join('|') + ')';
  const re = (s, f = 'iu') => new RegExp(s, f);
  const num = s => {
    if (s == null || s === '') return 0;
    const t = String(s).toLowerCase();
    if (t in GETAL) return GETAL[t];
    return Number(t.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.').replace(/[^\d.]/g, '')) || 0;
  };
  const nl = n => String(Math.round(n * 100) / 100).replace('.', ',');
  const schoon = s => s.replace(/\s+([,.])/g, '$1').replace(/([,.]){2,}/g, '$1').replace(/\s+/g, ' ').replace(/^[\s:,.;-]+|[\s,.;:-]+$/g, '');

  const PATROON = {
    uren: re(`(?<![\\p{L}\\d])(${G}) (?:uur|uren)(?: (?:lang )?(?:bezig geweest|gewerkt|bezig))?`),
    postcode: re('(?:postcode )?\\b([1-9]\\d{3}) ?([a-z]{2})\\b'),
    huisnummer: re('huisnummer (\\d+ ?[a-z]?)(?![\\p{L}\\d])'),
    klant: re('(?:bij )?((?:meneer|mevrouw|familie) (?:(?:van|de|der|den) )*[\\p{L}-]+)'),
    bedrag: re(`(?:(?:totaal)?bedrag|totaalprijs|kosten)? ?(?:€ ?(\\d+(?:[.,]\\d+)?)|(\\d+(?:[.,]\\d+)?) ?euro)`),
  };
  const MARKERS = re('(?<![\\p{L}])(klant|werkzaamheden|materialen|materiaal)(?![\\p{L}])', 'giu');

  function ontleed(tekst) {
    let rest = String(tekst || '').replace(/\s+/g, ' ').trim();
    const uit = {klant:'', postcode:'', huisnummer:'', werk:'', materialen:'', uren:'', bedrag:''};
    const pak = (naam, waarde) => {
      const m = rest.match(PATROON[naam]);
      if (m) { uit[naam] = waarde(m); rest = rest.replace(m[0], ' '); }
    };
    pak('postcode', m => m[1] + ' ' + m[2].toUpperCase());
    pak('huisnummer', m => m[1].replace(' ', ''));
    rest = rest.replace(/(?:aantal )?uren[:]? (?=\d|een|twee|drie|vier|vijf|zes|anderhalf)([\p{L}\d,.]+)/iu, '$1 uur');
    pak('uren', m => nl(num(m[1])));
    rest = rest.replace(/(?:totaal)?bedrag[:]? (\d+(?:[.,]\d+)?)(?! ?euro)/i, '$1 euro');
    pak('bedrag', m => nl(num(m[1] || m[2])));
    pak('klant', m => m[1]);
    const hits = [...rest.matchAll(MARKERS)];
    hits.forEach((h, i) => {
      const veld = {klant:'klant', werkzaamheden:'werk', materialen:'materialen', materiaal:'materialen'}[h[1].toLowerCase()];
      const stuk = schoon(rest.slice(h.index + h[0].length, hits[i + 1] ? hits[i + 1].index : rest.length));
      if (stuk) uit[veld] = stuk;
    });
    if (!uit.werk) uit.werk = schoon(hits.length ? rest.slice(0, hits[0].index) : rest);
    return uit;
  }

  // Zoekt producten uit de lijst in de tekst, met het aantal dat ervoor staat.
  function zoekProducten(tekst, producten) {
    let t = ' ' + String(tekst || '').toLowerCase() + ' ';
    const woorden = producten.flatMap(p => [p.naam, ...String(p.zoekwoorden || '').split(',')]
      .map(w => w.trim().toLowerCase()).filter(Boolean).map(w => ({w, p})))
      .sort((a, b) => b.w.length - a.w.length);
    const uit = new Map();
    for (const {w, p} of woorden) {
      const zoek = re(`(?<![\\p{L}\\d])(?:(${G}) (?:stuks? |x )?)?${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'giu');
      t = t.replace(zoek, (alles, aantal) => {
        const regel = uit.get(p.id) || {id:p.id, naam:p.naam, prijs:p.prijs, aantal:0, los:false};
        // Dezelfde naam twee keer noemen telt niet dubbel; een genoemd aantal wint.
        regel.aantal = Math.max(regel.aantal, aantal ? num(aantal) : 1);
        uit.set(p.id, regel);
        return ' | ';
      });
    }
    return [...uit.values()];
  }

  const KLEIN = /rubbertje|ringetje|schroef|schroeven|schroefje|boutje|bouten|moertje|moeren|klein (?:materiaal|gereedschap)|pakking/i;

  function bereken({uren, regels, klein, afgesproken}, inst) {
    const arbeid = num(uren) * inst.uurtarief;
    const materiaal = regels.reduce((s, r) => s + num(r.aantal) * num(r.prijs), 0);
    const overig = (klein ? inst.kleinmateriaal : 0) + inst.voorrijkosten;
    let excl = arbeid + materiaal + overig, incl = excl * (1 + inst.btw / 100);
    if (num(afgesproken)) { incl = num(afgesproken); excl = incl / (1 + inst.btw / 100); }
    const r = n => Math.round(n * 100) / 100;
    return {arbeid:r(arbeid), materiaal:r(materiaal), overig:r(overig), excl:r(excl), btw:r(incl - excl), incl:r(incl)};
  }

  // "Product mengkraan, prijs 89 euro exclusief btw, voorraad 5"
  function ontleedProduct(tekst, btw) {
    let t = String(tekst || '').replace(/\s+/g, ' ').trim();
    const inclusief = /inclusief|incl\.?(?![a-z])/i.test(t);
    const voorraad = t.match(re(`(?:voorraad|aantal) (${G})|(${G}) (?:stuks|op voorraad)`));
    if (voorraad) t = t.replace(voorraad[0], ' ');
    const prijs = t.match(re('(?:prijs|kost(?:en)?) ?€? ?(\\d+(?:[.,]\\d+)?)|€ ?(\\d+(?:[.,]\\d+)?)|(\\d+(?:[.,]\\d+)?) ?euro'));
    let bedrag = prijs ? num(prijs[1] || prijs[2] || prijs[3]) : 0;
    if (inclusief) bedrag = bedrag / (1 + btw / 100);
    const naam = schoon(t.replace(/^(nieuw )?product/i, '').split(/(?<![\p{L}])(?:prijs|kost|kosten|voor €|voorraad|aantal|inclusief|exclusief|incl|excl|€|\d+(?:[.,]\d+)? ?euro)/iu)[0]);
    return {naam, prijs: prijs ? nl(bedrag) : '', voorraad: voorraad ? String(num(voorraad[1] || voorraad[2])) : ''};
  }

  const api = {ontleed, zoekProducten, bereken, ontleedProduct, num, nl, KLEIN};
  Object.assign(root, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
