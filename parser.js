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
  // Telefoon, mail en straat. Straatnamen herkennen we aan de uitgang (spraak schrijft ze met hoofdletter).
  const TELEFOON = /(?:(?:telefoon(?:nummer)?|mobiel(?:e nummer)?)(?: is)?[: ]+)?(?<![\d\p{L}])((?:\+31|0031|0)(?:[ -]?\d){9})(?!\d)/iu;
  const MAIL = /(?:(?<![\\p{L}])(?:e-?)?mail(?:adres)?(?: is)?[: ]+([\p{L}\d._-]+(?: [\p{L}\d._-]+){0,4}?)|(?<![\p{L}\d])([\p{L}\d._+-]+(?: punt [\p{L}\d_-]+)*))(?:@| apenstaartje | apenstaart | at )([\p{L}\d-]+(?:(?:\.| punt )[\p{L}\d-]+)+)/iu;
  const STRAAT = /(?:(?:[Aa]an|[Ii]n|[Oo]p) (?:de |het )?)?(?:(?:[Ss]traat(?:naam)?|[Aa]dres)[: ]+)?(?<![\p{L}])(?!(?:Onderweg|Omweg|Uitweg)(?![\p{L}]))((?:(?:Van|De|Den|Het|Prins|Prinses|Koning|Koningin|Sint|Burgemeester|Jan|Oude|Nieuwe|Lange|Korte) (?:(?:der|den|de|van) )?)?[A-Z][\p{L}'-]*(?:straat|laan|weg|plein|gracht|kade|dijk|hof|dreef|singel|steeg|markt|plantsoen|dam))(?![\p{L}])(?: (?:(?:huis)?nummer )?(\d+[a-z]?)(?![\p{L}\d])(?! (?:uur|uren|x )))?/u;
  const mailDeel = s => s.replace(/ punt /gi, '.').replace(/ streepje /gi, '-').replace(/ /g, '').toLowerCase();

  const MARKERS = re('(?<![\\p{L}])(klant|werkzaamheden|materialen|materiaal)(?![\\p{L}])', 'giu');

  function ontleed(tekst) {
    let rest = String(tekst || '').replace(/\s+/g, ' ').trim();
    const uit = {klant:'', straat:'', telefoon:'', email:'', postcode:'', huisnummer:'', werk:'', materialen:'', uren:'', bedrag:''};
    const pak = (naam, waarde) => {
      const m = rest.match(PATROON[naam]);
      if (m) { uit[naam] = waarde(m); rest = rest.replace(m[0], ' '); }
    };
    const haal = (patroon, zet) => {
      const m = rest.match(patroon);
      if (m) { zet(m); rest = rest.replace(m[0], ' '); }
    };
    haal(MAIL, m => { uit.email = mailDeel(m[1] || m[2]) + '@' + mailDeel(m[3]); });
    haal(TELEFOON, m => { uit.telefoon = m[1].replace(/[ -]/g, ''); });
    pak('postcode', m => m[1] + ' ' + m[2].toUpperCase());
    pak('huisnummer', m => m[1].replace(' ', ''));
    haal(STRAAT, m => { uit.straat = m[1]; if (m[2] && !uit.huisnummer) uit.huisnummer = m[2]; });
    rest = rest.replace(/(?:aantal )?uren[:]? (?=\d|een|twee|drie|vier|vijf|zes|anderhalf)([\p{L}\d,.]+)/iu, '$1 uur');
    pak('uren', m => nl(num(m[1])));
    rest = rest.replace(/(?:totaal)?bedrag[:]? (\d+(?:[.,]\d+)?)(?![.,]?\d| ?euro)/i, '$1 euro');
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
  // Past een woord bij meerdere typen en noem je het type niet, dan komt er een keuzeregel.
  function zoekProducten(tekst, producten) {
    let t = ' ' + String(tekst || '').toLowerCase() + ' ';
    const woorden = new Map();
    for (const p of producten) {
      for (const w of [p.naam, ...String(p.zoekwoorden || '').split(',')].map(w => w.trim().toLowerCase()).filter(Boolean)) {
        if (!woorden.has(w)) woorden.set(w, new Set());
        woorden.get(w).add(p);
      }
    }
    const uit = new Map();
    for (const [w, set] of [...woorden].sort((a, b) => b[0].length - a[0].length)) {
      const zoek = re(`(?<![\\p{L}\\d])(?:(${G}) (?:stuks? |x )?)?${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'giu');
      t = t.replace(zoek, (alles, aantal, plek, heel) => {
        let kandidaten = [...set];
        if (kandidaten.length > 1) {
          // Staat het type vlak voor of na het woord ("luxe keukenkraan", "keukenkraan type luxe")?
          const buurt = heel.slice(Math.max(0, plek - 25), plek + alles.length + 30).split(/[^\p{L}\d]+/u);
          const raak = kandidaten.filter(p => {
            const type = p.naam.toLowerCase().split(' ').filter(x => !w.split(' ').includes(x) && !w.includes(x));
            // "uittrekbare" telt ook als "uittrekbaar".
            const stam = s => s.replace(/e$/, "").replace(/aa|ee|oo|uu/g, m => m[0]);
            return type.length && type.every(x => buurt.some(b => stam(b) === stam(x)));
          });
          if (raak.length === 1) kandidaten = raak;
        }
        const een = kandidaten.length === 1 ? kandidaten[0] : null;
        // Al een regel voor een van deze typen? Dan geen tweede keuzeregel.
        if (!een && kandidaten.some(p => uit.has(p.id))) return ' | ';
        const sleutel = een ? een.id : 'keuze:' + kandidaten.map(p => p.id).join(',');
        const regel = uit.get(sleutel) || (een
          ? {id:een.id, naam:een.naam, prijs:een.prijs, aantal:0, los:false}
          : {id:'', naam:w, prijs:'', aantal:0, los:false, keuzes:kandidaten.map(p => p.id)});
        // Dezelfde naam twee keer noemen telt niet dubbel; een genoemd aantal wint.
        regel.aantal = Math.max(regel.aantal, aantal ? num(aantal) : 1);
        uit.set(sleutel, regel);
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
    const r = n => Math.round(n * 100) / 100;
    // De normale prijs wordt altijd berekend; een afspraak komt daar bovenop.
    const volExcl = arbeid + materiaal + overig, vol = volExcl * (1 + inst.btw / 100);
    const vast = num(afgesproken) > 0;
    const incl = vast ? num(afgesproken) : vol, excl = vast ? incl / (1 + inst.btw / 100) : volExcl;
    return {arbeid:r(arbeid), materiaal:r(materiaal), overig:r(overig), excl:r(excl), btw:r(incl - excl), incl:r(incl),
      vast, volExcl:r(volExcl), vol:r(vol), voordeel:r(vol - incl), misgelopen:r(volExcl - excl)};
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
