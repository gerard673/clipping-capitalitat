"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteRecullFromSupabase,
  fetchImpactsFromSupabase,
  fetchRecullsFromSupabase,
  mergeImpactWithNextPageInSupabase,
  updateImpactInSupabase,
} from "@/lib/clippingDb";
import { analitza } from "@/lib/automatic";
import type { Impact, PressRecull } from "@/lib/model";
import Inici from "./Inici";
import Revisio from "./Revisio";
import Arxiu from "./Arxiu";
import Informe from "./Informe";
import Criteris from "./Criteris";

/** Filtres amb què s'obre l'arxiu des d'una altra pantalla. */
export type FiltreArxiu = { recull: string; xifres: "" | "falten" };

export type Vista = "inici" | "revisio" | "arxiu" | "informe" | "criteris";

export type Avis = { text: string; tipus: "ok" | "error" };

export default function App() {
  const [vista, setVista] = useState<Vista>("inici");
  const [impacts, setImpacts] = useState<Impact[]>([]);
  const [reculls, setReculls] = useState<PressRecull[]>([]);
  const [carregant, setCarregant] = useState(true);
  const [errorCarrega, setErrorCarrega] = useState<string | null>(null);
  const [avis, setAvis] = useState<Avis | null>(null);
  const [filtreArxiu, setFiltreArxiu] = useState<FiltreArxiu>({ recull: "", xifres: "" });

  const analisi = useMemo(() => analitza(impacts, reculls), [impacts, reculls]);
  const perRevisar = useMemo(() => impacts.filter((i) => i.status === "pendent").length, [impacts]);

  const recarrega = useCallback(async () => {
    const [nousImpactes, nousReculls] = await Promise.all([fetchImpactsFromSupabase(), fetchRecullsFromSupabase()]);
    setImpacts(nousImpactes);
    setReculls(nousReculls);
  }, []);

  useEffect(() => {
    let cancel = false;
    Promise.all([fetchImpactsFromSupabase(), fetchRecullsFromSupabase()])
      .then(([nousImpactes, nousReculls]) => {
        if (cancel) return;
        setImpacts(nousImpactes);
        setReculls(nousReculls);
      })
      .catch((error) => {
        console.error(error);
        if (!cancel) setErrorCarrega("No s'han pogut carregar les dades. Torna-ho a provar d'aquí a una estona.");
      })
      .finally(() => {
        if (!cancel) setCarregant(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!avis) return;
    const temps = window.setTimeout(() => setAvis(null), 5000);
    return () => window.clearTimeout(temps);
  }, [avis]);

  const desa = useCallback(async (id: string, fields: Partial<Impact>) => {
    setImpacts((actuals) => actuals.map((impact) => (impact.id === id ? { ...impact, ...fields } : impact)));
    try {
      await updateImpactInSupabase(id, fields);
    } catch (error) {
      console.error(error);
      setAvis({ text: "No s'ha pogut desar el canvi. Torna-ho a provar.", tipus: "error" });
    }
  }, []);

  const unirAmbAnterior = useCallback(
    async (impact: Impact, paginaPrincipal: number) => {
      const principal = impacts.find(
        (i) =>
          i.recullId === impact.recullId &&
          i.pdfPageStart <= paginaPrincipal &&
          (i.pdfPageEnd ?? i.pdfPageStart) >= paginaPrincipal,
      );
      if (!principal) {
        setAvis({ text: `No s'ha trobat la notícia de la pàgina ${paginaPrincipal}.`, tipus: "error" });
        return;
      }
      try {
        // S'uneixen totes les notícies que hi ha entre la principal i aquesta (inclosa).
        const finalPrincipal = principal.pdfPageEnd ?? principal.pdfPageStart;
        const entremig = impacts.filter(
          (i) =>
            i.recullId === impact.recullId &&
            i.pdfPageStart > finalPrincipal &&
            i.pdfPageStart <= impact.pdfPageStart,
        ).length;
        for (let n = 0; n < entremig; n++) {
          await mergeImpactWithNextPageInSupabase(principal.id);
        }
        await recarrega();
        setAvis({ text: `Pàgines unides a la notícia de la pàgina ${principal.pdfPageStart}.`, tipus: "ok" });
      } catch (error) {
        console.error(error);
        setAvis({ text: error instanceof Error ? error.message : "No s'han pogut unir les pàgines.", tipus: "error" });
        await recarrega();
      }
    },
    [impacts, recarrega],
  );

  const eliminaRecull = useCallback(
    async (recull: PressRecull) => {
      try {
        await deleteRecullFromSupabase(recull.id);
        await recarrega();
        setAvis({ text: "Recull eliminat.", tipus: "ok" });
      } catch (error) {
        console.error(error);
        setAvis({ text: "No s'ha pogut eliminar el recull.", tipus: "error" });
      }
    },
    [recarrega],
  );

  const obreArxiu = useCallback((filtre: Partial<FiltreArxiu> = {}) => {
    setFiltreArxiu({ recull: "", xifres: "", ...filtre });
    setVista("arxiu");
    window.scrollTo({ top: 0 });
  }, []);

  const canviaVista = useCallback((nova: Vista) => {
    setVista(nova);
    window.scrollTo({ top: 0 });
  }, []);

  const menu: { id: Vista; label: string; comptador?: number }[] = [
    { id: "inici", label: "Inici" },
    { id: "revisio", label: "Per revisar", comptador: perRevisar },
    { id: "arxiu", label: "Arxiu" },
    { id: "informe", label: "Informe" },
    { id: "criteris", label: "Com es classifica" },
  ];

  return (
    <div className="app">
      <header className="capcalera">
        <div className="capcaleraInterior">
          <button className="marca" onClick={() => canviaVista("inici")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-capcalera.png" alt="Barcelona 2026 Capital Mundial de l'Arquitectura" />
            <span>Recull de premsa</span>
          </button>

          <nav className="menu" aria-label="Seccions">
            {menu.map((item) => (
              <button
                key={item.id}
                className={vista === item.id ? "actiu" : ""}
                aria-current={vista === item.id ? "page" : undefined}
                onClick={() => canviaVista(item.id)}
              >
                {item.label}
                {item.comptador ? <span className="comptador">{item.comptador}</span> : null}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="contingut">
        {carregant ? (
          <div className="estatBuit">
            <div className="spinner" aria-hidden />
            <p>Carregant els reculls…</p>
          </div>
        ) : errorCarrega ? (
          <div className="estatBuit">
            <h1>Alguna cosa no ha funcionat</h1>
            <p>{errorCarrega}</p>
            <button className="boto primari" onClick={() => window.location.reload()}>
              Tornar a carregar
            </button>
          </div>
        ) : vista === "inici" ? (
          <Inici
            impacts={impacts}
            reculls={reculls}
            analisi={analisi}
            recarrega={recarrega}
            setAvis={setAvis}
            anarA={canviaVista}
            obreArxiu={obreArxiu}
            eliminaRecull={eliminaRecull}
          />
        ) : vista === "revisio" ? (
          <Revisio
            impacts={impacts}
            reculls={reculls}
            analisi={analisi}
            desa={desa}
            unirAmbAnterior={unirAmbAnterior}
            anarA={canviaVista}
          />
        ) : vista === "arxiu" ? (
          <Arxiu
            key={`${filtreArxiu.recull}|${filtreArxiu.xifres}`}
            impacts={impacts}
            reculls={reculls}
            analisi={analisi}
            desa={desa}
            filtreInicial={filtreArxiu}
          />
        ) : vista === "informe" ? (
          <Informe impacts={impacts} reculls={reculls} anarA={canviaVista} />
        ) : (
          <Criteris />
        )}
      </main>

      {avis && (
        <div className={`avis ${avis.tipus}`} role="status">
          {avis.text}
          <button aria-label="Tancar" onClick={() => setAvis(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
