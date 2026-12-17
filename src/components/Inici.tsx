"use client";

import { useEffect, useRef, useState } from "react";
import {
  aplicaCriteris,
  fraseCanvis,
  importaRecull,
  resumCanvis,
  type Analisi,
  type FaseImportacio,
  type ResumImportacio,
} from "@/lib/automatic";
import { compta, esSistema, faltenXifres, netejaTitolRecull, type Impact, type PressRecull } from "@/lib/model";
import { agrupaPerMes, calendariRecull, nomRecull } from "@/lib/periode";
import type { Avis, FiltreArxiu, Vista } from "./App";

type Props = {
  impacts: Impact[];
  reculls: PressRecull[];
  analisi: Analisi;
  recarrega: () => Promise<void>;
  setAvis: (avis: Avis) => void;
  anarA: (vista: Vista) => void;
  obreArxiu: (filtre?: Partial<FiltreArxiu>) => void;
  eliminaRecull: (recull: PressRecull) => Promise<void>;
};

const n = (value: number) => value.toLocaleString("ca-ES");

export default function Inici({ impacts, reculls, analisi, recarrega, setAvis, anarA, obreArxiu, eliminaRecull }: Props) {
  const perRevisar = impacts.filter((i) => i.status === "pendent").length;
  const classificades = impacts.filter(compta).length;
  const senseXifres = impacts.filter((i) => compta(i) && !esSistema(i) && faltenXifres(i));
  const senseXifresEmissio = senseXifres.filter((i) => i.mediaType === "TV" || i.mediaType === "RADIO").length;

  return (
    <section className="pantalla">
      <div className="capPantalla">
        <div>
          <h1>Reculls de premsa</h1>
          <p className="entradeta">
            Puja el PDF del recull i l’eina en classificarà les notícies. Només hauràs de revisar les que tinguin dubtes.
          </p>
        </div>
      </div>

      <Pujada analisi={analisi} recarrega={recarrega} anarA={anarA} />

      <AplicarCriteris analisi={analisi} recarrega={recarrega} setAvis={setAvis} />

      {senseXifres.length > 0 && (
        <div className="banda xifresPendents">
          <div>
            <b>
              {n(senseXifres.length)} {senseXifres.length === 1 ? "notícia no té" : "notícies no tenen"} audiència o
              valor econòmic.
            </b>
            <p>
              {senseXifresEmissio > 0 && <>{n(senseXifresEmissio)} són de TV i ràdio buscades a mà. </>}
              Si en teniu les xifres, escriviu-les i comptaran a l’informe.
            </p>
          </div>
          <button className="boto" onClick={() => obreArxiu({ xifres: "falten" })}>
            Completar les xifres
          </button>
        </div>
      )}

      <div className="resum3">
        <button className={`targetaXifra ${perRevisar ? "destacada" : ""}`} onClick={() => anarA("revisio")}>
          <b>{n(perRevisar)}</b>
          <span>per revisar</span>
          <small>{perRevisar ? "Començar a revisar →" : "Tot al dia"}</small>
        </button>
        <button className="targetaXifra" onClick={() => obreArxiu()}>
          <b>{n(classificades)}</b>
          <span>notícies classificades</span>
          <small>Veure l’arxiu →</small>
        </button>
        <button className="targetaXifra" onClick={() => anarA("informe")}>
          <b>{n(reculls.length)}</b>
          <span>reculls importats</span>
          <small>Veure l’informe →</small>
        </button>
      </div>

      <LlistaReculls impacts={impacts} reculls={reculls} obreArxiu={obreArxiu} eliminaRecull={eliminaRecull} />
    </section>
  );
}

/* ------------------------------------------------------------------ */

type EstatPujada =
  | { tipus: "repos" }
  | { tipus: "triat"; fitxers: File[] }
  | { tipus: "processant"; fitxers: File[]; actual: number; fase: FaseImportacio }
  | { tipus: "fet"; resums: ResumImportacio[]; errors: string[] };

function Pujada({ analisi, recarrega, anarA }: { analisi: Analisi; recarrega: () => Promise<void>; anarA: (v: Vista) => void }) {
  const [estat, setEstat] = useState<EstatPujada>({ tipus: "repos" });
  const [sobre, setSobre] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const processant = estat.tipus === "processant";

  useEffect(() => {
    if (!processant) return;
    const avisa = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", avisa);
    return () => window.removeEventListener("beforeunload", avisa);
  }, [processant]);

  function tria(llista: FileList | null) {
    const fitxers = Array.from(llista ?? []).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"),
    );
    if (fitxers.length) setEstat({ tipus: "triat", fitxers });
  }

  async function processa(fitxers: File[]) {
    const resums: ResumImportacio[] = [];
    const errors: string[] = [];

    for (let i = 0; i < fitxers.length; i++) {
      const fitxer = fitxers[i];
      try {
        const resum = await importaRecull(fitxer, analisi, (fase) =>
          setEstat({ tipus: "processant", fitxers, actual: i, fase }),
        );
        resums.push(resum);
      } catch (error) {
        console.error(error);
        errors.push(
          `${fitxer.name}: no s'ha pogut processar. ${error instanceof Error ? error.message : ""}`.trim(),
        );
      }
    }

    await recarrega().catch(() => undefined);
    setEstat({ tipus: "fet", resums, errors });
  }

  if (estat.tipus === "processant") {
    const { fase, fitxers, actual } = estat;
    const passos = [
      { id: "pujant", text: "Pujant el PDF" },
      { id: "llegint", text: fase.fase === "llegint" ? `Llegint les pàgines (${fase.pagina} de ${fase.total})` : "Llegint les pàgines" },
      { id: "classificant", text: "Classificant les notícies" },
      { id: "desant", text: "Desant-ho tot" },
    ];
    const indexFase = passos.findIndex((p) => p.id === fase.fase);
    const percent =
      fase.fase === "pujant" ? 4 : fase.fase === "llegint" ? 5 + Math.round((fase.pagina / fase.total) * 85) : fase.fase === "classificant" ? 92 : 97;

    return (
      <div className="targeta pujada processant" aria-live="polite">
        <h2>
          Processant {fitxers.length > 1 ? `el recull ${actual + 1} de ${fitxers.length}` : "el recull"}
        </h2>
        <p className="nomFitxer">{fase.fitxer}</p>
        <div className="barra" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${percent}%` }} />
        </div>
        <ol className="passos">
          {passos.map((pas, index) => (
            <li key={pas.id} className={index < indexFase ? "fet" : index === indexFase ? "actiu" : ""}>
              {pas.text}
            </li>
          ))}
        </ol>
        <p className="nota">No tanquis aquesta pestanya fins que acabi. Un recull de 100 pàgines triga uns minuts.</p>
      </div>
    );
  }

  if (estat.tipus === "fet") {
    const perRevisar = estat.resums.reduce((s, r) => s + r.perRevisar, 0);
    return (
      <div className="targeta pujada fet">
        <h2>{estat.resums.length ? "Fet! El recull ja és a l'arxiu" : "No s'ha pogut importar"}</h2>
        {estat.resums.map((r) => (
          <div key={r.recullId} className="resumImportacio">
            <b>{r.titol}</b>
            <p>
              {n(r.pagines)} pàgines · {n(r.noticies)} notícies
            </p>
            <ul>
              <li className="ok">
                {n(r.automatiques)} {r.automatiques === 1 ? "classificada" : "classificades"} automàticament
              </li>
              <li className={r.perRevisar ? "alerta" : "ok"}>{n(r.perRevisar)} per revisar</li>
              {r.descartades > 0 && (
                <li className="neutre">
                  {n(r.descartades)} {r.descartades === 1 ? "descartada (repetida)" : "descartades (repetides)"}
                </li>
              )}
            </ul>
          </div>
        ))}
        {estat.errors.map((e) => (
          <p key={e} className="errorFormulari">
            {e}
          </p>
        ))}
        <div className="filaBotons">
          {perRevisar > 0 && (
            <button className="boto primari" onClick={() => anarA("revisio")}>
              {perRevisar === 1 ? "Revisar la notícia dubtosa" : `Revisar les ${n(perRevisar)} notícies dubtoses`}
            </button>
          )}
          <button className="boto" onClick={() => setEstat({ tipus: "repos" })}>
            Pujar un altre recull
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`targeta pujada zona ${sobre ? "sobre" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        tria(e.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          tria(e.target.files);
          e.target.value = "";
        }}
      />

      {estat.tipus === "triat" ? (
        <>
          <h2>{estat.fitxers.length === 1 ? "Recull a punt de pujar" : `${estat.fitxers.length} reculls a punt de pujar`}</h2>
          <ul className="fitxersTriats">
            {estat.fitxers.map((f) => (
              <li key={f.name}>
                <b>{netejaTitolRecull(f.name.replace(/\.pdf$/i, ""))}</b>
                <span>{(f.size / 1024 / 1024).toLocaleString("ca-ES", { maximumFractionDigits: 1 })} MB</span>
              </li>
            ))}
          </ul>
          <div className="filaBotons">
            <button className="boto primari gran" onClick={() => processa(estat.fitxers)}>
              Començar
            </button>
            <button className="boto" onClick={() => setEstat({ tipus: "repos" })}>
              Cancel·lar
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="iconaPdf" aria-hidden>
            PDF
          </div>
          <h2>Afegeix un recull nou</h2>
          <p>Arrossega aquí el PDF del recull de premsa, o bé</p>
          <button className="boto primari gran" onClick={() => input.current?.click()}>
            Tria el fitxer
          </button>
          <p className="nota">Pots triar-ne més d’un alhora.</p>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

type EstatCriteris = { tipus: "repos" } | { tipus: "aplicant"; fets: number; total: number };

function AplicarCriteris({
  analisi,
  recarrega,
  setAvis,
}: {
  analisi: Analisi;
  recarrega: () => Promise<void>;
  setAvis: (avis: Avis) => void;
}) {
  const [estat, setEstat] = useState<EstatCriteris>({ tipus: "repos" });
  const resum = resumCanvis(analisi);
  if (!resum.utils && estat.tipus === "repos") return null;
  const frase = fraseCanvis(resum);

  async function aplica() {
    const ok = window.confirm(
      `S'aplicaran els criteris automàtics: ${frase}.\n\n` +
        (resum.perRevisar ? `${n(resum.perRevisar)} notícies continuaran per revisar.\n\n` : "") +
        "Les notícies que ja heu revisat o descartat a mà no es tocaran.",
    );
    if (!ok) return;

    setEstat({ tipus: "aplicant", fets: 0, total: analisi.canvis.length });
    try {
      const fet = await aplicaCriteris(analisi, (fets, total) => setEstat({ tipus: "aplicant", fets, total }));
      await recarrega();
      setAvis({ text: `Fet: ${fraseCanvis(fet, "fet")}.`, tipus: "ok" });
    } catch (error) {
      console.error(error);
      await recarrega().catch(() => undefined);
      setAvis({ text: "S'ha aturat a mig camí. Torna a prémer el botó per acabar.", tipus: "error" });
    }
    setEstat({ tipus: "repos" });
  }

  if (estat.tipus === "aplicant") {
    const percent = Math.round((estat.fets / Math.max(estat.total, 1)) * 100);
    return (
      <div className="banda informativa" aria-live="polite">
        <div className="creix">
          <b>Aplicant els criteris automàtics… {n(estat.fets)} de {n(estat.total)}</b>
          <div className="barra">
            <i style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="banda informativa">
      <div>
        <b>Hi ha {n(resum.utils)} notícies a les quals es poden aplicar els criteris automàtics.</b>
        <p>Si els apliques, {frase}.</p>
      </div>
      <button className="boto primari" onClick={aplica}>
        Aplicar els criteris
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function LlistaReculls({
  impacts,
  reculls,
  obreArxiu,
  eliminaRecull,
}: {
  impacts: Impact[];
  reculls: PressRecull[];
  obreArxiu: (filtre?: Partial<FiltreArxiu>) => void;
  eliminaRecull: (recull: PressRecull) => Promise<void>;
}) {
  const [eliminant, setEliminant] = useState<string | null>(null);

  const comptes = new Map<string, { noticies: number; perRevisar: number }>();
  for (const impact of impacts) {
    if (!impact.recullId || esSistema(impact)) continue;
    const c = comptes.get(impact.recullId) ?? { noticies: 0, perRevisar: 0 };
    if (impact.status !== "arxivat") c.noticies++;
    if (impact.status === "pendent") c.perRevisar++;
    comptes.set(impact.recullId, c);
  }

  return (
    <div className="seccio">
      <h2>Reculls importats</h2>
      {reculls.length === 0 ? (
        <p className="buit">Encara no hi ha cap recull. Puja’n el primer a dalt.</p>
      ) : (
        agrupaPerMes(reculls).map((grup) => (
          <div key={grup.mes} className="grupMes">
            <h3 className="titolMes">{grup.mes}</h3>
            <ul className="llistaReculls">
              {grup.reculls.map((recull) => {
                const c = comptes.get(recull.id) ?? { noticies: 0, perRevisar: 0 };
                const calendari = calendariRecull(recull);
                return (
                  <li key={recull.id}>
                    <div className="capRecull">
                      <div className={calendari ? "calendari" : "calendari senseData"} aria-hidden="true">
                        <span className="calMes">{calendari?.mes ?? "PDF"}</span>
                        <span className="calDies">{calendari?.dies ?? "?"}</span>
                      </div>
                      <div className="infoRecull" title={netejaTitolRecull(recull.title)}>
                        <b>{nomRecull(recull)}</b>
                        <span>
                          {n(c.noticies)} notícies
                          {c.perRevisar > 0 && <em> · {n(c.perRevisar)} per revisar</em>}
                          {recull.createdAt && <> · importat el {new Date(recull.createdAt).toLocaleDateString("ca-ES")}</>}
                        </span>
                      </div>
                    </div>
                    <div className="accionsRecull">
                      <button className="boto petit" onClick={() => obreArxiu({ recull: recull.id })}>
                        Veure notícies
                      </button>
                      {recull.pdfFileUrl && (
                        <a className="boto petit" href={recull.pdfFileUrl} target="_blank" rel="noreferrer">
                          PDF ↗
                        </a>
                      )}
                      <button
                        className="boto petit textPerill"
                        disabled={eliminant === recull.id}
                        onClick={async () => {
                          const ok = window.confirm(
                            `Vols eliminar el recull «${netejaTitolRecull(recull.title)}»?\n\n` +
                              "S'esborraran el PDF i totes les seves notícies, també les revisades. No es pot desfer.",
                          );
                          if (!ok) return;
                          setEliminant(recull.id);
                          await eliminaRecull(recull);
                          setEliminant(null);
                        }}
                      >
                        {eliminant === recull.id ? "Eliminant…" : "Eliminar"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </div>
  );
}
