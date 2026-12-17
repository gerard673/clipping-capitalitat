/**
 * Connecta el classificador amb les dades de l'app:
 *  - analitza les notícies que ja hi ha (motius de revisió, canvis possibles),
 *  - aplica els criteris automàtics a les notícies pendents,
 *  - importa un recull nou en PDF.
 */

import {
  MOTIU_TITULAR,
  classificaRecull,
  classificaReculls,
  enllacosDelGrup,
  textDelGrup,
  type Estimacio,
  type ResultatGrup,
} from "@/lib/classificador";
import {
  insertImpactRows,
  updateImpactRow,
  updateRecullAfterProcessing,
  uploadPdfRecullToSupabase,
} from "@/lib/clippingDb";
import { netejaTitolRecull, type Impact, type PressRecull } from "@/lib/model";
import { renderAndUploadPdfPages } from "@/lib/pdfPages";
import { nomRecull, ordenaReculls, periodeDeTitol, etiquetaPeriode } from "@/lib/periode";

export type CanviPendent = {
  id: string;
  row: Record<string, unknown>;
  /**
   * "titular": notícia classificada sola que torna a revisió perquè el titular s'ha llegit malament.
   * "xifres": notícia de TV o ràdio que rep l'audiència o el valor estàndard (no en tenia).
   */
  resultat: "automatica" | "descartada" | "per revisar" | "titular" | "xifres";
};

export type Analisi = {
  /** Motius de revisió de cada notícia (per id). */
  motius: Map<string, string[]>;
  /** Pàgina principal de la notícia de la qual aquesta és continuació (segur). */
  continuacioDe: Map<string, number>;
  /** Pàgina principal de la notícia de la qual aquesta podria ser continuació. */
  potserContinuacio: Map<string, number>;
  /** Per què es va descartar cada notícia descartada (si se sap). */
  motiuDescart: Map<string, string>;
  /** D'on surten l'audiència i el valor estàndard d'una notícia de TV o ràdio. */
  estimacions: Map<string, string>;
  /** Canvis que es poden aplicar a les notícies pendents. */
  canvis: CanviPendent[];
  /** Claus (URL o codi) de les notícies que ja existeixen. */
  existents: Map<string, string>;
  mitjansPerDifusio: Map<number, string>;
};

export function analitza(impacts: Impact[], reculls: PressRecull[]): Analisi {
  const perRecull = new Map<string, Impact[]>();
  for (const impact of impacts) {
    if (!impact.recullId) continue;
    if (!perRecull.has(impact.recullId)) perRecull.set(impact.recullId, []);
    perRecull.get(impact.recullId)!.push(impact);
  }

  // Del recull més antic al més recent: una notícia repetida es queda al primer recull on surt.
  const ordenats = ordenaReculls(reculls, "antics").filter((r) => perRecull.has(r.id));
  const perId = new Map(impacts.map((impact) => [impact.id, impact]));

  const resultats = classificaReculls(
    ordenats.map((recull) => ({
      id: recull.id,
      titol: nomRecull(recull),
      pagines: perRecull.get(recull.id)!.map((impact) => ({
        id: impact.id,
        pageNumber: impact.pdfPageStart,
        pageEnd: impact.pdfPageEnd ?? null,
        text: impact.extractedText ?? "",
        links: impact.detectedLinks ?? [],
      })),
    })),
  );

  const motius = new Map<string, string[]>();
  const continuacioDe = new Map<string, number>();
  const potserContinuacio = new Map<string, number>();
  const motiuDescart = new Map<string, string>();
  const estimacions = new Map<string, string>();
  const canvis: CanviPendent[] = [];
  /** Notícies amb la mateixa URL o el mateix codi, per explicar les repetides. */
  const copies = new Map<string, { impact: Impact; recullId: string; nom: string; pagina: number }[]>();
  const clauDe = new Map<string, string>();
  const existents = new Map<string, string>();
  const mitjansPerDifusio = new Map<number, string>();

  for (const recull of ordenats) {
    for (const grup of resultats.get(recull.id) ?? []) {
      const [cap, ...resta] = grup.pagines;
      const impactCap = cap.id ? perId.get(cap.id) : undefined;
      if (!impactCap) continue;

      motius.set(impactCap.id, grup.motius);
      if (grup.possibleContinuacioDe) potserContinuacio.set(impactCap.id, grup.possibleContinuacioDe);
      if (grup.clau) {
        clauDe.set(impactCap.id, grup.clau);
        if (!copies.has(grup.clau)) copies.set(grup.clau, []);
        copies.get(grup.clau)!.push({ impact: impactCap, recullId: recull.id, nom: nomRecull(recull), pagina: grup.pageStart });
        if (impactCap.status !== "arxivat" && !existents.has(grup.clau)) {
          existents.set(grup.clau, `al recull «${nomRecull(recull)}» (pàg. ${grup.pageStart})`);
        }
      }
      if (impactCap.status === "arxivat" && !impactCap.topic && grup.descartada) {
        motiuDescart.set(impactCap.id, grup.descartada);
      }

      // TV i ràdio: audiència i valor estàndard per a les que no en tenen (mai se substitueixen).
      if (grup.estimacio) {
        estimacions.set(impactCap.id, textEstimacio(grup.estimacio));
        if (impactCap.status === "revisat" || impactCap.status === "validat") {
          const row: Record<string, unknown> = {};
          if (!impactCap.ots && grup.camps.ots) row.ots = grup.camps.ots;
          if (!impactCap.ave && grup.camps.ave) row.ave = grup.camps.ave;
          if (Object.keys(row).length) canvis.push({ id: impactCap.id, row, resultat: "xifres" });
        }
      }

      // Notícies classificades soles amb el titular mal llegit: tornen a revisió.
      if (impactCap.status === "revisat" && grup.motius.includes(MOTIU_TITULAR)) {
        canvis.push({ id: impactCap.id, row: { status: "pendent" }, resultat: "titular" });
      }

      if (impactCap.status === "pendent") {
        canvis.push({
          id: impactCap.id,
          row: { ...grup.camps, pdf_page_end: grup.pageEnd },
          resultat:
            grup.camps.status === "revisat" ? "automatica" : grup.camps.status === "arxivat" ? "descartada" : "per revisar",
        });
      }

      for (const pagina of resta) {
        const impact = pagina.id ? perId.get(pagina.id) : undefined;
        if (!impact) continue;
        continuacioDe.set(impact.id, grup.pageStart);
        if (impact.status === "pendent") {
          canvis.push({
            id: impact.id,
            row: {
              status: "arxivat",
              campaign: "Sistema",
              topic: "Continuació",
              media_type: grup.camps.media_type,
              media_name: grup.camps.media_name,
              title: `Continuació de la notícia de la pàgina ${grup.pageStart}`,
            },
            resultat: "descartada",
          });
        }
      }
    }
  }

  for (const impact of impacts) {
    if ((impact.status === "revisat" || impact.status === "validat") && impact.diffusion && impact.diffusion >= 5000) {
      if (!mitjansPerDifusio.has(impact.diffusion)) mitjansPerDifusio.set(impact.diffusion, impact.mediaName);
    }
  }

  // Motiu de cada notícia descartada. Les repetides s'expliquen amb la còpia que sí que compta.
  for (const impact of impacts) {
    if (impact.status !== "arxivat" || impact.campaign === "Sistema") continue;
    const motiuDesat = (impact.topic ?? "").trim();
    const clau = clauDe.get(impact.id);
    const esRepetida = /^repetida/i.test(motiuDesat) || (!motiuDesat && motiuDescart.has(impact.id));
    if (esRepetida && clau) {
      const altra = copies.get(clau)?.find((c) => c.impact.id !== impact.id && c.impact.status !== "arxivat");
      if (altra) {
        const lloc =
          altra.recullId === impact.recullId
            ? `a la pàgina ${altra.pagina} d'aquest recull`
            : `al recull «${altra.nom}» (pàg. ${altra.pagina})`;
        motiuDescart.set(impact.id, `Repetida: la mateixa notícia ja és ${lloc}.`);
        continue;
      }
    }
    if (motiuDesat && motiuDesat !== "Pendent") {
      motiuDescart.set(impact.id, motiuDesat === "Repetida" ? "Repetida: n'hi ha una altra còpia." : motiuDesat);
    }
  }

  return { motius, continuacioDe, potserContinuacio, motiuDescart, estimacions, canvis, existents, mitjansPerDifusio };
}

/** Canvis que val la pena aplicar: els que classifiquen, descarten o tornen a revisió alguna notícia. */
export function canvisUtils(analisi: Analisi) {
  return analisi.canvis.filter((canvi) => canvi.resultat !== "per revisar");
}

/** "Xifres estàndard de «Telenotícies (TV3)»: 50 s d'emissió." */
function textEstimacio(estimacio: Estimacio) {
  const { durada } = estimacio;
  const temps = durada
    ? durada >= 60
      ? `${Math.floor(durada / 60)} min${durada % 60 ? ` ${durada % 60} s` : ""}`
      : `${durada} s`
    : undefined;
  return `Xifres estàndard de «${estimacio.estandard}»${temps ? `: ${temps} d’emissió` : " (la pàgina no diu el minutatge)"}.`;
}

/** Quantes notícies canviarien si s'apliquessin els criteris. */
export function resumCanvis(analisi: Analisi) {
  const compta = (resultat: CanviPendent["resultat"]) => analisi.canvis.filter((c) => c.resultat === resultat).length;
  return {
    total: analisi.canvis.length,
    utils: canvisUtils(analisi).length,
    automatiques: compta("automatica"),
    descartades: compta("descartada"),
    perRevisar: compta("per revisar"),
    titulars: compta("titular"),
    xifres: compta("xifres"),
  };
}

/**
 * Frase que explica què passarà (o què ha passat) en aplicar els criteris:
 * "12 quedaran classificades, 3 es descartaran (...) i 2 notícies classificades soles tornaran a «Per revisar»...".
 */
export function fraseCanvis(
  r: { automatiques: number; descartades: number; titulars: number; xifres?: number },
  temps: "futur" | "fet" = "futur",
) {
  const n = (x: number) => x.toLocaleString("ca-ES");
  const futur = temps === "futur";
  const parts: string[] = [];
  if (r.automatiques) {
    const un = r.automatiques === 1;
    parts.push(`${n(r.automatiques)} ${futur ? (un ? "quedarà" : "quedaran") : un ? "ha quedat" : "han quedat"} ${un ? "classificada" : "classificades"}`);
  }
  if (r.descartades) {
    const un = r.descartades === 1;
    parts.push(
      `${n(r.descartades)} ${futur ? (un ? "es descartarà" : "es descartaran") : un ? "s’ha descartat" : "s’han descartat"} (portades, repetides o pàgines d’un mateix article)`,
    );
  }
  if (r.titulars) {
    const un = r.titulars === 1;
    parts.push(
      `${n(r.titulars)} ${un ? "notícia classificada sola" : "notícies classificades soles"} ${futur ? (un ? "tornarà" : "tornaran") : un ? "ha tornat" : "han tornat"} a «Per revisar» perquè el titular s’ha llegit malament`,
    );
  }
  if (r.xifres) {
    const un = r.xifres === 1;
    parts.push(
      `${n(r.xifres)} ${un ? "notícia de TV o ràdio" : "notícies de TV i ràdio"} ${futur ? (un ? "rebrà" : "rebran") : un ? "ha rebut" : "han rebut"} l’audiència o el valor estàndard`,
    );
  }
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} i ${parts[parts.length - 1]}`;
}

async function ambConcurrencia<T>(items: T[], limit: number, fn: (item: T) => Promise<void>, onFet: (fets: number) => void) {
  let index = 0;
  let fets = 0;
  async function treballador() {
    while (index < items.length) {
      const item = items[index++];
      await fn(item);
      fets++;
      onFet(fets);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, treballador));
}

/** Aplica els criteris automàtics a totes les notícies pendents. */
export async function aplicaCriteris(analisi: Analisi, onProgress: (fets: number, total: number) => void) {
  const canvis = analisi.canvis;
  await ambConcurrencia(canvis, 6, (canvi) => updateImpactRow(canvi.id, canvi.row), (fets) => onProgress(fets, canvis.length));
  return {
    automatiques: canvis.filter((c) => c.resultat === "automatica").length,
    descartades: canvis.filter((c) => c.resultat === "descartada").length,
    perRevisar: canvis.filter((c) => c.resultat === "per revisar").length,
    titulars: canvis.filter((c) => c.resultat === "titular").length,
    xifres: canvis.filter((c) => c.resultat === "xifres").length,
  };
}

export type FaseImportacio =
  | { fase: "pujant"; fitxer: string }
  | { fase: "llegint"; fitxer: string; pagina: number; total: number }
  | { fase: "classificant"; fitxer: string }
  | { fase: "desant"; fitxer: string };

export type ResumImportacio = {
  recullId: string;
  titol: string;
  pagines: number;
  noticies: number;
  automatiques: number;
  perRevisar: number;
  descartades: number;
};

/** Puja un PDF, en llegeix les pàgines, les classifica i desa les notícies. */
export async function importaRecull(
  file: File,
  analisi: Analisi,
  onProgress: (fase: FaseImportacio) => void,
): Promise<ResumImportacio> {
  const fitxer = file.name;
  const titol = netejaTitolRecull(file.name.replace(/\.pdf$/i, ""));
  const periode = periodeDeTitol(titol);
  const nom = periode ? etiquetaPeriode(periode) : titol;

  onProgress({ fase: "pujant", fitxer });
  const recull = await uploadPdfRecullToSupabase(file, titol);

  const pagines = await renderAndUploadPdfPages(file, recull.id, (pagina, total) =>
    onProgress({ fase: "llegint", fitxer, pagina, total }),
  );

  onProgress({ fase: "classificant", fitxer });
  const grups: ResultatGrup[] = classificaRecull(
    pagines.map((pagina) => ({
      pageNumber: pagina.pageNumber,
      text: pagina.text,
      links: pagina.links,
      imageUrl: pagina.imageUrl,
    })),
    { existents: analisi.existents, mitjansPerDifusio: analisi.mitjansPerDifusio },
  );

  const rows = grups.map((grup) => ({
    ...grup.camps,
    recull_id: recull.id,
    pdf_page_start: grup.pageStart,
    pdf_page_end: grup.pageEnd,
    notes: "",
    page_image_url: grup.pagines[0].imageUrl ?? null,
    extracted_text: textDelGrup(grup),
    detected_links: enllacosDelGrup(grup),
  }));

  onProgress({ fase: "desant", fitxer });
  await insertImpactRows(rows);
  await updateRecullAfterProcessing(recull.id, { totalPages: pagines.length, status: "processat" });

  // Les notícies d'aquest recull passen a comptar per detectar repeticions als següents.
  for (const grup of grups) {
    if (grup.clau && grup.camps.status !== "arxivat" && !analisi.existents.has(grup.clau)) {
      analisi.existents.set(grup.clau, `al recull «${nom}» (pàg. ${grup.pageStart})`);
    }
  }

  const noticies = grups.filter((g) => g.camps.campaign !== "Sistema");
  return {
    recullId: recull.id,
    titol,
    pagines: pagines.length,
    noticies: noticies.length,
    automatiques: noticies.filter((g) => g.camps.status === "revisat").length,
    perRevisar: noticies.filter((g) => g.camps.status === "pendent").length,
    descartades: noticies.filter((g) => g.camps.status === "arxivat").length,
  };
}
