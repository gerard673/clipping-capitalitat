/**
 * Classificador automàtic de les pàgines dels reculls de premsa.
 *
 * Llegeix el text de cada pàgina del PDF, reconeix el format de la fitxa
 * (premsa, online, ràdio/TV, pàgines afegides a mà), ajunta els articles que
 * ocupen més d'una pàgina i decideix tipus, mitjà, titular, data, campanya,
 * idioma, territori i importància. Quan no pot decidir alguna cosa amb
 * seguretat, deixa la notícia "per revisar" i n'explica el motiu.
 *
 * Els criteris (campanyes, paraules clau, mitjans...) són a ./criteris.ts
 */

import {
  ABAST,
  CAMPANYA_GENERAL,
  CAMPANYES,
  ESTANDARDS_EMISSIO,
  IMPORTANCIA,
  MITJANS_ALIES,
  MITJANS_BARCELONA,
  MITJANS_CATALANS,
  MITJANS_RADIO,
  MITJANS_TV,
  PARAULES_CAPITALITAT,
  PARAULES_CONTEXT,
  SENSE_CAMPANYA,
  TEXT_MINIM,
  type EstandardEmissio,
} from "./criteris";

export type TipusPeca = "PREMSA" | "ONLINE" | "TV" | "RADIO" | "REVISTA" | "PENDENT";
export type Seccio = "PREMSA" | "ONLINE" | "TV" | "RADIO";
export type Importancia = "alta" | "mitjana" | "baixa";
export type EstatAuto = "pendent" | "revisat" | "arxivat";

export type PaginaEntrada = {
  /** Identificador de l'impacte, si la pàgina ja existeix a la base de dades. */
  id?: string;
  pageNumber: number;
  /** Última pàgina, si l'impacte ja era la unió de diverses pàgines. */
  pageEnd?: number | null;
  text: string;
  links?: string[];
  imageUrl?: string | null;
};

type Format =
  | "portada"
  | "separador"
  | "premsa"
  | "premsaAntic"
  | "online"
  | "onlineAntic"
  | "emissio"
  | "manual"
  | "continuacioEmissio"
  | "desconegut";

type Fitxa = {
  format: Format;
  seccioSeparador?: Seccio;
  mitja?: string;
  titol?: string;
  data?: string;
  url?: string;
  domini?: string;
  autor?: string;
  seccio?: string;
  pais?: string;
  regio?: string;
  paginaDiari?: string;
  frequencia?: string;
  difusio?: number;
  ots?: number;
  ave?: number;
  area?: string;
  amd?: number;
  tmu?: string;
  audienciaDiaria?: number;
  audienciaMensual?: number;
  valorDiari?: number;
  valorMensual?: number;
  codi?: string;
  docPart?: number;
  docTotal?: number;
  multipagina?: boolean;
  cos: string;
};

export type CampsImpacte = {
  media_type: TipusPeca;
  media_name: string;
  title: string;
  published_at: string;
  author: string | null;
  section: string | null;
  country: string | null;
  page_number: string | null;
  frequency: string | null;
  diffusion: number | null;
  ots: number | null;
  ave: number | null;
  area: string | null;
  url: string | null;
  source_domain: string | null;
  amd: number | null;
  tmu: string | null;
  audience_daily: number | null;
  audience_monthly: number | null;
  economic_daily: number | null;
  economic_monthly: number | null;
  campaign: string;
  topic: string;
  territory: string;
  language: string;
  importance: Importancia;
  status: EstatAuto;
  summary: string;
};

export type ResultatGrup = {
  /** id de l'impacte principal (si ja existia). */
  id?: string;
  pageStart: number;
  pageEnd: number | null;
  /** Totes les pàgines entrades que formen aquesta notícia (la primera és la principal). */
  pagines: PaginaEntrada[];
  camps: CampsImpacte;
  /** Motius pels quals cal revisar-la. Buit = classificada amb seguretat. */
  motius: string[];
  /** Clau per detectar repeticions (URL o codi del recull). */
  clau: string | null;
  /** Si s'ha descartat automàticament (per exemple, perquè és repetida), el motiu. */
  descartada?: string;
  /** Xifres de TV o ràdio calculades amb un estàndard (perquè la pàgina no en portava). */
  estimacio?: Estimacio;
  /** Si sembla (sense seguretat) la continuació d'una notícia anterior, la pàgina d'aquella notícia. */
  possibleContinuacioDe?: number;
};

export type ContextClassificacio = {
  /** Notícies ja existents en altres reculls: clau → descripció ("recull X, pàg. Y"). */
  existents?: Map<string, string>;
  /** Difusió → nom del mitjà, après d'altres pàgines (format antic sense nom). */
  mitjansPerDifusio?: Map<number, string>;
};

/* ------------------------------------------------------------------ */
/* Utilitats de text                                                  */
/* ------------------------------------------------------------------ */

export function normalitza(value: string) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘´`]/g, "'")
    .replace(/(\w)-\s*\n\s*(\w)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

function escapaRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const cacheRegex = new Map<string, RegExp>();

function regexParaula(paraula: string) {
  let regex = cacheRegex.get(paraula);
  if (!regex) {
    regex = new RegExp(`(^|[^a-z0-9])${escapaRegex(normalitza(paraula))}($|[^a-z0-9])`, "g");
    cacheRegex.set(paraula, regex);
  }
  regex.lastIndex = 0;
  return regex;
}

function comptaParaula(textNormalitzat: string, paraula: string) {
  const matches = textNormalitzat.match(regexParaula(paraula));
  return matches ? matches.length : 0;
}

function contéAlguna(textNormalitzat: string, paraules: string[]) {
  return paraules.some((paraula) => comptaParaula(textNormalitzat, paraula) > 0);
}

function numero(value?: string | null) {
  if (!value) return undefined;
  const net = value.replace(/[^\d]/g, "");
  return net ? Number(net) : undefined;
}

function euros(value?: string | null) {
  if (!value) return undefined;
  const net = value.replace(/\s|€/g, "");
  // Format espanyol: 31.076,73
  const normal = net.includes(",") ? net.replace(/\./g, "").replace(",", ".") : net.replace(/\./g, "");
  const parsed = Number(normal);
  return Number.isFinite(parsed) ? Math.round(parsed) : undefined;
}

function primer(text: string, regex: RegExp) {
  return text.match(regex)?.[1]?.trim() || undefined;
}

function netejaLinia(value: string) {
  return value.replace(/\uFFFE/g, "").replace(/\s+/g, " ").trim();
}

function linies(text: string) {
  return String(text || "")
    .split(/\n+/)
    .map(netejaLinia)
    .filter(Boolean)
    .filter((line) => !/^\d+\s*\/\s*\d+$/.test(line)) // peu de pàgina "93 / 140"
    .filter((line) => !/^P\.\d+$/.test(line)); // numeració "P.36"
}

/** Proporció de lletres sobre el total de caràcters: detecta text il·legible. */
function esLlegible(text: string) {
  const tokens = text.split(/\s+/).filter(Boolean);
  const curts = tokens.filter((t) => t.replace(/[^A-Za-zÀ-ÿ]/g, "").length <= 2).length;
  if (tokens.length >= 6 && curts / tokens.length > 0.55) return false; // "a rc e l ona d e b a t e"
  const chars = text.replace(/\s/g, "");
  if (chars.length < 40) return true;
  const lletres = chars.match(/[A-Za-zÀ-ÿ·]/g)?.length ?? 0;
  return lletres / chars.length > 0.72;
}

/* ------------------------------------------------------------------ */
/* TV i ràdio: minutatge i xifres estàndard                           */
/* ------------------------------------------------------------------ */

export type Estimacio = {
  estandard: string;
  /** Segons d'emissió, si la pàgina en diu el minutatge. */
  durada?: number;
  audiencia?: number;
  valor?: number;
};

function segonsDe(temps: string) {
  const parts = temps.split(":").map(Number);
  if (parts.some((p) => !Number.isFinite(p))) return undefined;
  if (parts.length === 1) return parts[0] * 60; // "al 38" → minut 38
  if (parts.length === 2) return parts[0] * 60 + parts[1]; // mm:ss
  return parts[0] * 3600 + parts[1] * 60 + parts[2]; // hh:mm:ss
}

/** Segons d'emissió a partir del minutatge: "Del minut 26:20 al 27:10", "De l'01:45 al 06:30". */
export function duradaEmissio(text: string) {
  const net = normalitza(text);
  const m = net.match(
    /\bdel?\s*(?:l')?\s*(?:minut\s+|segon\s+)?(\d{1,2}(?::\d{1,2}){1,2})\s+(?:al|a\s*l')\s*(?:minut\s+|segon\s+)?(\d{1,2}(?::\d{1,2}){0,2})\b/,
  );
  if (!m) return undefined;
  const inici = segonsDe(m[1]);
  const fi = segonsDe(m[2]);
  if (inici === undefined || fi === undefined) return undefined;
  const durada = fi - inici;
  return durada > 0 && durada <= 30 * 60 ? durada : undefined;
}

/** Primer estàndard de TV o ràdio que coincideix amb el mitjà, el programa, el titular o l'enllaç. */
export function trobaEstandard(textos: (string | undefined | null)[]): EstandardEmissio | undefined {
  const text = normalitza(textos.filter(Boolean).join(" ")).replace(/[^a-z0-9']+/g, " ");
  return ESTANDARDS_EMISSIO.find((estandard) => contéAlguna(text, estandard.paraules));
}

function estimaXifres(estandard: EstandardEmissio, durada?: number): Estimacio {
  const valor =
    durada && estandard.valorPerMinut !== undefined
      ? Math.round((durada / 60) * estandard.valorPerMinut)
      : estandard.valorSenseMinutatge;
  return { estandard: estandard.nom, durada, audiencia: estandard.audiencia, valor };
}

/* ------------------------------------------------------------------ */
/* Titulars                                                           */
/* ------------------------------------------------------------------ */

export const MOTIU_TITULAR = "El titular no s'ha llegit bé: escriu-lo mirant la pàgina.";

/** Paraules d'una o dues lletres que sí que existeixen (ca, es, en, fr, it) i sigles habituals. */
const PARAULES_CURTES = new Set(
  (
    "a i o u e y à è é ò ó ú í el la li lo en es és ha he hi ho ja jo de al un us no si sí ni mà ve va fa fe mi ma " +
    "ta te té tu ti bé ús dé sé su se le ya me da di yo ir ex an at as be by do go if in is it my of on or so to up " +
    "we du il et ne ce sa je ou où au gli ci vi ed"
  ).split(" "),
);

/** Arregla els espais que el PDF posa al voltant dels apòstrofs i les cometes ("d ’ Horta" → "d’Horta"). */
export function netejaTitol(titol: string) {
  return titol
    .replace(/\b([dlsnmt])\s*([’'])\s*(?=[A-Za-zÀ-ÿ])/gi, "$1$2")
    .replace(/([‘«“])\s+/g, "$1")
    .replace(/\s+([’»”])(?=\s|[:;,.!?]|$)/g, "$1")
    .replace(/\s+([:;,.!?])(?=\s|$)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Trossets de paraula solts ("m un d o", "congré s", "l a g ra") que delaten una lectura dolenta. */
function trossetsSolts(titol: string) {
  return titol.split(/\s+/).filter((token) => {
    if (/\d/.test(token) || /^[A-ZÀ-Ý]\.$/.test(token) || /^(https?:|www\.)/i.test(token)) return false;
    const lletres = token.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (!lletres || lletres.length > 2) return false;
    if (lletres.length === 2 && lletres === lletres.toUpperCase()) return false; // sigles: PP, IA, UE...
    return !PARAULES_CURTES.has(lletres.toLowerCase());
  }).length;
}

/**
 * Indica si un titular s'ha llegit malament del PDF. Passa sobretot a la premsa escrita, quan el
 * text és una imatge o les columnes es barregen: lletres soltes, paraules partides o frases
 * agafades a mitges.
 */
export function titolMalLlegit(titol: string, esPremsa: boolean) {
  const net = titol.trim();
  if (!net) return false;
  const paraules = net.split(/\s+/);
  const solts = trossetsSolts(net);
  if (solts >= 2 || (solts === 1 && paraules.length <= 4)) return true;

  const lletres = net.match(/[A-Za-zÀ-ÿ]/g) ?? [];
  const vocals = net.match(/[aeiouàèéíòóúïüAEIOUÀÈÉÍÒÓÚÏÜ]/g) ?? [];
  if (lletres.length >= 10 && vocals.length / lletres.length < 0.25) return true; // "UBMMFSFTZDIBSM..."
  const estranys = net.replace(/[\sA-Za-zÀ-ÿ0-9.,;:!?¡¿'’‘"“”«»()\-–—/&%€$#@+·…|]/g, "").length;
  if (estranys / net.replace(/\s/g, "").length > 0.1) return true; // "#2vŋZ-ŋ&ŋ()0ŋ"

  if (esPremsa) {
    if (/^[^A-Za-zÀ-ÿ0-9]*[a-zà-ÿ]/.test(net)) return true; // comença a mitja frase: "de la cita Barcelona..."
    if (/[A-Za-zÀ-ÿ]-\s+[a-zà-ÿ]/.test(net) || /[A-Za-zÀ-ÿ]-$/.test(net)) return true; // "Anto- ni", "perio- ción"
    if (lletres.length < 8) return true;
  }
  return false;
}

function capitalitza(value: string) {
  const petites = new Set(["de", "del", "la", "el", "les", "els", "i", "y", "d'", "l'", "en", "a"]);
  return value
    .toLowerCase()
    .split(" ")
    .map((word, index) => {
      if (index > 0 && petites.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function nomNet(value?: string) {
  if (!value) return undefined;
  let nom = value
    .replace(/^[@\-–·:\s]+/, "")
    .replace(/[\s\-–·:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  nom = nom.replace(/(\s+(de|del|de la|la|el|y|i|e|:|&))+\.?$/i, "").replace(/\.$/, "").trim();
  if (!nom || nom.length < 2) return undefined;
  if (nom === nom.toUpperCase() && nom.length > 5 && /[A-Z]{3}/.test(nom)) nom = capitalitza(nom);
  return nom;
}

/* ------------------------------------------------------------------ */
/* Dates                                                              */
/* ------------------------------------------------------------------ */

const MESOS: Record<string, number> = {
  gen: 1, ene: 1, jan: 1,
  feb: 2, fev: 2,
  mar: 3,
  abr: 4, apr: 4,
  mai: 5, may: 5,
  jun: 6,
  jul: 7,
  ago: 8, aug: 8,
  set: 9, sep: 9,
  oct: 10, out: 10,
  nov: 11,
  des: 12, dic: 12, dec: 12,
};

const DIES = "(?:dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|lunes|martes|miercoles|miércoles|jueves|viernes|sabado|sábado|domingo|lun|mar|mie|mié|jue|vie|sab|sáb|dom)";

function dataFormatada(dia: number, mes: number, any: number) {
  if (!dia || !mes || !any || mes > 12 || dia > 31) return undefined;
  const anyComplet = any < 100 ? 2000 + any : any;
  return `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${anyComplet}`;
}

export function trobaData(text: string) {
  const numerica = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  const textual = normalitza(text).match(/\b(\d{1,2})\s+(?:de\s+|d')?([a-z]{3,})\.?,?\s+(?:de\s+|del\s+)?(\d{4})\b/);

  const candidats: { index: number; data?: string }[] = [];

  if (numerica) {
    candidats.push({
      index: numerica.index ?? 0,
      data: dataFormatada(Number(numerica[1]), Number(numerica[2]), Number(numerica[3])),
    });
  }

  if (textual) {
    const mes = MESOS[textual[2].slice(0, 3)];
    if (mes) {
      candidats.push({
        index: textual.index ?? 0,
        data: dataFormatada(Number(textual[1]), mes, Number(textual[3])),
      });
    }
  }

  return candidats.filter((c) => c.data).sort((a, b) => a.index - b.index)[0]?.data;
}

function esLiniaData(line: string) {
  const n = normalitza(line);
  return (
    new RegExp(`^${DIES},?\\s+\\d{1,2}`).test(n) ||
    /^\d{1,2}\s+(de\s+|d')?[a-z]+,?\s+(de\s+|del\s+)?\d{4}/.test(n) ||
    new RegExp(`^${DIES},?\\s+\\d{1,2}\\s+(de\\s+|d')?[a-z]+`).test(n) ||
    new RegExp(`^${DIES},?\\s+\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}`).test(n) ||
    /^▶?\s*\d{1,2}\s+[a-z]+\s+\d{4}/.test(n)
  );
}

/* ------------------------------------------------------------------ */
/* URLs i mitjans                                                     */
/* ------------------------------------------------------------------ */

function dominiDe(url?: string) {
  if (!url) return undefined;
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}

/** Reconstrueix una URL que al PDF ocupa diverses línies. */
function urlDelText(ls: string[]) {
  const index = ls.findIndex((line) => /^https?:\/\//i.test(line));
  if (index === -1) return undefined;
  let url = ls[index];
  for (let i = index + 1; i < ls.length; i++) {
    const next = ls[i];
    if (/\s/.test(next) || /^(audiencia|https?:)/i.test(next) || next.length < 2) break;
    if (!/[/\-_.?=&%]/.test(next) && !/^[a-z0-9-]+\/?$/i.test(next)) break;
    url += next;
  }
  return url;
}

function urlPrincipal(links: string[] | undefined, ls: string[]) {
  const deText = urlDelText(ls);
  const util = (links ?? []).filter((link) => /^https?:\/\//i.test(link) && !/\.(mp3|mp4|m4a)(\?|$)/i.test(link));
  if (deText) {
    const coincident = util.find((link) => link.startsWith(deText.slice(0, 30)));
    return coincident ?? deText;
  }
  return util[0] ?? (links ?? [])[0];
}

export function clauUrl(url?: string | null) {
  if (!url) return null;
  return url
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
}

function aliesMitja(...candidats: (string | undefined)[]) {
  for (const candidat of candidats) {
    if (!candidat) continue;
    const n = normalitza(candidat);
    for (const [clau, nom] of MITJANS_ALIES) {
      if (n.includes(normalitza(clau))) return nom;
    }
  }
  return undefined;
}

function nomMitja(nom: string | undefined, domini?: string) {
  const net = nomNet(nom);
  // Treu edicions i suplements: "La Vanguardia (Ed. Català) -QuèFem?" → "La Vanguardia"
  const base = net?.split(/\s+\(|\s+-\s*|\s+-(?=\S)/)[0]?.trim() || net;
  return aliesMitja(base, domini) ?? base ?? (domini ? domini : undefined);
}

function esAlgunMitja(textos: (string | undefined)[], llista: string[]) {
  const n = normalitza(textos.filter(Boolean).join(" "));
  return llista.some((item) => comptaParaula(n, item) > 0 || (item.includes(".") && n.includes(normalitza(item))));
}

/* ------------------------------------------------------------------ */
/* Lectura de cada format de fitxa                                    */
/* ------------------------------------------------------------------ */

function seccioDeSeparador(text: string): Seccio | undefined {
  const n = normalitza(text).replace(/[^a-z ]/g, "").trim();
  if (!n || n.length > 30) return undefined;
  if (/^(premsa|premsa escrita|prensa|prensa escrita|paper)$/.test(n)) return "PREMSA";
  if (/^(online|digital|internet|premsa digital|web)$/.test(n)) return "ONLINE";
  if (/^(tv|televisio|television|tele)$/.test(n)) return "TV";
  if (/^(radio|radios)$/.test(n)) return "RADIO";
  return undefined;
}

function titolAmbContinuacio(ls: string[], inici: number, atura: (line: string) => boolean) {
  const parts: string[] = [];
  for (let i = inici; i < ls.length && parts.length < 3; i++) {
    const line = ls[i];
    if (atura(line)) break;
    parts.push(line);
    const acabat = /[.!?»"”:]$/.test(line);
    const next = ls[i + 1];
    if (!next || acabat) break;
    // continua només si la línia següent sembla la continuació del titular
    if (!/^[a-zà-ÿ’'"«(]/.test(next) && parts.join(" ").length > 40) break;
  }
  const titol = parts.join(" ").replace(/\s+/g, " ").trim();
  return titol.length >= 8 ? titol : undefined;
}

function llegeixPremsa(ls: string[], text: string): Fitxa {
  const iCod = ls.findIndex((line) => /^Cod:\s*\d+/.test(line));
  const liniaMitja = ls[iCod + 1] ?? "";
  const mMitja = liniaMitja.match(/^(.*?)\s+(\d{1,2}\/\d{1,2}\/\d{2,4})\s*$/);
  const iFi = ls.findIndex((line) => /Num\.\s*Lec:/i.test(line));
  const cos = ls.slice(iFi >= 0 ? iFi + 1 : iCod + 8);
  const docMatch = text.match(/Doc:\s*(\d+)\s*\/\s*(\d+)/);
  const autor = primer(text, /Autor:\s*(.*?)\s+Num\.\s*Lec:/)?.replace(/^[:;\d\s]+/, "").replace(/\s+Cap de$/i, "");
  const area = primer(text, /Area \(cm2\):\s*([\d.,]+)/);
  const ocupacio = primer(text, /Ocupac:\s*([\d.,]+\s*%)/);
  const llegible = cos.filter((line) => esLlegible(line) && line.split(" ").length >= 3 && /[a-zà-ÿ]/.test(line));

  return {
    format: "premsa",
    codi: primer(text, /Cod:\s*(\d+)/),
    mitja: mMitja?.[1] ?? liniaMitja,
    data: mMitja ? trobaData(mMitja[2]) : undefined,
    regio: ls[iCod + 2],
    frequencia: primer(text, /^Pr:\s*(.+)$/m),
    difusio: numero(primer(text, /^Dif:\s*([\d.]+)/m)),
    paginaDiari: primer(text, /^Pagina:\s*(\S+)/m),
    seccio: primer(text, /Secc:\s*(.*?)\s+Valor:/),
    ave: euros(primer(text, /Valor:\s*([\d.,]+)\s*€/)),
    area: area ? `${area} cm²${ocupacio ? ` · ${ocupacio}` : ""}` : undefined,
    docPart: docMatch ? Number(docMatch[1]) : undefined,
    docTotal: docMatch ? Number(docMatch[2]) : undefined,
    autor: autor && autor.length > 2 ? autor : undefined,
    ots: numero(primer(text, /Num\.\s*Lec:\s*([\d.]+)/)),
    titol: llegible.length ? titolAmbContinuacio(llegible, 0, () => false) : undefined,
    cos: cos.join("\n"),
  };
}

const CAMPS_ANTICS = [
  /\bURL:\s*\S+/gi,
  /\bAMD:\s*[\d.]+/gi,
  /\bOTS:\s*[\d.]+/gi,
  /\bAVE:\s*[\d.]+\s*€?/gi,
  /\bTMU:\s*[\d,.]+\s*min/gi,
  /PA[IÍ]S:\s*(Espa[ñn]a|Spain|[A-ZÁÉÍÓÚ][a-záéíóúñ]+(\s[A-Z][a-z]+)?)/g,
  /P[ÁA]GINAS:\s*[\d,\-–\s]*?(?=\s+[A-ZÁÉÍÓÚ]{3,}:|$)/gi,
  /DIFUSI[ÓO]N:\s*[\d.]*/gi,
  /FRECUENCIA:\s*\S+/gi,
  /[ÁA]REA:\s*.*?(?=SECCI[ÓO]N:|$)/gi,
  /SECCI[ÓO]N:\s*.*$/gi,
  /\bAUTOR:\s*.*$/gi,
];

function restaDeCapcalera(line: string) {
  let resta = line;
  for (const regex of CAMPS_ANTICS) resta = resta.replace(regex, " ");
  return resta.replace(/\s+/g, " ").replace(/^-\s*(Catal[aá]n|Castellano|Català|Castellà)\b/i, "").trim();
}

function llegeixAntic(ls: string[], text: string, format: "premsaAntic" | "onlineAntic"): Fitxa {
  const iData = ls.findIndex((line, index) => index > 0 && /^\d{1,2}\s+[A-Za-zÀ-ÿ]+,\s*\d{4}/.test(line));
  const capcalera = ls.slice(0, iData >= 0 ? iData : Math.min(ls.length, 7));
  const arroba = capcalera.find((line) => /^@\s*\S/.test(line));
  const restes = capcalera
    .filter((line) => !/^@/.test(line))
    .map(restaDeCapcalera)
    .filter((resta) => resta.length > 1 && !/^[\d\s.,€%²-]+$/.test(resta));
  const mitja = arroba ? arroba.replace(/^@\s*/, "") : Array.from(new Set(restes)).join(" ");
  const liniaData = iData >= 0 ? ls[iData] : undefined;
  const cosLinies = ls.slice(iData >= 0 ? iData + 1 : capcalera.length);
  const paginas = primer(text, /P[ÁA]GINAS:\s*([\d,\-–\s]+?)(?=\s+[A-ZÁÉÍÓÚ]{3,}:|$)/m);
  const url = primer(text, /\bURL:\s*(\S+)/);

  return {
    format,
    mitja: mitja || undefined,
    data: liniaData ? trobaData(liniaData) : undefined,
    url: url ? (url.startsWith("http") ? url : `https://${url}`) : undefined,
    pais: primer(text, /PA[IÍ]S:\s*(Espa[ñn]a|Spain|[A-ZÁÉÍÓÚ][a-záéíóúñ]+)/),
    frequencia: primer(text, /FRECUENCIA:\s*(\S+)/),
    paginaDiari: paginas,
    multipagina: paginas ? /[-–,]/.test(paginas) : undefined,
    difusio: numero(primer(text, /DIFUSI[ÓO]N:\s*([\d.]+)/)),
    ots: numero(primer(text, /OTS:\s*([\d.]+)/)),
    ave: euros(primer(text, /AVE:\s*([\d.,]+)\s*€/)),
    amd: numero(primer(text, /AMD:\s*([\d.]+)/)),
    tmu: primer(text, /TMU:\s*([\d,.]+\s*min)/),
    autor: primer(text, /AUTOR:\s*(.+)$/m),
    seccio: primer(text, /SECCI[ÓO]N:\s*(.+)$/m),
    area: primer(text, /[ÁA]REA:\s*(.*?)\s*SECCI[ÓO]N:/),
    titol: titolAmbContinuacio(
      cosLinies.filter((line) => esLlegible(line) && !/^Pulse aqu/i.test(line)),
      0,
      () => false,
    ),
    cos: cosLinies.join("\n"),
  };
}

function llegeixOnline(ls: string[], text: string, links?: string[]): Fitxa {
  const iMensual = ls.findIndex((line) => /Audiencia mensual/i.test(line));
  const iDiaria = ls.findIndex((line) => /Audiencia diaria/i.test(line));
  const primera = ls[0] && !/^https?:/i.test(ls[0]) && !/Audiencia/i.test(ls[0]) ? ls[0] : undefined;
  const iDataArticle = ls.findIndex((line, index) => index > iMensual && esLiniaData(line));
  const fiTitol = iDataArticle > iMensual ? iDataArticle : Math.min(ls.length, iMensual + 3);
  const titolLinies = ls.slice(iMensual + 1, fiTitol).slice(0, 4);
  const titol = titolLinies.length
    ? titolLinies.join(" ").replace(/\s+/g, " ").trim()
    : undefined;
  const url = urlPrincipal(links, ls.slice(0, Math.max(iDiaria, 1)));

  return {
    format: "online",
    mitja: primera,
    url,
    data: trobaData(ls[iDataArticle] ?? "") ?? trobaData(ls[iDiaria] ?? ""),
    audienciaDiaria: numero(primer(text, /Audiencia diaria:\s*([\d.]+)/i)),
    valorDiari: euros(primer(text, /Valor econ[óo]mico diario:\s*([\d.,]+)/i)),
    audienciaMensual: numero(primer(text, /Audiencia mensual[^:]*:\s*([\d.]+)/i)),
    valorMensual: euros(primer(text, /Valor econ[óo]mico mensual[^:]*:\s*([\d.,]+)/i)),
    titol,
    cos: ls.slice(iDataArticle >= 0 ? iDataArticle + 1 : iMensual + 1).join("\n"),
  };
}

function llegeixEmissio(ls: string[], text: string, links?: string[]): Fitxa {
  const iClica = ls.findIndex((line) => /Clica aqu|Pulse aqu/i.test(line));
  const primera = ls[0] ?? "";

  return {
    format: "emissio",
    mitja: primera.split(/PROGRAMA:/i)[0]?.trim(),
    seccio: primer(primera, /PROGRAMA:\s*(.*?)\s+OTS:/i),
    ots: numero(primer(text, /OTS:\s*([\d.]+)/)),
    ave: euros(primer(text, /AVE:\s*([\d.,]+)\s*€/)),
    data: trobaData(ls[iClica] ?? text),
    url: (links ?? [])[0],
    titol: titolAmbContinuacio(ls, iClica + 1, (line) => /^\d{2}:\d{2}:\d{2}/.test(line)),
    cos: ls.slice(iClica + 1).join("\n"),
  };
}

function titolDeUrl(url?: string) {
  if (!url) return undefined;
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    const slug = parts
      .map((part) => part.replace(/\.(html?|php)$/i, ""))
      .filter((part) => /[a-z]/i.test(part) && part.split(/[-_]/).length >= 4)
      .sort((a, b) => b.length - a.length)[0];
    if (!slug) return undefined;
    const paraules = slug.split(/[-_]+/).filter((w) => w && !/^\d+$/.test(w) && w.length < 30);
    if (paraules.length < 4) return undefined;
    const frase = paraules.join(" ");
    return frase.charAt(0).toUpperCase() + frase.slice(1);
  } catch {
    return undefined;
  }
}

/** Línies d'una pàgina manual amb xifres ("Audiència: 120.000", "Valor: 3.500 €"). */
const LINIA_XIFRA = /^(audi[eè]ncia|oients|espectadors|valor)[^:]{0,25}:/i;

function llegeixManual(ls: string[], text: string, links?: string[]): Fitxa {
  const url = urlPrincipal(links, ls);
  const domini = dominiDe(url);
  const iData = ls.findIndex((line) => esLiniaData(line));
  const inici = iData >= 0 ? iData + 1 : 0;
  const finsUrl = ls.findIndex((line, index) => index >= inici && /^https?:\/\//i.test(line));
  const candidates = ls
    .slice(inici, finsUrl > inici ? finsUrl : Math.min(ls.length, inici + 6))
    .filter((line) => !/^(àudio|audio|vídeo|video):/i.test(line) && !LINIA_XIFRA.test(line) && esLlegible(line));

  const mitjaConegut = aliesMitja(domini, ...candidates.slice(0, 2));
  const titolLinies = candidates.filter((line, index) => {
    if (index === 0 && candidates.length > 1 && line.split(" ").length <= 4) return false; // nom del programa o mitjà
    return true;
  });

  let titol = titolLinies.join(" ").replace(/\s+/g, " ").trim().slice(0, 220) || undefined;
  const deUrl = titolDeUrl(url);
  if ((!titol || titol.split(" ").length <= 4) && deUrl) titol = titol ? `${titol} · ${deUrl}` : deUrl;

  // Xifres escrites a la pàgina: "Audiència: 120.000" i "Valor: 3.500 €"
  const audiencia = text.match(/^\s*(?:audi[eè]ncia|oients|espectadors)[^:\n]{0,20}:\s*([\d.]+)/im)?.[1];
  const valor = text.match(/^\s*valor[^:\n]{0,25}:\s*([\d.,]+)\s*€?/im)?.[1];

  return {
    format: "manual",
    ots: numero(audiencia),
    ave: euros(valor),
    mitja: mitjaConegut ?? (candidates[0] && candidates[0].split(" ").length <= 4 ? candidates[0] : domini),
    seccio: candidates.length > 1 && candidates[0].split(" ").length <= 6 ? candidates[0] : undefined,
    url,
    data: trobaData(iData >= 0 ? ls[iData] : text),
    titol,
    cos: ls.slice(inici).join("\n"),
  };
}

function llegeixPagina(pagina: PaginaEntrada): Fitxa {
  const text = String(pagina.text || "").replace(/\uFFFE/g, "");
  const ls = linies(text);
  const tot = ls.join(" ");
  const separador = ls.length <= 2 ? seccioDeSeparador(tot) : undefined;

  if (/recull de premsa/i.test(ls.slice(0, 2).join(" ")) && pagina.pageNumber <= 2) {
    return { format: "portada", cos: tot };
  }
  if (separador) return { format: "separador", seccioSeparador: separador, cos: tot };
  if (/^Cod:\s*\d+/m.test(text)) return llegeixPremsa(ls, text);
  if (/Audiencia diaria:/i.test(text)) return llegeixOnline(ls, text, pagina.links);
  if (/P[ÁA]GINAS:/.test(text) && /DIFUSI[ÓO]N:/.test(text)) return llegeixAntic(ls, text, "premsaAntic");
  if (/\bURL:\s*\S+/.test(text) && /\b(AMD|TMU):/.test(text)) return llegeixAntic(ls, text, "onlineAntic");
  if (/HORA EMISI[ÓO]N/i.test(text)) return llegeixEmissio(ls, text, pagina.links);

  const marcaTemps = ls.filter((line) => /^\d{2}:\d{2}:\d{2}\s/.test(line)).length;
  if (marcaTemps >= 2 && !/^https?:/i.test(ls[0] ?? "")) return { format: "continuacioEmissio", cos: ls.join("\n") };

  const teUrl = ls.some((line) => /^https?:\/\//i.test(line)) || (pagina.links ?? []).length > 0;
  const teData = ls.slice(0, 3).some((line) => esLiniaData(line));
  if (teUrl || teData) return llegeixManual(ls, text, pagina.links);

  return { format: "desconegut", cos: ls.join("\n") };
}

/* ------------------------------------------------------------------ */
/* Classificació                                                      */
/* ------------------------------------------------------------------ */

function detectaIdioma(text: string) {
  const n = ` ${normalitza(text)} `;
  const compta = (paraules: string[]) => paraules.reduce((sum, p) => sum + (n.split(` ${p} `).length - 1), 0);
  const ca = compta(["i", "amb", "els", "dels", "aquest", "aquesta", "tambe", "ciutat", "mes", "per", "seva", "seu", "hi", "fins", "molt", "aixo", "pel", "als", "nou", "nova"]);
  const es = compta(["y", "con", "los", "las", "este", "esta", "tambien", "ciudad", "mas", "para", "por", "sus", "hasta", "muy", "como", "sobre", "nuevo", "nueva"]);
  const en = compta(["the", "and", "with", "of", "for", "this", "city", "is", "are", "its"]);
  const it = compta(["della", "delle", "il", "gli", "con", "citta", "per", "sono", "nella"]);
  const fr = compta(["le", "les", "des", "avec", "pour", "ville", "est", "dans", "une"]);
  const resultats: [string, number][] = [
    ["Català", ca],
    ["Castellà", es],
    ["Anglès", en],
    ["Italià", it * 0.8],
    ["Francès", fr * 0.8],
  ];
  resultats.sort((a, b) => b[1] - a[1]);
  if (resultats[0][1] < 1 || resultats[0][1] === resultats[1][1]) return "—";
  return resultats[0][0];
}

function detectaTerritori(fitxa: Fitxa, mitja: string, domini?: string) {
  const regio = normalitza(fitxa.regio ?? "");
  if (regio) {
    if (/barcelona/.test(regio)) return "Barcelona";
    if (/(cataluna|catalunya|gerona|girona|lleida|lerida|tarragona)/.test(regio)) return "Catalunya";
    if (/(espana|nacional)/.test(regio)) return "Estatal";
    if (/(internacional|europa|francia|italia|reino unido|alemania|portugal|estados unidos|mexico|argentina)/.test(regio)) return "Internacional";
    return "Estatal";
  }

  const referencia = normalitza(`${mitja} ${domini ?? ""} ${fitxa.url ?? ""}`);
  if (MITJANS_BARCELONA.some((m) => referencia.includes(normalitza(m)))) return "Barcelona";
  if (MITJANS_CATALANS.some((m) => referencia.includes(normalitza(m)))) return "Catalunya";
  if (domini && /\.cat$/.test(domini)) return "Catalunya";
  const pais = normalitza(fitxa.pais ?? "");
  if (pais && !/(espana|spain)/.test(pais)) return "Internacional";
  if (domini && /\.(it|fr|de|uk|pt|nl|be|ch|at|us|mx|ar|cl|co|br|pe|jp|cn|au|ca|ie|dk|se|no|fi|pl|gr)$/.test(domini)) return "Internacional";
  return "Estatal";
}

function abastDe(fitxa: Fitxa, tipus: TipusPeca): "gran" | "mitja" | "petit" {
  const escala = (valor: number | undefined, llindars: { gran: number; mitja: number }) => {
    if (!valor) return undefined;
    if (valor >= llindars.gran) return "gran" as const;
    if (valor >= llindars.mitja) return "mitja" as const;
    return "petit" as const;
  };

  let resultat: "gran" | "mitja" | "petit" | undefined;
  if (fitxa.format === "online") resultat = escala(fitxa.audienciaMensual, ABAST.online);
  else if (fitxa.format === "onlineAntic") resultat = escala(fitxa.amd, ABAST.onlineAntic);
  else if (fitxa.format === "premsa" || fitxa.format === "premsaAntic") resultat = escala(fitxa.ots ?? fitxa.difusio, ABAST.premsa);
  else if (fitxa.format === "emissio" || tipus === "TV" || tipus === "RADIO") resultat = escala(fitxa.ots, ABAST.emissio);

  return resultat ?? "mitja";
}

function triaCampanya(titol: string, cos: string) {
  const nTitol = normalitza(titol);
  const nCos = normalitza(cos);
  let millor: { nom: string; punts: number } | null = null;

  for (const campanya of CAMPANYES) {
    const punts = campanya.paraules.reduce(
      (sum, paraula) => sum + comptaParaula(nTitol, paraula) * 3 + comptaParaula(nCos, paraula),
      0,
    );
    if (punts > 0 && (!millor || punts > millor.punts)) millor = { nom: campanya.nom, punts };
  }

  return millor?.nom;
}

function totesParaulesClau() {
  return [...PARAULES_CAPITALITAT, ...CAMPANYES.flatMap((c) => c.paraules)];
}

function resum(cos: string) {
  return cos.replace(/\s+/g, " ").trim().slice(0, 600);
}

function campsSistema(titol: string, tema: string): CampsImpacte {
  return {
    media_type: "PENDENT",
    media_name: tema,
    title: titol,
    published_at: "",
    author: null,
    section: null,
    country: null,
    page_number: null,
    frequency: null,
    diffusion: null,
    ots: null,
    ave: null,
    area: null,
    url: null,
    source_domain: null,
    amd: null,
    tmu: null,
    audience_daily: null,
    audience_monthly: null,
    economic_daily: null,
    economic_monthly: null,
    campaign: "Sistema",
    topic: tema,
    territory: "—",
    language: "—",
    importance: "baixa",
    status: "arxivat",
    summary: "",
  };
}

const NOM_SECCIO: Record<Seccio, string> = { PREMSA: "Premsa", ONLINE: "Online", TV: "TV", RADIO: "Ràdio" };

type Grup = {
  pagines: PaginaEntrada[];
  fitxa: Fitxa;
  seccio?: Seccio;
  sistema?: { titol: string; tema: string };
  dubteContinuacio?: number;
};

/**
 * Classifica totes les pàgines d'un recull. Les pàgines han de ser del mateix recull.
 */
export function classificaRecull(paginesEntrada: PaginaEntrada[], context: ContextClassificacio = {}): ResultatGrup[] {
  const pagines = [...paginesEntrada].sort((a, b) => a.pageNumber - b.pageNumber);
  const grups: Grup[] = [];
  let seccio: Seccio | undefined;
  let ultimArticle: Grup | undefined;

  for (const pagina of pagines) {
    const fitxa = llegeixPagina(pagina);

    if (fitxa.format === "portada") {
      grups.push({ pagines: [pagina], fitxa, sistema: { titol: "Portada del recull", tema: "Portada" } });
      ultimArticle = undefined;
      continue;
    }

    if (fitxa.format === "separador" && fitxa.seccioSeparador) {
      seccio = fitxa.seccioSeparador;
      grups.push({
        pagines: [pagina],
        fitxa,
        sistema: { titol: `Separador ${NOM_SECCIO[seccio].toUpperCase()}`, tema: "Separador" },
      });
      ultimArticle = undefined;
      continue;
    }

    // Mateix codi de document que l'article anterior → és una pàgina més del mateix article.
    if (
      fitxa.format === "premsa" &&
      ultimArticle?.fitxa.format === "premsa" &&
      fitxa.codi &&
      ultimArticle.fitxa.codi === fitxa.codi
    ) {
      ultimArticle.pagines.push(pagina);
      ultimArticle.fitxa.cos += `\n${fitxa.cos}`;
      continue;
    }

    // Mateixa URL que la pàgina anterior → article online que ocupa diverses pàgines.
    const urlActual = clauUrl(fitxa.url);
    if (
      urlActual &&
      ultimArticle &&
      clauUrl(ultimArticle.fitxa.url) === urlActual &&
      ultimArticle.pagines[ultimArticle.pagines.length - 1].pageNumber === pagina.pageNumber - 1
    ) {
      ultimArticle.pagines.push(pagina);
      ultimArticle.fitxa.cos += `\n${fitxa.cos}`;
      continue;
    }

    // Transcripció de ràdio/TV que continua.
    if (fitxa.format === "continuacioEmissio" && ultimArticle) {
      ultimArticle.pagines.push(pagina);
      ultimArticle.fitxa.cos += `\n${fitxa.cos}`;
      continue;
    }

    // Pàgina sense capçalera després d'un article de premsa → continuació.
    if (fitxa.format === "desconegut" && ultimArticle && fitxa.cos.trim()) {
      const anterior = ultimArticle.fitxa;
      const esPremsa = anterior.format === "premsa" || anterior.format === "premsaAntic";
      const segur =
        esPremsa &&
        ((anterior.docTotal ?? 1) > 1 || anterior.multipagina === true);

      if (segur) {
        ultimArticle.pagines.push(pagina);
        ultimArticle.fitxa.cos += `\n${fitxa.cos}`;
        continue;
      }

      if (esPremsa || seccio === "PREMSA") {
        const grup: Grup = { pagines: [pagina], fitxa, seccio, dubteContinuacio: ultimArticle.pagines[0].pageNumber };
        grups.push(grup);
        continue;
      }
    }

    const grup: Grup = { pagines: [pagina], fitxa, seccio };
    grups.push(grup);
    ultimArticle = grup;
  }

  const vistos = new Map<string, number>();

  return grups.map((grup) => {
    const principal = grup.pagines[0];
    const pageNumbers = grup.pagines.flatMap((p) => [p.pageNumber, p.pageEnd ?? p.pageNumber]);
    const pageEnd = Math.max(...pageNumbers);
    const base = {
      id: principal.id,
      pageStart: principal.pageNumber,
      pageEnd: pageEnd > principal.pageNumber ? pageEnd : null,
      pagines: grup.pagines,
    };

    if (grup.sistema) {
      return { ...base, camps: campsSistema(grup.sistema.titol, grup.sistema.tema), motius: [], clau: null };
    }

    const { fitxa } = grup;
    const motius: string[] = [];
    const domini = fitxa.domini ?? dominiDe(fitxa.url);

    // Mitjà
    let mitja = nomMitja(fitxa.mitja, domini);
    if (!mitja && fitxa.format === "premsaAntic" && fitxa.difusio && context.mitjansPerDifusio?.has(fitxa.difusio)) {
      mitja = context.mitjansPerDifusio.get(fitxa.difusio);
    }

    // Tipus de peça
    let tipus: TipusPeca;
    const potSerEmissora = fitxa.format !== "premsa" && fitxa.format !== "premsaAntic";
    if (potSerEmissora && esAlgunMitja([mitja, domini, fitxa.mitja], MITJANS_RADIO)) tipus = "RADIO";
    else if (potSerEmissora && esAlgunMitja([mitja, domini, fitxa.mitja], MITJANS_TV)) tipus = "TV";
    else if (grup.seccio) tipus = grup.seccio;
    else if (fitxa.format === "premsa" || fitxa.format === "premsaAntic") tipus = "PREMSA";
    else if (fitxa.format === "online" || fitxa.format === "onlineAntic" || fitxa.format === "manual") tipus = "ONLINE";
    else if (fitxa.format === "emissio") tipus = "RADIO";
    else tipus = "PENDENT";

    if (tipus === "PREMSA" && /(mensual|bimestral|trimestral|semestral|anual)/i.test(fitxa.frequencia ?? "")) {
      tipus = "REVISTA";
    }

    // TV i ràdio: l'estàndard del programa o la cadena en dona el tipus i, si la pàgina no en porta,
    // l'audiència i el valor (temps d'emissió × valor per minut).
    let estimacio: Estimacio | undefined;
    if (fitxa.format === "manual" || fitxa.format === "emissio") {
      const estandard = trobaEstandard([
        mitja,
        fitxa.mitja,
        fitxa.seccio,
        fitxa.titol,
        fitxa.url,
        fitxa.cos.split("\n").slice(0, 4).join(" "),
      ]);
      if (estandard) {
        if (fitxa.format === "manual") tipus = estandard.tipus;
        if (fitxa.ots === undefined || fitxa.ave === undefined) estimacio = estimaXifres(estandard, duradaEmissio(fitxa.cos));
      }
    }
    const ots = fitxa.ots ?? estimacio?.audiencia;
    const ave = fitxa.ave ?? estimacio?.valor;

    // Motius de dubte
    const textTotal = `${fitxa.titol ?? ""}\n${fitxa.cos}`;
    const llegible = esLlegible(fitxa.cos);

    if (grup.dubteContinuacio) {
      motius.push(`Pàgina sense capçalera: sembla la continuació de la notícia de la pàgina ${grup.dubteContinuacio}.`);
    } else if (fitxa.format === "desconegut") {
      motius.push(fitxa.cos.trim() ? "No s'ha reconegut el format de la pàgina." : "La pàgina no té text (és una imatge).");
    } else if (fitxa.format === "continuacioEmissio") {
      motius.push("Sembla la continuació d'una transcripció, però no hi ha cap notícia anterior.");
    }

    if (!mitja && !grup.dubteContinuacio && fitxa.format !== "desconegut") {
      motius.push("No s'ha pogut llegir el nom del mitjà.");
    }

    if (tipus === "PENDENT" && !grup.dubteContinuacio && fitxa.format !== "desconegut") {
      motius.push("No s'ha pogut saber si és premsa, online, TV o ràdio.");
    }

    // Campanya i protagonisme
    const titol = fitxa.titol ?? "";
    const campanya = triaCampanya(titol, textTotal);
    const paraules = totesParaulesClau();
    const alTitular = contéAlguna(normalitza(titol), paraules);
    const alText = alTitular || contéAlguna(normalitza(textTotal), paraules);
    const esmenta = alText ? "si" : "no";

    let campaign = campanya ?? CAMPANYA_GENERAL;
    if (esmenta === "no" && motius.length === 0) {
      const textNet = fitxa.cos.replace(/\s+/g, " ").trim();
      const nText = normalitza(`${textTotal} ${fitxa.url ?? ""}`);
      if (!llegible) {
        motius.push("El text de la pàgina no es pot llegir automàticament: comprova a la imatge de què parla.");
      } else if (textNet.length < TEXT_MINIM) {
        // A les pàgines de TV i ràdio afegides a mà és normal que hi hagi poc text.
        if (tipus !== "TV" && tipus !== "RADIO") {
          motius.push(
            fitxa.format === "premsa" || fitxa.format === "premsaAntic"
              ? "No s'ha pogut llegir el text de l'article (és una imatge): escriu-hi el titular mirant la pàgina."
              : "La pàgina té molt poc text: comprova de què parla.",
          );
        }
      } else if (!PARAULES_CONTEXT.some((arrel) => nText.includes(arrel))) {
        motius.push("No parla de la Capitalitat, de Barcelona ni d'arquitectura: potser no és rellevant.");
      }
    }
    if (grup.dubteContinuacio || fitxa.format === "desconegut") campaign = SENSE_CAMPANYA;

    // Titular mal llegit (lletres soltes, columnes barrejades...): cal escriure'l a mà.
    const titolNet = fitxa.titol ? netejaTitol(fitxa.titol) : undefined;
    const esPremsa = fitxa.format === "premsa" || fitxa.format === "premsaAntic";
    if (titolNet && !grup.dubteContinuacio && titolMalLlegit(titolNet, esPremsa)) {
      motius.push(MOTIU_TITULAR);
    }

    // Repeticions: la mateixa URL o el mateix codi de document ja s'ha comptat abans.
    const clau = fitxa.codi ? `cod:${fitxa.codi}` : clauUrl(fitxa.url);
    let descartada: string | undefined;
    if (clau) {
      const dinsRecull = vistos.get(clau);
      const fora = context.existents?.get(clau);
      if (dinsRecull !== undefined) descartada = `Repetida: la mateixa notícia ja és a la pàgina ${dinsRecull} d'aquest recull.`;
      else if (fora) descartada = `Repetida: la mateixa notícia ja és ${fora}.`;
      else vistos.set(clau, principal.pageNumber);
    }

    const protagonisme = alTitular ? "titular" : alText ? "text" : "cap";
    const abast = abastDe({ ...fitxa, ots }, tipus);
    const importance = IMPORTANCIA[protagonisme][abast];

    const mitjaFinal = mitja ?? "Mitjà pendent";
    const titolFinal =
      titolNet ??
      (grup.dubteContinuacio
        ? `Possible continuació de la pàgina ${grup.dubteContinuacio}`
        : [mitjaFinal, fitxa.seccio, fitxa.paginaDiari ? `pàg. ${fitxa.paginaDiari}` : undefined].filter(Boolean).join(" · "));

    const camps: CampsImpacte = {
      media_type: tipus,
      media_name: mitjaFinal,
      title: titolFinal.slice(0, 300),
      published_at: fitxa.data ?? "",
      author: fitxa.autor ?? null,
      section: fitxa.seccio ?? null,
      country: fitxa.pais ?? (fitxa.regio ? fitxa.regio : null),
      page_number: fitxa.paginaDiari ?? null,
      frequency: fitxa.frequencia ?? null,
      diffusion: fitxa.difusio ?? null,
      ots: ots ?? null,
      ave: ave ?? null,
      area: fitxa.area ?? null,
      url: fitxa.url ?? null,
      source_domain: domini ?? null,
      amd: fitxa.amd ?? null,
      tmu: fitxa.tmu ?? null,
      audience_daily: fitxa.audienciaDiaria ?? null,
      audience_monthly: fitxa.audienciaMensual ?? null,
      economic_daily: fitxa.valorDiari ?? null,
      economic_monthly: fitxa.valorMensual ?? null,
      campaign,
      topic: descartada ?? "",
      territory: mitja ? detectaTerritori(fitxa, mitjaFinal, domini) : "—",
      language: llegible ? detectaIdioma(textTotal) : "—",
      importance,
      status: descartada ? "arxivat" : motius.length ? "pendent" : "revisat",
      summary: resum(fitxa.cos),
    };

    return {
      ...base,
      camps,
      motius: descartada ? [] : motius,
      descartada,
      estimacio: estimacio && (estimacio.audiencia !== undefined || estimacio.valor !== undefined) ? estimacio : undefined,
      clau,
      possibleContinuacioDe: grup.dubteContinuacio,
    };
  });
}

/** Text complet d'un grup (per desar-lo a extracted_text). */
export function textDelGrup(grup: ResultatGrup) {
  return grup.pagines
    .map((p) => p.text)
    .filter(Boolean)
    .join("\n\n--- PÀGINA UNIDA ---\n\n");
}

/** Enllaços de totes les pàgines d'un grup. */
export function enllacosDelGrup(grup: ResultatGrup) {
  return Array.from(new Set(grup.pagines.flatMap((p) => p.links ?? [])));
}

/* ------------------------------------------------------------------ */
/* Classificació de diversos reculls alhora                           */
/* ------------------------------------------------------------------ */

export type RecullEntrada = {
  id: string;
  titol: string;
  pagines: PaginaEntrada[];
};

/**
 * Classifica diversos reculls (en ordre cronològic). Detecta notícies repetides
 * entre reculls i aprèn el nom dels mitjans del format antic a partir de la difusió.
 * `existentsPrevis` permet afegir notícies que ja són a la base de dades.
 */
export function classificaReculls(
  reculls: RecullEntrada[],
  existentsPrevis: Map<string, string> = new Map(),
): Map<string, ResultatGrup[]> {
  // 1a passada: aprendre difusió → mitjà
  const mitjansPerDifusio = new Map<number, string>();
  const ambigus = new Set<number>();
  for (const recull of reculls) {
    for (const grup of classificaRecull(recull.pagines)) {
      const { diffusion, media_name } = grup.camps;
      if (!diffusion || diffusion < 5000 || !media_name || media_name === "Mitjà pendent") continue;
      const previ = mitjansPerDifusio.get(diffusion);
      if (previ && previ !== media_name) ambigus.add(diffusion);
      else mitjansPerDifusio.set(diffusion, media_name);
    }
  }
  for (const difusio of ambigus) mitjansPerDifusio.delete(difusio);

  // 2a passada: classificació definitiva
  const existents = new Map(existentsPrevis);
  const resultat = new Map<string, ResultatGrup[]>();
  for (const recull of reculls) {
    const grups = classificaRecull(recull.pagines, { existents, mitjansPerDifusio });
    resultat.set(recull.id, grups);
    for (const grup of grups) {
      if (grup.clau && !existents.has(grup.clau)) {
        existents.set(grup.clau, `al recull «${recull.titol}» (pàg. ${grup.pageStart})`);
      }
    }
  }
  return resultat;
}
