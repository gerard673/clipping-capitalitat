import { etiquetaEstat, etiquetaImportancia, etiquetaTipus, netejaTitolRecull, type Impact } from "@/lib/model";

/** Descarrega les notícies en un CSV que s'obre bé amb l'Excel en català o castellà. */
export function exportaCsv(impacts: Impact[], nomFitxer: string) {
  const capcalera = [
    "Recull",
    "Pàgina",
    "Data",
    "Mitjà",
    "Titular",
    "Tipus",
    "Campanya",
    "Importància",
    "Territori",
    "Idioma",
    "Estat",
    "Motiu del descart",
    "Enllaç",
    "Difusió",
    "Lectors / audiència (OTS)",
    "Audiència mensual",
    "Valor publicitari (AVE, €)",
    "Valor online mensual (€)",
    "Autor/a",
    "Notes",
  ];

  const files = impacts.map((i) => [
    netejaTitolRecull(i.recull),
    i.pdfPageEnd && i.pdfPageEnd > i.pdfPageStart ? `${i.pdfPageStart}-${i.pdfPageEnd}` : i.pdfPageStart,
    i.publishedAt,
    i.mediaName,
    i.title,
    etiquetaTipus(i.mediaType),
    i.campaign,
    etiquetaImportancia(i.importance),
    i.territory,
    i.language,
    etiquetaEstat(i.status),
    i.status === "arxivat" && i.topic !== "Pendent" ? (i.topic ?? "") : "",
    i.url ?? "",
    i.diffusion ?? "",
    i.ots ?? "",
    i.audienceMonthly ?? "",
    i.ave ?? "",
    i.economicMonthly ?? "",
    i.author ?? "",
    i.notes ?? "",
  ]);

  const csv = [capcalera, ...files]
    .map((fila) => fila.map((cel) => `"${String(cel ?? "").replaceAll('"', '""')}"`).join(";"))
    .join("\r\n");

  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const enllac = document.createElement("a");
  enllac.href = url;
  enllac.download = nomFitxer;
  enllac.click();
  URL.revokeObjectURL(url);
}
