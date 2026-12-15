/**
 * Dates dels reculls. Els títols dels PDFs porten el període que cobreixen
 * ("Recull de premsa del 19 al 31 de gener", "del 26 de maig a l'1 de juny"...):
 * aquí es llegeix aquest període per ordenar i agrupar els reculls.
 */

import { netejaTitolRecull, type PressRecull } from "@/lib/model";

export type Periode = { inici: Date; fi: Date };

const MESOS = ["gener", "febrer", "març", "abril", "maig", "juny", "juliol", "agost", "setembre", "octubre", "novembre", "desembre"];
const MESOS_CURTS = ["gen", "feb", "mar", "abr", "mai", "jun", "jul", "ago", "set", "oct", "nov", "des"];

const PREFIX_MES: Record<string, number> = {
  gen: 0, ene: 0, jan: 0,
  feb: 1,
  mar: 2,
  abr: 3, apr: 3,
  mai: 4, may: 4,
  jun: 5,
  jul: 6,
  ago: 7, aug: 7,
  set: 8, sep: 8,
  oct: 9,
  nov: 10,
  des: 11, dic: 11, dec: 11,
};

function normalitza(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’‘´`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function mesDe(paraula?: string) {
  if (!paraula) return undefined;
  return PREFIX_MES[paraula.slice(0, 3)];
}

/** Llegeix el període d'un títol. `referencia` és la data d'importació (per saber l'any). */
export function periodeDeTitol(titol: string, referencia: Date = new Date()): Periode | null {
  const text = normalitza(netejaTitolRecull(titol));
  const match = text.match(
    /(?:l')?(\d{1,2})(?:\s+(?:de |d')?([a-z]{3,}))?\s+(?:al|a|fins al|fins a)\s+(?:l')?(\d{1,2})\s+(?:de |d')?([a-z]{3,})(?:\s+(?:de |del )?(\d{4}))?/,
  );
  if (!match) return null;

  const dia1 = Number(match[1]);
  const dia2 = Number(match[3]);
  const mes2 = mesDe(match[4]);
  if (mes2 === undefined) return null;
  let mes1 = mesDe(match[2]) ?? mes2;
  if (match[2] === undefined && dia1 > dia2) mes1 = (mes2 + 11) % 12;

  let any = match[5] ? Number(match[5]) : referencia.getFullYear();
  if (!match[5]) {
    // Si la data final quedaria molt després de la importació, és de l'any anterior.
    const limit = new Date(referencia.getTime() + 45 * 24 * 3600 * 1000);
    if (new Date(any, mes2, dia2) > limit) any -= 1;
  }

  const fi = new Date(any, mes2, dia2);
  const inici = new Date(mes1 > mes2 ? any - 1 : any, mes1, dia1);
  if (Number.isNaN(inici.getTime()) || Number.isNaN(fi.getTime()) || dia1 > 31 || dia2 > 31) return null;
  return { inici, fi };
}

function dataDeDb(value?: string | null) {
  const match = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

/** Període d'un recull: el desat a la base de dades o, si no n'hi ha, el del títol. */
export function periodeRecull(recull: PressRecull): Periode | null {
  const inici = dataDeDb(recull.periodStart);
  const fi = dataDeDb(recull.periodEnd);
  if (inici && fi) return { inici, fi };
  const referencia = recull.createdAt ? new Date(recull.createdAt) : new Date();
  return periodeDeTitol(recull.title, referencia);
}

const deMes = (mes: number) => (/^[aeiou]/.test(MESOS[mes]) ? `d’${MESOS[mes]}` : `de ${MESOS[mes]}`);
const del = (dia: number) => (dia === 1 || dia === 11 ? `De l’${dia}` : `Del ${dia}`);
const al = (dia: number) => (dia === 1 || dia === 11 ? `a l’${dia}` : `al ${dia}`);

/** "Del 19 al 31 de gener", "Del 26 de maig a l’1 de juny". */
export function etiquetaPeriode({ inici, fi }: Periode) {
  if (inici.getMonth() === fi.getMonth() && inici.getFullYear() === fi.getFullYear()) {
    return `${del(inici.getDate())} ${al(fi.getDate())} ${deMes(fi.getMonth())}`;
  }
  return `${del(inici.getDate())} ${deMes(inici.getMonth())} ${al(fi.getDate())} ${deMes(fi.getMonth())}`;
}

/** Nom curt d'un recull per a llistes i desplegables. */
export function nomRecull(recull?: PressRecull | null) {
  if (!recull) return "";
  const periode = periodeRecull(recull);
  return periode ? etiquetaPeriode(periode) : netejaTitolRecull(recull.title);
}

/** "Gener 2026": mes en què comença el recull (per agrupar). */
export function mesRecull(recull: PressRecull) {
  const periode = periodeRecull(recull);
  if (!periode) return "Sense data";
  const mes = MESOS[periode.inici.getMonth()];
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${periode.inici.getFullYear()}`;
}

/** Dades per a la "fulla de calendari" d'un recull: mes(os) i dies. */
export function calendariRecull(recull: PressRecull) {
  const periode = periodeRecull(recull);
  if (!periode) return null;
  const { inici, fi } = periode;
  const mateixMes = inici.getMonth() === fi.getMonth();
  return {
    mes: mateixMes ? MESOS[fi.getMonth()] : `${MESOS_CURTS[inici.getMonth()]}–${MESOS_CURTS[fi.getMonth()]}`,
    dies: `${inici.getDate()}–${fi.getDate()}`,
    any: fi.getFullYear(),
  };
}

/** Ordena els reculls pel període que cobreixen (els que no en tenen, al final). */
export function ordenaReculls(reculls: PressRecull[], sentit: "recents" | "antics" = "recents") {
  const clau = (r: PressRecull) => periodeRecull(r)?.inici.getTime() ?? null;
  return [...reculls].sort((a, b) => {
    const ka = clau(a);
    const kb = clau(b);
    if (ka !== kb) {
      if (ka === null) return 1;
      if (kb === null) return -1;
      return sentit === "recents" ? kb - ka : ka - kb;
    }
    const ca = String(a.createdAt ?? "");
    const cb = String(b.createdAt ?? "");
    return sentit === "recents" ? cb.localeCompare(ca) : ca.localeCompare(cb);
  });
}


/** Agrupa per mes uns reculls ja ordenats ("Gener 2026" → [...]). */
export function agrupaPerMes(reculls: PressRecull[]) {
  const grups: { mes: string; reculls: PressRecull[] }[] = [];
  for (const recull of reculls) {
    const mes = mesRecull(recull);
    const darrer = grups[grups.length - 1];
    if (darrer?.mes === mes) darrer.reculls.push(recull);
    else grups.push({ mes, reculls: [recull] });
  }
  return grups;
}

/** Noms per als desplegables; si dos reculls es diuen igual, s'hi afegeix la data d'importació. */
export function nomsReculls(reculls: PressRecull[]) {
  const noms = new Map(reculls.map((recull) => [recull.id, nomRecull(recull)]));
  const vegades = new Map<string, number>();
  for (const nom of noms.values()) vegades.set(nom, (vegades.get(nom) ?? 0) + 1);
  for (const recull of reculls) {
    const nom = noms.get(recull.id)!;
    if ((vegades.get(nom) ?? 0) > 1 && recull.createdAt) {
      noms.set(recull.id, `${nom} · importat el ${new Date(recull.createdAt).toLocaleDateString("ca-ES")}`);
    }
  }
  return noms;
}
