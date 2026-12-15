/**
 * Connecta el classificador amb les dades de l'app:
 *  - analitza les notícies que ja hi ha (motius de revisió, canvis possibles),
 *  - aplica els criteris automàtics a les notícies pendents,
 *  - importa un recull nou en PDF.
 */

import {
  classificaRecull,
  classificaReculls,
  enllacosDelGrup,
  textDelGrup,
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

export type CanviPendent = {
  id: string;
  row: Record<string, unknown>;
  resultat: "automatica" | "descartada" | "per revisar";
};

export type Analisi = {
  /** Motius de revisió de cada notícia (per id). */
  motius: Map<string, string[]>;
  /** Pàgina principal de la notícia de la qual aquesta és continuació (segur). */
  continuacioDe: Map<string, number>;
  /** Pàgina principal de la notícia de la qual aquesta podria ser continuació. */
  potserContinuacio: Map<string, number>;
  /** Motiu pel qual el classificador descartaria aquesta notícia. */
  descartada: Map<string, string>;
  /** Canvis que es poden aplicar a les notícies pendents. */
  canvis: CanviPendent[];
  /** Claus (URL o codi) de les notícies que ja existeixen. */
  existents: Map<string, string>;
  mitjansPerDifusio: Map<number, string>;
};

function ordenaReculls(reculls: PressRecull[]) {
  return [...reculls].sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
}

export function analitza(impacts: Impact[], reculls: PressRecull[]): Analisi {
  const perRecull = new Map<string, Impact[]>();
  for (const impact of impacts) {
    if (!impact.recullId) continue;
    if (!perRecull.has(impact.recullId)) perRecull.set(impact.recullId, []);
    perRecull.get(impact.recullId)!.push(impact);
  }

  const ordenats = ordenaReculls(reculls).filter((r) => perRecull.has(r.id));
  const perId = new Map(impacts.map((impact) => [impact.id, impact]));

  const resultats = classificaReculls(
    ordenats.map((recull) => ({
      id: recull.id,
      titol: netejaTitolRecull(recull.title),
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
  const descartada = new Map<string, string>();
  const canvis: CanviPendent[] = [];
  const existents = new Map<string, string>();
  const mitjansPerDifusio = new Map<number, string>();

  for (const recull of ordenats) {
    for (const grup of resultats.get(recull.id) ?? []) {
      const [cap, ...resta] = grup.pagines;
      const impactCap = cap.id ? perId.get(cap.id) : undefined;
      if (!impactCap) continue;

      motius.set(impactCap.id, grup.motius);
      if (grup.possibleContinuacioDe) potserContinuacio.set(impactCap.id, grup.possibleContinuacioDe);
      if (grup.descartada) descartada.set(impactCap.id, grup.descartada);
      if (grup.clau && impactCap.status !== "arxivat" && !existents.has(grup.clau)) {
        existents.set(grup.clau, `al recull «${netejaTitolRecull(recull.title)}» (pàg. ${grup.pageStart})`);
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

  return { motius, continuacioDe, potserContinuacio, descartada, canvis, existents, mitjansPerDifusio };
}

/** Canvis que val la pena aplicar: els que classifiquen o descarten notícies pendents. */
export function canvisUtils(analisi: Analisi) {
  return analisi.canvis.filter((canvi) => canvi.resultat !== "per revisar");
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
      analisi.existents.set(grup.clau, `al recull «${titol}» (pàg. ${grup.pageStart})`);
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
