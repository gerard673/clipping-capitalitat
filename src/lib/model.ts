export type Status = "pendent" | "revisat" | "validat" | "arxivat";
export type MediaType = "PENDENT" | "PREMSA" | "ONLINE" | "TV" | "RADIO" | "REVISTA";
export type Importance = "baixa" | "mitjana" | "alta";

export type PressRecull = {
  id: string;
  title: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  pdfFileUrl?: string | null;
  totalPages?: number | null;
  status?: string | null;
  createdAt?: string | null;
};

export type Impact = {
  id: string;
  recullId?: string;
  recull: string;
  pdfPageStart: number;
  pdfPageEnd?: number;
  mediaType: MediaType;
  mediaName: string;
  title: string;
  publishedAt: string;
  author?: string;
  section?: string;
  country?: string;
  pageNumber?: string;
  frequency?: string;
  diffusion?: number;
  ots?: number;
  ave?: number;
  area?: string;
  url?: string;
  audienceDaily?: number;
  audienceMonthly?: number;
  economicDaily?: number;
  economicMonthly?: number;
  campaign: string;
  topic: string;
  territory: string;
  language: string;
  importance: Importance;
  status: Status;
  notes: string;
  summary: string;
  pageImage?: string;
  sourceDomain?: string;
  amd?: number;
  tmu?: string;
  detectedLinks?: string[];
  extractedText?: string;
  createdAt?: string;
};

/** Tipus de peça que pot triar una persona. */
export const TIPUS: { value: MediaType; label: string }[] = [
  { value: "PREMSA", label: "Premsa" },
  { value: "ONLINE", label: "Online" },
  { value: "TV", label: "TV" },
  { value: "RADIO", label: "Ràdio" },
  { value: "REVISTA", label: "Revista" },
];

export function etiquetaTipus(value?: string) {
  return TIPUS.find((t) => t.value === value)?.label ?? "Sense tipus";
}

export const ESTATS: { value: Status; label: string; descripcio: string }[] = [
  { value: "pendent", label: "Per revisar", descripcio: "Cal que una persona la miri" },
  { value: "revisat", label: "Automàtica", descripcio: "Classificada automàticament" },
  { value: "validat", label: "Revisada", descripcio: "Confirmada per una persona" },
  { value: "arxivat", label: "Descartada", descripcio: "No compta als informes" },
];

export function etiquetaEstat(value?: string) {
  return ESTATS.find((s) => s.value === value)?.label ?? value ?? "—";
}

export const IMPORTANCIES: { value: Importance; label: string }[] = [
  { value: "alta", label: "Alta" },
  { value: "mitjana", label: "Mitjana" },
  { value: "baixa", label: "Baixa" },
];

export function etiquetaImportancia(value?: string) {
  return IMPORTANCIES.find((i) => i.value === value)?.label ?? "—";
}

/** Notícies que compten als informes: les classificades (automàticament o per una persona). */
export function compta(impact: Impact) {
  return impact.status === "revisat" || impact.status === "validat";
}

export function esSistema(impact: Impact) {
  return impact.campaign === "Sistema";
}

/** Els noms de fitxer canvien l'apòstrof per "_": "de l_1 al 18" → "de l'1 al 18". */
export function netejaTitolRecull(title?: string | null) {
  return String(title ?? "")
    .replace(/\b([ld])_(?=\w)/gi, "$1'")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const numberFormat = new Intl.NumberFormat("ca-ES");
const euroFormat = new Intl.NumberFormat("ca-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export function numero(value?: number | null) {
  return value ? numberFormat.format(value) : "—";
}

export function euros(value?: number | null) {
  return value ? euroFormat.format(value) : "—";
}

export function compacte(value?: number | null) {
  if (!value) return "0";
  if (value >= 1_000_000) return `${numberFormat.format(Math.round(value / 100_000) / 10)} M`;
  if (value >= 10_000) return `${numberFormat.format(Math.round(value / 1000))} mil`;
  return numberFormat.format(value);
}

/** Valor econòmic d'una notícia: AVE (premsa, ràdio, TV) o valor online mensual. */
export function valorDe(impact: Impact) {
  return (impact.ave ?? 0) + (impact.economicMonthly ?? 0);
}

/** Abast d'una notícia: lectors, oients o audiència online mensual. */
export function abastDe(impact: Impact) {
  return (impact.ots ?? 0) + (impact.amd ?? 0) + (impact.audienceMonthly ?? 0);
}

/** Notícia que no té audiència o no té valor econòmic (passa amb la TV i la ràdio buscades a mà). */
export function faltenXifres(impact: Impact) {
  return abastDe(impact) === 0 || valorDe(impact) === 0;
}

export type CampXifra = "ots" | "ave" | "audienceMonthly" | "economicMonthly";

/** Quins camps s'omplen a mà per a l'audiència i el valor, segons el tipus de notícia. */
export function campsXifres(
  tipus: MediaType,
  impact?: Impact,
): { audiencia: CampXifra; valor: CampXifra; etAudiencia: string; etValor: string } {
  const jaTeWeb = impact && (impact.audienceMonthly || impact.economicMonthly) && !impact.ots && !impact.ave;
  if (tipus === "ONLINE" || jaTeWeb) {
    return {
      audiencia: "audienceMonthly",
      valor: "economicMonthly",
      etAudiencia: "Audiència mensual",
      etValor: "Valor econòmic mensual (€)",
    };
  }
  if (tipus === "PREMSA" || tipus === "REVISTA") {
    return { audiencia: "ots", valor: "ave", etAudiencia: "Lectors", etValor: "Valor publicitari (€)" };
  }
  return { audiencia: "ots", valor: "ave", etAudiencia: "Audiència (persones)", etValor: "Valor econòmic (€)" };
}

/** Llegeix un número escrit a mà: "120.000", "3.500,50 €", "1200" (arrodonit a unitats). */
export function llegeixNumero(text: string): number | undefined {
  const net = text.replace(/[\s€]/g, "");
  if (!net) return undefined;
  let normal = net;
  if (net.includes(",")) normal = net.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(net)) normal = net.replace(/\./g, "");
  const valor = Number(normal);
  // Nombres enters, com la resta de xifres (els cèntims no canvien res a l'informe).
  return Number.isFinite(valor) && valor >= 0 ? Math.round(valor) : undefined;
}

/** Número en format català per a un camp d'escriure ("120.000"). */
export function numeroPerEditar(valor?: number | null) {
  return valor === undefined || valor === null ? "" : valor.toLocaleString("ca-ES", { maximumFractionDigits: 0 });
}

/** Converteix "dd/mm/yyyy" en un número ordenable (yyyymmdd). */
export function dataOrdenable(value?: string) {
  const match = String(value ?? "").match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!match) return 0;
  const any = Number(match[3]) < 100 ? 2000 + Number(match[3]) : Number(match[3]);
  return any * 10000 + Number(match[2]) * 100 + Number(match[1]);
}

/** Text en minúscules i sense accents, per fer cerques. */
export function normalitzaCerca(value: string) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
