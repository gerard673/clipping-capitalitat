"use client";

import { useEffect, useMemo, useState } from "react";
import type { Analisi } from "@/lib/automatic";
import {
  campsXifres,
  dataOrdenable,
  esSistema,
  ESTATS,
  etiquetaImportancia,
  etiquetaTipus,
  faltenXifres,
  llegeixNumero,
  netejaTitolRecull,
  normalitzaCerca,
  numeroPerEditar,
  TIPUS,
  type Impact,
  type PressRecull,
} from "@/lib/model";
import { exportaCsv } from "@/lib/csv";
import { Editor, EtiquetaEstat, Pagines, TriaMotiu, canvisDe, motiuSuggerit, textPagines, useEsborrany } from "./Fitxa";
import OpcionsReculls from "./OpcionsReculls";
import type { FiltreArxiu } from "./App";

type Props = {
  impacts: Impact[];
  reculls: PressRecull[];
  analisi: Analisi;
  desa: (id: string, fields: Partial<Impact>) => Promise<void>;
  filtreInicial: FiltreArxiu;
};

const PER_PAGINA = 50;

export default function Arxiu({ impacts, reculls, analisi, desa, filtreInicial }: Props) {
  const [cerca, setCerca] = useState("");
  const [recull, setRecull] = useState(filtreInicial.recull);
  const [xifres, setXifres] = useState<FiltreArxiu["xifres"]>(filtreInicial.xifres);
  const [tipus, setTipus] = useState("");
  const [campanya, setCampanya] = useState("");
  const [estat, setEstat] = useState("compten");
  const [ordre, setOrdre] = useState<"data" | "recull">("recull");
  const [limit, setLimit] = useState(PER_PAGINA);
  const [obertId, setObertId] = useState<string | null>(null);

  // Els reculls ja arriben ordenats per data (del més recent al més antic).
  const ordreRecull = useMemo(() => new Map(reculls.map((r, index) => [r.id, index])), [reculls]);

  const noticies = useMemo(() => impacts.filter((i) => !esSistema(i)), [impacts]);
  const campanyes = useMemo(
    () => Array.from(new Set(noticies.map((i) => i.campaign).filter(Boolean))).sort((a, b) => a.localeCompare(b, "ca")),
    [noticies],
  );

  const filtrades = useMemo(() => {
    const termes = normalitzaCerca(cerca).split(" ").filter(Boolean);
    return noticies
      .filter((i) => {
        if (recull && i.recullId !== recull) return false;
        if (tipus && i.mediaType !== tipus) return false;
        if (campanya && i.campaign !== campanya) return false;
        if (estat === "compten" && !(i.status === "revisat" || i.status === "validat")) return false;
        if (estat !== "compten" && estat && i.status !== estat) return false;
        if (xifres === "falten" && !faltenXifres(i)) return false;
        if (termes.length) {
          const text = normalitzaCerca(`${i.title} ${i.mediaName} ${i.campaign} ${i.url ?? ""} ${i.author ?? ""}`);
          if (!termes.every((t) => text.includes(t))) return false;
        }
        return true;
      })
      .sort((a, b) =>
        ordre === "data"
          ? dataOrdenable(b.publishedAt) - dataOrdenable(a.publishedAt)
          : (ordreRecull.get(a.recullId ?? "") ?? 999) - (ordreRecull.get(b.recullId ?? "") ?? 999) ||
            a.pdfPageStart - b.pdfPageStart,
      );
  }, [noticies, cerca, recull, tipus, campanya, estat, xifres, ordre, ordreRecull]);

  const visibles = filtrades.slice(0, limit);
  const obert = obertId ? impacts.find((i) => i.id === obertId) : undefined;
  const hiHaFiltres = Boolean(cerca || recull || tipus || campanya || xifres || estat !== "compten");

  function reinicia(fn: () => void) {
    fn();
    setLimit(PER_PAGINA);
  }

  return (
    <section className="pantalla">
      <div className="capPantalla">
        <div>
          <h1>Arxiu de notícies</h1>
          <p className="entradeta">Busca qualsevol notícia i obre-la per veure la pàgina o corregir-ne les dades.</p>
        </div>
        <button
          className="boto"
          onClick={() => exportaCsv(filtrades, `noticies-${new Date().toISOString().slice(0, 10)}.csv`)}
        >
          Descarregar Excel (CSV)
        </button>
      </div>

      <div className="barraFiltres">
        <label className="cerca">
          <span className="ocult">Cerca</span>
          <input
            type="search"
            value={cerca}
            placeholder="Cerca per titular, mitjà, campanya…"
            onChange={(e) => reinicia(() => setCerca(e.target.value))}
          />
        </label>

        <label className="filtre">
          <span>Recull</span>
          <select value={recull} onChange={(e) => reinicia(() => setRecull(e.target.value))}>
            <option value="">Tots</option>
            <OpcionsReculls reculls={reculls} />
          </select>
        </label>

        <label className="filtre">
          <span>Tipus</span>
          <select value={tipus} onChange={(e) => reinicia(() => setTipus(e.target.value))}>
            <option value="">Tots</option>
            {TIPUS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>

        <label className="filtre">
          <span>Campanya</span>
          <select value={campanya} onChange={(e) => reinicia(() => setCampanya(e.target.value))}>
            <option value="">Totes</option>
            {campanyes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label className="filtre">
          <span>Estat</span>
          <select value={estat} onChange={(e) => reinicia(() => setEstat(e.target.value))}>
            <option value="compten">Classificades</option>
            {ESTATS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
            <option value="">Totes</option>
          </select>
        </label>

        <label className="filtre">
          <span>Audiència i valor</span>
          <select
            value={xifres}
            onChange={(e) => reinicia(() => setXifres(e.target.value as FiltreArxiu["xifres"]))}
          >
            <option value="">Totes</option>
            <option value="falten">Hi falten xifres</option>
          </select>
        </label>
      </div>

      {xifres === "falten" && filtrades.length > 0 && (
        <p className="ajudaXifres">
          Escriu l’audiència i el valor de cada notícia i prem «Desar». Quan en tingui totes dues, sortirà d’aquesta
          llista i comptarà a l’informe.
        </p>
      )}

      <div className="infoResultats">
        <span>
          <b>{filtrades.length.toLocaleString("ca-ES")}</b> notícies
          {hiHaFiltres && (
            <button
              className="enllac"
              onClick={() =>
                reinicia(() => {
                  setCerca("");
                  setRecull("");
                  setTipus("");
                  setCampanya("");
                  setEstat("compten");
                  setXifres("");
                })
              }
            >
              Treure els filtres
            </button>
          )}
        </span>
        <label className="ordre">
          Ordenar per
          <select value={ordre} onChange={(e) => setOrdre(e.target.value as "data" | "recull")}>
            <option value="recull">recull i pàgina</option>
            <option value="data">data de publicació</option>
          </select>
        </label>
      </div>

      {filtrades.length === 0 ? (
        <p className="buit">Cap notícia coincideix amb la cerca.</p>
      ) : (
        <ul className="llistaNoticies">
          {visibles.map((impact) =>
            xifres === "falten" ? (
              <FilaXifres key={impact.id} impact={impact} desa={desa} obre={() => setObertId(impact.id)} />
            ) : (
              <li key={impact.id}>
                <button onClick={() => setObertId(impact.id)}>
                  <span className="dataNoticia">{impact.publishedAt || "—"}</span>
                  <span className="cosNoticia">
                    <b>{impact.title || "Sense titular"}</b>
                    <span>
                      {impact.mediaName} · {etiquetaTipus(impact.mediaType)} · {impact.campaign}
                    </span>
                    {impact.status === "arxivat" && (
                      <span className="motiuLlista">
                        Motiu: {analisi.motiuDescart.get(impact.id) ?? "no consta"}
                      </span>
                    )}
                  </span>
                  <span className={`importancia imp-${impact.importance}`}>{etiquetaImportancia(impact.importance)}</span>
                  <EtiquetaEstat status={impact.status} />
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      {filtrades.length > limit && (
        <div className="centrat">
          <button className="boto" onClick={() => setLimit((l) => l + PER_PAGINA)}>
            Mostrar-ne més ({(filtrades.length - limit).toLocaleString("ca-ES")} més)
          </button>
        </div>
      )}

      {obert && (
        <Detall
          key={obert.id}
          impact={obert}
          motiu={analisi.motiuDescart.get(obert.id)}
          motius={analisi.motius.get(obert.id) ?? []}
          notaXifres={analisi.estimacions.get(obert.id)}
          tanca={() => setObertId(null)}
          desa={desa}
        />
      )}
    </section>
  );
}

function Detall({
  impact,
  motiu,
  motius,
  notaXifres,
  tanca,
  desa,
}: {
  impact: Impact;
  motiu?: string;
  motius: string[];
  notaXifres?: string;
  tanca: () => void;
  desa: (id: string, fields: Partial<Impact>) => Promise<void>;
}) {
  const { esborrany, canvia } = useEsborrany(impact);
  const canvis = canvisDe(impact, esborrany);
  const hiHaCanvis = Object.keys(canvis).length > 0;
  const [triantMotiu, setTriantMotiu] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") tanca();
    };
    window.addEventListener("keydown", onKey);
    document.body.classList.add("ambModal");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("ambModal");
    };
  }, [tanca]);

  async function canviaEstat(status: Impact["status"], extra: Partial<Impact> = {}) {
    await desa(impact.id, { ...canvis, ...extra, status });
    tanca();
  }

  return (
    <div className="fonsModal" onClick={tanca}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={impact.title} onClick={(e) => e.stopPropagation()}>
        <div className="capModal">
          <div>
            <EtiquetaEstat status={impact.status} />
            <span className="contextModal">
              {netejaTitolRecull(impact.recull)} · {textPagines(impact)}
            </span>
          </div>
          <button className="tancar" onClick={tanca} aria-label="Tancar">
            ×
          </button>
        </div>

        <div className="cosModal">
          <div className="columnaImatge">
            {impact.url && (
              <a className="enllacOriginal" href={impact.url} target="_blank" rel="noreferrer">
                Obrir la notícia original ↗
              </a>
            )}
            <Pagines impact={impact} />
          </div>

          <div className="columnaDades">
            {impact.status === "arxivat" &&
              (motiu ? (
                <p className="notaEstat">
                  <b>Motiu del descart:</b> {motiu}
                  {!triantMotiu && (
                    <button className="enllac" onClick={() => setTriantMotiu(true)}>
                      Canviar
                    </button>
                  )}
                </p>
              ) : triantMotiu ? null : (
                <p className="notaEstat">
                  No consta per què es va descartar.
                  <button className="enllac" onClick={() => setTriantMotiu(true)}>
                    Indicar el motiu
                  </button>
                </p>
              ))}
            {impact.status === "pendent" && motius.length > 0 && (
              <div className="motius">
                <h2>Per què cal revisar-la?</h2>
                <ul>
                  {motius.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            <Editor esborrany={esborrany} canvia={canvia} impact={impact} notaXifres={notaXifres} />

            {triantMotiu ? (
              <TriaMotiu
                titol={impact.status === "arxivat" ? "Per què es va descartar?" : "Per què la descartes?"}
                boto={impact.status === "arxivat" ? "Desar" : "Descartar"}
                suggerit={motiuSuggerit(motius)}
                onTria={(motiuTriat) => canviaEstat("arxivat", { topic: motiuTriat })}
                onCancela={() => setTriantMotiu(false)}
              />
            ) : (
              <div className="accions">
                {impact.status === "arxivat" ? (
                  <button className="boto" onClick={() => canviaEstat("validat", { topic: "" })}>
                    Recuperar
                    <small>Tornar a comptar-la</small>
                  </button>
                ) : (
                  <button className="boto perill" onClick={() => setTriantMotiu(true)}>
                    Descartar
                    <small>No compta a l’informe</small>
                  </button>
                )}
                {impact.status !== "pendent" && impact.status !== "arxivat" && (
                  <button className="boto" onClick={() => canviaEstat("pendent")}>
                    Tornar a revisar
                    <small>Enviar a «Per revisar»</small>
                  </button>
                )}
                <button
                  className="boto primari"
                  onClick={() =>
                    impact.status === "pendent"
                      ? canviaEstat("validat")
                      : hiHaCanvis
                        ? canviaEstat(impact.status === "revisat" ? "validat" : impact.status)
                        : tanca()
                  }
                >
                  {impact.status === "pendent" ? "Correcte" : hiHaCanvis ? "Desar els canvis" : "Tancar"}
                  <small>{impact.status === "pendent" ? "Confirmar la notícia" : hiHaCanvis ? "Guardar i tancar" : "Sense canvis"}</small>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Fila per escriure ràpidament l'audiència i el valor d'una notícia que no en té. */
function FilaXifres({
  impact,
  desa,
  obre,
}: {
  impact: Impact;
  desa: (id: string, fields: Partial<Impact>) => Promise<void>;
  obre: () => void;
}) {
  const camps = campsXifres(impact.mediaType, impact);
  const [audiencia, setAudiencia] = useState(() => numeroPerEditar(impact[camps.audiencia]));
  const [valor, setValor] = useState(() => numeroPerEditar(impact[camps.valor]));
  const [desant, setDesant] = useState(false);
  const nAudiencia = llegeixNumero(audiencia);
  const nValor = llegeixNumero(valor);
  const invalid = (audiencia.trim() !== "" && nAudiencia === undefined) || (valor.trim() !== "" && nValor === undefined);
  const canviat = nAudiencia !== (impact[camps.audiencia] ?? undefined) || nValor !== (impact[camps.valor] ?? undefined);

  async function desar(e: React.FormEvent) {
    e.preventDefault();
    if (invalid || !canviat) return;
    setDesant(true);
    // Una notícia classificada sola passa a «Revisada» quan algú hi escriu dades.
    await desa(impact.id, {
      [camps.audiencia]: nAudiencia,
      [camps.valor]: nValor,
      ...(impact.status === "revisat" ? { status: "validat" as const } : {}),
    });
    setDesant(false);
  }

  return (
    <li className="filaXifres">
      <button className="infoFilaXifres" onClick={obre}>
        <span className="dataNoticia">{impact.publishedAt || "—"}</span>
        <span className="cosNoticia">
          <b>{impact.title || "Sense titular"}</b>
          <span>
            {impact.mediaName} · {etiquetaTipus(impact.mediaType)}
          </span>
        </span>
      </button>
      <form className="formXifres" onSubmit={desar}>
        <label>
          <span>{camps.etAudiencia}</span>
          <input
            inputMode="decimal"
            value={audiencia}
            placeholder="Sense dada"
            aria-invalid={audiencia.trim() !== "" && nAudiencia === undefined}
            onChange={(e) => setAudiencia(e.target.value)}
          />
        </label>
        <label>
          <span>{camps.etValor}</span>
          <input
            inputMode="decimal"
            value={valor}
            placeholder="Sense dada"
            aria-invalid={valor.trim() !== "" && nValor === undefined}
            onChange={(e) => setValor(e.target.value)}
          />
        </label>
        <button className="boto primari petit" type="submit" disabled={invalid || !canviat || desant}>
          {desant ? "Desant…" : "Desar"}
        </button>
      </form>
    </li>
  );
}
