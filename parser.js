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
    uren: re(`(?<![\\p{L}\\d])(?:(?:ongeveer|zo'n|circa|ruim|bijna) )?(${G}) (?:uurtjes?|uren|uur)(?![\\p{L}])(?: lang)?(?: (?:aan het werk|bezig|gewerkt)(?: geweest)?)?`),
    postcode: re('(?:postcode )?\\b([1-9]\\d{3}) ?([a-z]{2})\\b'),
    huisnummer: re('huisnummer (\\d+ ?[a-z]?)(?![\\p{L}\\d])'),
    klant: re('(?:(?:ik ben )?(?:vandaag |even )?bij (?:de )?)?((?:meneer|mevrouw|familie) (?:(?:van|de|der|den) )*[\\p{L}-]+)(?: (?:thuis )?geweest)?'),
    bedrag: re(`(?:(?:totaal)?bedrag|totaalprijs|kosten)? ?(?:€ ?(\\d+(?:[.,]\\d+)?)|(\\d+(?:[.,]\\d+)?) ?euro)`),
  };
  // Telefoon, mail en straat. Straatnamen herkennen we aan de uitgang (spraak schrijft ze met hoofdletter).
  const TELEFOON = /(?:(?:telefoon(?:nummer)?|mobiel(?:e nummer)?)(?: is)?[: ]+)?(?<![\d\p{L}])((?:\+31|0031|0)(?:[ -]?\d){9})(?!\d)/iu;
  const MAIL = /(?:(?<![\\p{L}])(?:e-?)?mail(?:adres)?(?: is)?[: ]+([\p{L}\d._-]+(?: [\p{L}\d._-]+){0,4}?)|(?<![\p{L}\d])([\p{L}\d._+-]+(?: punt [\p{L}\d_-]+)*))(?:@| apenstaartje | apenstaart | at )([\p{L}\d-]+(?:(?:\.| punt )[\p{L}\d-]+)+)/iu;
  const STRAAT = /(?:(?:[Aa]an|[Ii]n|[Oo]p) (?:de |het )?)?(?:(?:[Ss]traat(?:naam)?|[Aa]dres)[: ]+)?(?<![\p{L}])(?!(?:Onderweg|Omweg|Uitweg)(?![\p{L}]))((?:(?:Van|De|Den|Het|Prins|Prinses|Koning|Koningin|Sint|Burgemeester|Jan|Oude|Nieuwe|Lange|Korte) (?:(?:der|den|de|van) )?)?[A-Z][\p{L}'-]*(?:straat|laan|weg|plein|gracht|kade|dijk|hof|dreef|singel|steeg|markt|plantsoen|dam))(?![\p{L}])(?: (?:(?:huis)?nummer )?(\d+[a-z]?)(?![\p{L}\d])(?! (?:uur|uren|x )))?/u;
  // Plaatsnaam: na "woonplaats", direct na de postcode, of na "in"/"te" met een hoofdletter.
  const PLAATSNAAM = "(?!(?:Rubberen|Rubber|Keukenkraan|Kraan|Lekkage|Verstopping|Ik|Er|Ze|Hij|We|Twee|Drie|Een|Uur|Quooker|Grohe|Hansgrohe|Verband|De |Het |Januari|Februari|Maart|April|Mei|Juni|Juli|Augustus|September|Oktober|November|December)(?![\\p{L}-]))"
    + "(?:(?:Den|Sint|Nieuw|Oud) )?(?:'s-)?[A-Z][\\p{L}'-]+(?: (?:aan|op) (?:den |de |het )?[A-Z][\\p{L}'-]+| aan [Zz]ee)?";
  const PLAATS = [
    re('(?<![\\p{L}])(?:[Ww]oonplaats|[Pp]laatsnaam|[Pp]laats)(?: is)?[: ]+(' + PLAATSNAAM + ')', 'u'),
    re('(?<=[1-9]\\d{3} ?[A-Za-z]{2}),? (?:(?:in|te) )?(' + PLAATSNAAM + ')', 'u'),
    re('(?<![\\p{L}])(?:[Ii]n|[Tt]e) (' + PLAATSNAAM + ')', 'u'),
  ];
  const mailDeel = s => s.replace(/ punt /gi, '.').replace(/ streepje /gi, '-').replace(/ /g, '').toLowerCase();

  // Maakt van gesproken zinnen een korte, nette omschrijving. Vaste regels, dus niet elke zin wordt herschreven.
  const GEDAAN = 'vervangen|gerepareerd|hersteld|vernieuwd|geplaatst|gemonteerd|aangesloten|ontstopt';
  function netjes(tekst) {
    let s = schoon(tekst)
      .replace(/(^|[.!?] )(?:(?:ja|nou|oke|oké|dus|eh+|uhm+|en|daar)(?![\p{L}])[,]? ?)+/giu, '$1')
      .replace(re(`(?<![\\p{L}])(?:ze|zij|hij|de klant|die) (?:had|hadden|heeft|hebben) (?:last van )?(?:een )?(lekkage|verstopping|storing)[,.]? (?:en )?(?:ik heb |toen |dus )?(?:de |het )?(?=(?:[\\p{L}-]+ ){0,3}?(?:${GEDAAN}))`, 'giu'), 'in verband met $1 ')
      .replace(re(`(?<![\\p{L}])(een|twee|drie|de|het) ((?:[\\p{L}\\d-]+ ){0,4}?[\\p{L}\\d-]+) heb ik (?:ook )?(${GEDAAN})`, 'giu'), '$1 $2 $3')
      .replace(/(?<![\p{L}])ik heb (?:ook )?/giu, '')
      .replace(/([^.!?,]) (?=(?:er (?:is|zijn|werd) |verder |daarnaast ))/giu, '$1. ')
      .replace(/(?<![\p{L}])ook /giu, '')
      .replace(/quooker ?(flex|front|fusion)/gi, (m, model) => 'Quooker ' + model[0].toUpperCase() + model.slice(1).toLowerCase())
      .replace(/hans ?grohe/gi, 'Hansgrohe')
      .replace(/(?<=[\p{L}\d] )Kraan/gu, 'kraan');
    s = schoon(s).replace(/(^|[.!?] )(\p{Ll})/gu, (m, voor, letter) => voor + letter.toUpperCase());
    return s && s + '.';
  }

  // Wat spraakherkenning er soms van maakt.
  const verbeter = s => String(s || '').replace(/keuken ?(?:raam|kraam|graan|kraag|kraan)(?![\p{L}])/giu, 'keukenkraan').replace(/(?<![\p{L}])kraam(?![\p{L}])/giu, 'kraan');

  // "de pakking van de kraan" gaat over de pakking, niet over een nieuwe kraan.
  const ONDERDEEL_VAN = /(rubberen |rubber\w* |ringetje |pakking |mousseur |afdichting(sring)? )+(van|aan|in|op) (de |een )?(keuken)?kraan( vervangen| vernieuwd)?/gu;

  const MARKERS = re('(?<![\\p{L}])(klant|werkzaamheden|materialen|materiaal)(?![\\p{L}])', 'giu');

  function ontleed(tekst) {
    let rest = verbeter(tekst).replace(/\s+/g, ' ').trim();
    const uit = {klant:'', straat:'', telefoon:'', email:'', postcode:'', huisnummer:'', plaats:'', werk:'', materialen:'', uren:'', bedrag:''};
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
    const zoekPlaats = patroon => haal(patroon, m => { uit.plaats = m[1]; });
    zoekPlaats(PLAATS[0]);
    if (!uit.plaats) zoekPlaats(PLAATS[1]);
    pak('postcode', m => m[1] + ' ' + m[2].toUpperCase());
    pak('huisnummer', m => m[1].replace(' ', ''));
    haal(STRAAT, m => { uit.straat = m[1]; if (m[2] && !uit.huisnummer) uit.huisnummer = m[2]; });
    if (!uit.plaats) zoekPlaats(PLAATS[2]);
    rest = rest.replace(/(?:aantal )?uren[:]? (?=\d|een|twee|drie|vier|vijf|zes|anderhalf)([\p{L}\d,.]+)/iu, '$1 uur');
    pak('uren', m => nl(num(m[1])));
    // "er is een bedrag afgesproken van 2500"
    rest = rest.replace(/(?:er is )?(?:een )?(?:vast )?(?:bedrag |prijs )?(?:afgesproken|bedrag van|prijs van)(?: (?:een )?(?:bedrag|prijs))?(?: (?:van|voor|op))? (?:€ ?)?(\d+(?:[.,]\d+)?)(?![.,]?\d)(?: euro)?/i, ' $1 euro ');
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
    uit.werk = netjes(uit.werk);
    return uit;
  }

  // Keukenkranen (zoekwoord "keukenkraan") heten "Merk Model Kleur" en worden apart en streng vergeleken.
  // Alleen als precies één kraan past bij alles wat je noemt, inclusief het model, kiest de app zelf.
  const KLEUR = ['chroom', 'zwart', 'rvs', 'mat', 'goud'];
  const ALGEMEEN = ['keukenkraan', 'kraan', 'mengkraan', 'kokendwaterkraan'];
  // Zo schrijft spraakherkenning merken en kleuren soms op.
  const ANDERS = [[/\bhans ?gro(?:he|e|ë)\b/g, 'hansgrohe'], [/\b(?:groe|groë)\b/g, 'grohe'], [/\b(?:cooker|kooker|kwoker|quoker|koeker)\b/g, 'quooker'],
    [/\b(?:tallis|talys)\b/g, 'talis'], [/\b(?:sesis|cesis)\b/g, 'zesis'], [/\b(?:chrome|chromen|chromé)\b/g, 'chroom'], [/\bzwarte\b/g, 'zwart'],
    [/\bmat ?zwart\b/g, 'mat zwart'], [/\bquooker(flex|front|fusion)\b/g, 'quooker $1'], [/\b(?:r ?v ?s|roestvrij staal|roestvrijstalen)\b/g, 'rvs'], [/\bgouden\b/g, 'goud'],
    [/\bm ?(\d\d)\b/g, 'm$1'], [/\bkeuken kraan\b/g, 'keukenkraan'], [/\bkokend ?water ?kraan\b/g, 'kokendwaterkraan'],
    [/\buittrekbare\b/g, 'uittrekbaar'], [/\bluxere?\b/g, 'luxe']];
  const normaal = s => ANDERS.reduce((t, [zoek, door]) => t.replace(zoek, door), String(s || '').toLowerCase())
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const woordenVan = s => normaal(s).split(/[^a-z0-9]+/).filter(Boolean);
  const isKraan = p => woordenVan(p.naam + ' ' + String(p.zoekwoorden || '').replace(/,/g, ' ')).includes('keukenkraan');

  function zoekKranen(tekst, kranen) {
    const info = kranen.map(p => {
      const w = woordenVan(p.naam).filter(x => !ALGEMEEN.includes(x));
      const merk = woordenVan(p.naam)[0] === 'keukenkraan' ? '' : w[0];
      return {p, woorden:new Set(w), merk, model:new Set(w.filter(x => x !== merk && !KLEUR.includes(x)))};
    });
    const bekend = new Set(info.flatMap(k => [...k.woorden]));
    // Deze woorden wijzen ook zonder "keukenkraan" op een kraan.
    const trigger = new Set(info.filter(k => k.merk).flatMap(k => [k.merk, ...k.model]));
    const genoemd = [];
    // "de oude kraan" telt niet: die gaat eruit.
    for (const zin of normaal(tekst).split(/[.;,!?](?!\d)| en | maar | door | voor /)) {
      const w = zin.replace(ONDERDEEL_VAN, ' ').split(/[^a-z0-9]+/).filter(Boolean);
      if (w.includes('oude') || w.includes('oud')) continue;
      // "rubber van de kraan" is geen nieuwe kraan.
      // Elke genoemde kraan krijgt meteen een regel; weg kan met het kruisje.
      const los = w.includes('kraan');
      const raak = [...new Set(w.filter(x => bekend.has(x)))];
      const algemeen = w.some(x => ALGEMEEN.includes(x) && x !== 'kraan');
      if (!algemeen && !los && !raak.some(x => trigger.has(x))) continue;
      let i = w.findIndex(x => bekend.has(x) || ALGEMEEN.includes(x));
      while (i > 0 && (bekend.has(w[i - 1]) || ALGEMEEN.includes(w[i - 1]))) i--;
      const aantal = i > 0 && new RegExp('^' + G + '$').test(w[i - 1]) ? num(w[i - 1]) : 1;
      genoemd.push({raak, aantal});
    }
    const uit = [];
    for (const {raak, aantal} of genoemd.sort((a, b) => b.raak.length - a.raak.length)) {
      // Beste kanshebbers: eerst op model, dan op het totaal aantal woorden dat klopt.
      const score = k => raak.reduce((s, x) => s + (k.model.has(x) ? 10 : k.woorden.has(x) ? 1 : 0), 0);
      const hoogste = Math.max(0, ...info.map(score));
      const beste = info.filter(k => score(k) === hoogste);
      const zeker = raak.length && beste.length === 1 && raak.every(x => beste[0].woorden.has(x)) && raak.some(x => beste[0].model.has(x));
      const ids = beste.map(k => k.p.id);
      const al = uit.find(r => r.kraanIds.some(id => ids.includes(id)));
      if (al) { al.aantal = Math.max(al.aantal, aantal); continue; }
      if (!raak.length && uit.length) continue;
      const merken = new Set(beste.map(k => k.merk));
      uit.push(zeker
        ? {id:beste[0].p.id, naam:beste[0].p.naam, prijs:beste[0].p.prijs, aantal, los:false, kraanIds:ids}
        : {id:'', naam:(merken.size === 1 && beste[0].merk ? beste[0].merk + ' ' : '') + 'keukenkraan', prijs:'', aantal, los:false, keuzes:ids, kraanIds:ids});
    }
    return uit.map(({kraanIds, ...r}) => r);
  }

  // Zakelijke omschrijving voor de klant. Neemt nooit spreektaal over: alleen wat herkend is.
  const DINGEN = 'keukenkraan|kraan|sifon|afvoer|leiding|toilet|wasbak|gootsteen|boiler|cv-ketel|ketel|radiator|thermostaat|douche|warmtepomp|stopkraan|vaatwasser|dakgoot';
  const ACTIES = 'vervangen|gerepareerd|hersteld|ontstopt|bijgevuld|ontlucht|afgesteld|schoongemaakt|gecontroleerd|aangesloten';
  function samenvatting(tekst, regels) {
    const t = verbeter(tekst).toLowerCase();
    const hoofd = s => s.charAt(0).toUpperCase() + s.slice(1);
    const zinnen = [];
    const kraan = /(?<![\p{L}])(keuken)?kraan(?![\p{L}])/u.exec(t);
    const klacht = t.match(/(?<![\p{L}])(lekkage|verstopping|storing)(?:s|en)?(?![\p{L}])/u);
    if (klacht) {
      const genoemd = t.match(re(klacht[1] + ' (?:aan|met|van|bij|in) (?:een |de |het )?(' + DINGEN + '|keukenkraan)(?![\\p{L}])'));
      const waar = genoemd ? genoemd[1] : kraan ? kraan[0] : '';
      const wat = klacht[1] + (waar ? ' aan de ' + waar : '');
      zinnen.push(/(?<![\p{L}])(opgelost|verholpen|gerepareerd|gemaakt)(?![\p{L}])/u.test(t) ? hoofd(wat) + ' verholpen.' : 'Melding: ' + wat + '.');
    }
    const lijst = (regels || []).filter(r => r.naam);
    const open = r => r.keuzes && !r.id;
    const aantal = r => num(r.aantal) > 1 ? nl(num(r.aantal)) + '× ' : '';
    const delen = lijst.filter(r => !open(r)).map(r => aantal(r) + r.naam);
    // Handelingen zonder bijbehorend onderdeel, bijvoorbeeld "afvoer ontstopt".
    const gedaan = new Set();
    const zonderDeel = t.replace(ONDERDEEL_VAN, ' ');
    // Een nieuwe kraan noemen we altijd apart, ook als het model er al bij staat.
    const isTap = r => r.keuzes || /quooker|grohe|keukenkraan/i.test(r.naam);
    const kraanVervangen = lijst.some(isTap) && /(?<![\p{L}-])(keuken)?kraan(?![\p{L}])[^.;!?]{0,25}?(?<![\p{L}])(vervangen|vernieuwd)|(?<![\p{L}])nieuwe (keuken)?kraan/u.test(zonderDeel);
    if (kraanVervangen) gedaan.add('Keukenkraan vervangen.');
    for (const stuk of zonderDeel.split(/[.;!?]| en | maar /)) {
      const actie = stuk.match(re('(?<![\\p{L}])(' + ACTIES + ')(?![\\p{L}])'));
      const ding = stuk.match(re('(?<![\\p{L}-])(' + DINGEN + ')(?![\\p{L}])'));
      if (actie && ding && !(actie[1] === 'vervangen' && /kraan/.test(ding[1]) && lijst.some(isTap)) && !lijst.filter(r => !open(r)).some(r => r.naam.toLowerCase().includes(ding[1]))) gedaan.add(hoofd(ding[1]) + ' ' + actie[1] + '.');
    }
    zinnen.push(...gedaan);
    // Type nog niet gekozen: wel vertellen dat er een nieuwe komt.
    // Alleen "geplaatst" schrijven als dat ook gezegd is.
    if (/(?<![\p{L}])(vervangen|vernieuwd|geplaatst|gemonteerd|ge[iï]nstalleerd|nieuwe)(?![\p{L}])/u.test(t)) lijst.filter(r => open(r) && !kraanVervangen).forEach(r => zinnen.push((num(r.aantal) > 1 ? nl(num(r.aantal)) + ' nieuwe keukenkranen' : 'Eén nieuwe keukenkraan') + ' geplaatst.'));
    if (delen.length) zinnen.push('Geplaatst: ' + delen.join(', ').replace(/, ([^,]*)$/, ' en $1') + '.');
    if (/(?<![\p{L}])(rubberen|rubber(tje)?s?|pakking(en)?|afdichting(sring)?)(?![\p{L}])/u.test(t))
      zinnen.push(/(?<![\p{L}])(vervangen|vernieuwd)(?![\p{L}])/u.test(t) ? 'Rubberen pakking vervangen.' : 'Rubberen pakking meegenomen als klein materiaal.');
    return zinnen.join('\n');
  }

  // Zoekt producten uit de lijst in de tekst, met het aantal dat ervoor staat.
  function zoekProducten(tekst, producten) {
    tekst = verbeter(tekst);
    let t = ' ' + tekst.toLowerCase() + ' ';
    const woorden = new Map();
    for (const p of producten.filter(p => !isKraan(p))) {
      for (const w of [p.naam, ...String(p.zoekwoorden || '').split(',')].map(w => w.trim().toLowerCase()).filter(Boolean)) {
        if (!woorden.has(w)) woorden.set(w, p);
      }
    }
    const uit = new Map();
    for (const [w, p] of [...woorden].sort((a, b) => b[0].length - a[0].length)) {
      const zoek = re(`(?<![\\p{L}\\d])(?:(${G}) (?:stuks? |x )?)?${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'giu');
      t = t.replace(zoek, (alles, aantal) => {
        const regel = uit.get(p.id) || {id:p.id, naam:p.naam, prijs:p.prijs, aantal:0, los:false};
        // Dezelfde naam twee keer noemen telt niet dubbel; een genoemd aantal wint.
        regel.aantal = Math.max(regel.aantal, aantal ? num(aantal) : 1);
        uit.set(p.id, regel);
        return ' | ';
      });
    }
    return [...zoekKranen(tekst, producten.filter(isKraan)), ...uit.values()];
  }

  const KLEIN = /rubber|ringetje|schroef|schroeven|schroefje|boutje|bouten|moertje|moeren|klein (?:materiaal|gereedschap)|pakking/i;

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

  const api = {ontleed, samenvatting, zoekProducten, bereken, ontleedProduct, num, nl, KLEIN};
  Object.assign(root, api);
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
