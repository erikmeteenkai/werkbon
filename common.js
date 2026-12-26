// Gedeeld door de werkbon- en de voorraadpagina.
const $ = id => document.getElementById(id);
const store = (k,v) => { try { if (v===undefined) return localStorage.getItem(k)||''; localStorage.setItem(k,v); } catch { return ''; } };
const meld = (tekst, soort='', id='melding') => { $(id).textContent = tekst; $(id).className = 'melding ' + soort; };
async function api(data) {
  const sleutel = store('werkbon-sleutel');
  if (!sleutel) throw new Error('vul eerst de sleutel in bij Instellingen');
  const res = await (await fetch(SCRIPT_URL, {method:'POST', body:JSON.stringify({sleutel, ...data})})).json();
  if (res.ok !== true) throw new Error(res.fout || 'onbekend antwoord');
  return res;
}
// Spraak
const Spraak = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
const stop = () => rec?.stop();
const FOUT = {
  "not-allowed":"De microfoon is geblokkeerd. Tik op het slotje naast het adres en zet Microfoon op Toestaan.",
  "service-not-allowed":"Spraakherkenning staat uit op dit apparaat. Gebruik de microfoon op je toetsenbord.",
  "audio-capture":"Er is geen microfoon gevonden. Sluit er een aan of kies de juiste in je browserinstellingen.",
  "network":"De spraakdienst is niet bereikbaar in deze browser. Gebruik gewone Chrome of Edge, of typ.",
  "no-speech":"Ik hoorde niets. Tik nog eens op de knop en begin meteen te praten, dicht bij de telefoon.",
  "language-not-supported":"Nederlands wordt hier niet ondersteund. Gebruik de microfoon op je toetsenbord.",
};
function microfoon(knop, vak, na) {
  const tekstKnop = knop.textContent, status = knop.id + "status";
  if (!Spraak) { knop.disabled = true; return meld("Deze browser kan niet meeluisteren. Gebruik de microfoon op je toetsenbord.", "fout", status); }
  knop.onclick = () => {
    if (rec) return stop();
    const basis = vak.value.trim();
    let gehoord = false, fout = "";
    rec = new Spraak();
    rec.lang = "nl-NL"; rec.continuous = true; rec.interimResults = true;
    rec.onstart = () => meld("Microfoon start…", "", status);
    rec.onaudiostart = () => meld("Ik luister. Praat maar.", "goed", status);
    rec.onspeechstart = () => meld("Ik hoor je…", "goed", status);
    rec.onresult = e => {
      gehoord = true;
      vak.value = (basis + " " + Array.from(e.results).map(r => r[0].transcript.trim()).join(" ")).trim(); na();
    };
    rec.onerror = e => { fout = FOUT[e.error] || "Luisteren lukte niet (" + e.error + "). Typen kan ook."; };
    rec.onend = () => {
      rec = null; knop.classList.remove("live"); knop.textContent = tekstKnop;
      if (fout) meld(fout, "fout", status);
      else if (gehoord) meld("Klaar. Controleer de velden hieronder.", "goed", status);
      else meld("Gestopt zonder tekst. Controleer je microfoon of gebruik die op je toetsenbord.", "fout", status);
    };
    try { rec.start(); knop.classList.add("live"); knop.textContent = "Stop"; }
    catch (err) { rec = null; meld("De microfoon kon niet starten: " + err.message, "fout", status); }
  };
}
