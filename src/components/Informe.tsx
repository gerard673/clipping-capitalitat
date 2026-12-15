"use client";

import { useMemo, useState } from "react";
import {
  TIPUS,
  abastDe,
  compacte,
  compta,
  esSistema,
  etiquetaImportancia,
  etiquetaTipus,
  euros,
  netejaTitolRecull,
  valorDe,
  type Impact,
  type PressRecull,
} from "@/lib/model";
import { exportaCsv } from "@/lib/csv";
import type { Vista } from "./App";

type Props = {
  impacts: Impact[];
  reculls: PressRecull[];
  anarA: (vista: Vista) => void;
};

const n = (value: number) => value.toLocaleString("ca-ES");

export default function Informe({ impacts, reculls, anarA }: Props) {
  const [recull, setRecull] = useState("");
  const [campanya, setCampanya] = useState("");
  const [tipus, setTipus] = useState("");

  const noticies = useMemo(() => impacts.filter((i) => !esSistema(i)), [impacts]);
  const campanyes = useMemo(
    () => Array.from(new Set(noticies.filter(compta).map((i) => i.campaign).filter(Boolean))).sort((a, b) => a.localeCompare(b, "ca")),
    [noticies],
  );

  const seleccio = noticies.filter(
    (i) => (!recull || i.recullId === recull) && (!campanya || i.campaign === campanya) && (!tipus || i.mediaType === tipus),
  );
  const compten = seleccio.filter(compta);
  const pendents = seleccio.filter((i) => i.status === "pendent").length;

  const valor = compten.reduce((s, i) => s + valorDe(i), 0);
  const abast = compten.reduce((s, i) => s + abastDe(i), 0);
  const altes = compten.filter((i) => i.importance === "alta").length;

  const perTipus = TIPUS.map((t) => ({ nom: t.label, valor: compten.filter((i) => i.mediaType === t.value).length })).filter(
    (f) => f.valor > 0,
  );

  const destacades = [...compten].sort((a, b) => valorDe(b) - valorDe(a)).slice(0, 8);
  const titolRecull = recull ? netejaTitolRecull(reculls.find((r) => r.id === recull)?.title) : "Tots els reculls";

  return (
    <section className="pantalla">
      <div className="capPantalla">
        <div>
          <h1>Informe</h1>
          <p className="entradeta">
            Resum de les notícies classificades. Les descartades i les que estan per revisar no hi compten.
          </p>
        </div>
        <button className="boto" onClick={() => exportaCsv(compten, `informe-${new Date().toISOString().slice(0, 10)}.csv`)}>
          Descarregar Excel (CSV)
        </button>
      </div>

      <div className="barraFiltres">
        <label className="filtre">
          <span>Recull</span>
          <select value={recull} onChange={(e) => setRecull(e.target.value)}>
            <option value="">Tots</option>
            {reculls.map((r) => (
              <option key={r.id} value={r.id}>
                {netejaTitolRecull(r.title)}
              </option>
            ))}
          </select>
        </label>
        <label className="filtre">
          <span>Campanya</span>
          <select value={campanya} onChange={(e) => setCampanya(e.target.value)}>
            <option value="">Totes</option>
            {campanyes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="filtre">
          <span>Tipus</span>
          <select value={tipus} onChange={(e) => setTipus(e.target.value)}>
            <option value="">Tots</option>
            {TIPUS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {pendents > 0 && (
        <div className="banda avisPendents">
          <p>
            <b>{n(pendents)}</b> {pendents === 1 ? "notícia" : "notícies"} d’aquesta selecció{" "}
            {pendents === 1 ? "està" : "estan"} per revisar i encara no hi {pendents === 1 ? "compta" : "compten"}.
          </p>
          <button className="boto" onClick={() => anarA("revisio")}>
            Revisar-les
          </button>
        </div>
      )}

      <p className="subtitolInforme">{titolRecull}{campanya ? ` · ${campanya}` : ""}{tipus ? ` · ${etiquetaTipus(tipus)}` : ""}</p>

      <div className="xifres">
        <Xifra valor={n(compten.length)} etiqueta="notícies" />
        <Xifra valor={euros(valor)} etiqueta="valor publicitari" ajuda="AVE de premsa, ràdio i TV + valor mensual online" />
        <Xifra valor={compacte(abast)} etiqueta="audiència acumulada" ajuda="Lectors, oients i audiència online mensual" />
        <Xifra
          valor={compten.length ? `${Math.round((altes / compten.length) * 100)} %` : "—"}
          etiqueta="d'importància alta"
          ajuda={`${n(altes)} notícies`}
        />
      </div>

      {compten.length === 0 ? (
        <p className="buit">No hi ha cap notícia classificada amb aquests filtres.</p>
      ) : (
        <>
          <div className="graellaInforme">
            <Barres titol="Per tipus de mitjà" files={perTipus} />
            <Barres titol="Per campanya" files={agrupa(compten, (i) => i.campaign)} />
            <Barres titol="Mitjans amb més notícies" files={agrupa(compten, (i) => i.mediaName).slice(0, 10)} />
            <Barres titol="Per importància" files={["alta", "mitjana", "baixa"].map((imp) => ({
              nom: etiquetaImportancia(imp),
              valor: compten.filter((i) => i.importance === imp).length,
            }))} />
            <Barres titol="Per territori" files={agrupa(compten, (i) => i.territory || "—")} />
            <Barres titol="Per idioma" files={agrupa(compten, (i) => i.language || "—")} />
          </div>

          <div className="seccio">
            <h2>Notícies amb més valor</h2>
            <ol className="destacades">
              {destacades.map((i) => (
                <li key={i.id}>
                  <div>
                    <b>{i.title}</b>
                    <span>
                      {i.mediaName} · {i.publishedAt || "sense data"} · {etiquetaTipus(i.mediaType)}
                    </span>
                  </div>
                  <strong>{euros(valorDe(i))}</strong>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
    </section>
  );
}

function agrupa(impacts: Impact[], clau: (i: Impact) => string) {
  const comptes = new Map<string, number>();
  for (const impact of impacts) {
    const k = clau(impact) || "—";
    comptes.set(k, (comptes.get(k) ?? 0) + 1);
  }
  return Array.from(comptes.entries())
    .map(([nom, valor]) => ({ nom, valor }))
    .sort((a, b) => b.valor - a.valor);
}

function Xifra({ valor, etiqueta, ajuda }: { valor: string; etiqueta: string; ajuda?: string }) {
  return (
    <div className="xifra">
      <b>{valor}</b>
      <span>{etiqueta}</span>
      {ajuda && <small>{ajuda}</small>}
    </div>
  );
}

function Barres({ titol, files }: { titol: string; files: { nom: string; valor: number }[] }) {
  const maxim = Math.max(1, ...files.map((f) => f.valor));
  const total = files.reduce((s, f) => s + f.valor, 0);

  return (
    <div className="targeta barres">
      <h3>{titol}</h3>
      <ul>
        {files.map((f) => {
          const percent = total ? Math.round((f.valor / total) * 100) : 0;
          return (
            <li key={f.nom} title={`${f.nom}: ${n(f.valor)} notícies (${percent} %)`}>
              <span className="nomBarra">{f.nom}</span>
              <span className="pista">
                {f.valor > 0 && <i style={{ width: `${Math.max(1.5, (f.valor / maxim) * 100)}%` }} />}
              </span>
              <span className="valorBarra">{n(f.valor)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
