"use client";

import { useMemo, useState } from "react";
import { canvisUtils, type Analisi } from "@/lib/automatic";
import { netejaTitolRecull, type Impact, type PressRecull } from "@/lib/model";
import { Editor, Pagines, canvisDe, textPagines, useEsborrany } from "./Fitxa";
import type { Vista } from "./App";

type Props = {
  impacts: Impact[];
  reculls: PressRecull[];
  analisi: Analisi;
  desa: (id: string, fields: Partial<Impact>) => Promise<void>;
  unirAmbAnterior: (impact: Impact, paginaPrincipal: number) => Promise<void>;
  anarA: (vista: Vista) => void;
};

export default function Revisio({ impacts, reculls, analisi, desa, unirAmbAnterior, anarA }: Props) {
  const [filtreRecull, setFiltreRecull] = useState("");
  const [actualId, setActualId] = useState<string | null>(null);

  const ordreRecull = useMemo(() => {
    const ordenats = [...reculls].sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
    return new Map(ordenats.map((r, index) => [r.id, index]));
  }, [reculls]);

  const pendents = useMemo(
    () =>
      impacts
        .filter((i) => i.status === "pendent")
        .sort(
          (a, b) =>
            (ordreRecull.get(a.recullId ?? "") ?? 999) - (ordreRecull.get(b.recullId ?? "") ?? 999) ||
            a.pdfPageStart - b.pdfPageStart,
        ),
    [impacts, ordreRecull],
  );

  const cua = filtreRecull ? pendents.filter((i) => i.recullId === filtreRecull) : pendents;
  const index = Math.max(0, cua.findIndex((i) => i.id === actualId));
  const actual = cua[index];
  const automatitzables = canvisUtils(analisi).length;

  const pendentsPerRecull = new Map<string, number>();
  for (const impact of pendents) {
    pendentsPerRecull.set(impact.recullId ?? "", (pendentsPerRecull.get(impact.recullId ?? "") ?? 0) + 1);
  }

  function seguent() {
    const proper = cua[index + 1] ?? cua[index - 1];
    setActualId(proper?.id ?? null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function salta() {
    const proper = cua[index + 1] ?? cua[0];
    setActualId(proper?.id ?? null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <section className="pantalla">
      <div className="capPantalla">
        <div>
          <h1>Per revisar</h1>
          <p className="entradeta">
            {cua.length === 0
              ? "No hi ha cap notícia pendent."
              : cua.length === 1
                ? "Queda 1 notícia. Mira la pàgina, corregeix el que calgui i confirma-la."
                : `Queden ${cua.length.toLocaleString("ca-ES")} notícies. Mira la pàgina, corregeix el que calgui i confirma-la.`}
          </p>
        </div>

        {pendents.length > 0 && (
          <label className="filtre">
            <span>Recull</span>
            <select
              value={filtreRecull}
              onChange={(e) => {
                setFiltreRecull(e.target.value);
                setActualId(null);
              }}
            >
              <option value="">Tots els reculls</option>
              {reculls
                .filter((r) => pendentsPerRecull.has(r.id))
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {netejaTitolRecull(r.title)} ({pendentsPerRecull.get(r.id)})
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>

      {automatitzables > 0 && (
        <div className="banda informativa">
          <div>
            <b>
              {automatitzables.toLocaleString("ca-ES")} d’aquestes notícies es poden classificar automàticament.
            </b>
            <p>Es van importar abans que hi hagués els criteris automàtics. Aplica’ls i només quedaran les dubtoses.</p>
          </div>
          <button className="boto primari" onClick={() => anarA("inici")}>
            Aplicar els criteris
          </button>
        </div>
      )}

      {!actual ? (
        <div className="estatBuit">
          <div className="iconaFet" aria-hidden>
            ✓
          </div>
          <h2>Tot revisat</h2>
          <p>No queda cap notícia per revisar{filtreRecull ? " en aquest recull" : ""}.</p>
          <button className="boto" onClick={() => anarA("arxiu")}>
            Veure l’arxiu
          </button>
        </div>
      ) : (
        <FitxaRevisio
          key={actual.id}
          impact={actual}
          posicio={index + 1}
          total={cua.length}
          motius={analisi.motius.get(actual.id) ?? []}
          esAutomatitzable={analisi.canvis.some((c) => c.id === actual.id && c.resultat !== "per revisar")}
          continuacioDe={analisi.continuacioDe.get(actual.id) ?? analisi.potserContinuacio.get(actual.id)}
          onConfirma={async (canvis) => {
            seguent();
            await desa(actual.id, { ...canvis, status: "validat" });
          }}
          onDescarta={async (canvis) => {
            seguent();
            await desa(actual.id, { ...canvis, status: "arxivat" });
          }}
          onSalta={salta}
          onUneix={async (pagina) => {
            seguent();
            await unirAmbAnterior(actual, pagina);
          }}
        />
      )}
    </section>
  );
}

function FitxaRevisio({
  impact,
  posicio,
  total,
  motius,
  esAutomatitzable,
  continuacioDe,
  onConfirma,
  onDescarta,
  onSalta,
  onUneix,
}: {
  impact: Impact;
  posicio: number;
  total: number;
  motius: string[];
  esAutomatitzable: boolean;
  continuacioDe?: number;
  onConfirma: (canvis: Partial<Impact>) => void;
  onDescarta: (canvis: Partial<Impact>) => void;
  onSalta: () => void;
  onUneix: (pagina: number) => void;
}) {
  const { esborrany, canvia } = useEsborrany(impact);
  const [error, setError] = useState("");

  function confirma() {
    if (!esborrany.mediaName.trim()) {
      setError("Escriu el nom del mitjà abans de confirmar.");
      return;
    }
    if (!esborrany.mediaType || esborrany.mediaType === "PENDENT") {
      setError("Tria si és premsa, online, TV, ràdio o revista.");
      return;
    }
    onConfirma(canvisDe(impact, esborrany));
  }

  const motiusVisibles = motius.length
    ? motius
    : esAutomatitzable
      ? ["Es va importar abans dels criteris automàtics. Ja es pot classificar sola: aplica els criteris des de l'inici."]
      : ["Comprova que les dades són correctes."];

  return (
    <div className="fitxaRevisio">
      <div className="columnaImatge">
        <div className="peuImatge">
          <span>
            {netejaTitolRecull(impact.recull)} · {textPagines(impact)}
          </span>
          {impact.url && (
            <a href={impact.url} target="_blank" rel="noreferrer">
              Obrir la notícia original ↗
            </a>
          )}
        </div>
        <Pagines impact={impact} />
        {impact.extractedText ? (
          <details className="textExtret">
            <summary>Veure el text llegit del PDF</summary>
            <pre>{impact.extractedText}</pre>
          </details>
        ) : null}
      </div>

      <div className="columnaDades">
        <p className="posicio">
          Notícia {posicio.toLocaleString("ca-ES")} de {total.toLocaleString("ca-ES")}
        </p>

        <div className="motius">
          <h2>Per què cal revisar-la?</h2>
          <ul>
            {motiusVisibles.map((motiu) => (
              <li key={motiu}>{motiu}</li>
            ))}
          </ul>
          {continuacioDe ? (
            <button className="boto" onClick={() => onUneix(continuacioDe)}>
              Sí, és la continuació: unir-la a la pàgina {continuacioDe}
            </button>
          ) : null}
        </div>

        <Editor esborrany={esborrany} canvia={canvia} impact={impact} />

        {error && (
          <p className="errorFormulari" role="alert">
            {error}
          </p>
        )}

        <div className="accions">
          <button className="boto perill" onClick={() => onDescarta(canvisDe(impact, esborrany))}>
            Descartar
            <small>No és rellevant</small>
          </button>
          <button className="boto" onClick={onSalta}>
            Saltar
            <small>La miro després</small>
          </button>
          <button className="boto primari" onClick={confirma}>
            Correcte
            <small>Desar i passar a la següent</small>
          </button>
        </div>
      </div>
    </div>
  );
}
