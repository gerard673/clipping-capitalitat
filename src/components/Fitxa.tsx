"use client";

import { useState } from "react";
import { CAMPANYA_GENERAL, CAMPANYES, MOTIUS_DESCART, SENSE_CAMPANYA, TERRITORIS } from "@/lib/criteris";
import {
  IMPORTANCIES,
  TIPUS,
  campsXifres,
  etiquetaEstat,
  euros,
  llegeixNumero,
  numero,
  numeroPerEditar,
  type Impact,
} from "@/lib/model";

export const CAMPS_EDITABLES = [
  "mediaType",
  "mediaName",
  "title",
  "publishedAt",
  "campaign",
  "importance",
  "language",
  "territory",
  "url",
  "author",
  "notes",
  "ots",
  "ave",
  "audienceMonthly",
  "economicMonthly",
] as const;

export type Esborrany = Pick<Impact, (typeof CAMPS_EDITABLES)[number]>;

export function esborranyDe(impact: Impact): Esborrany {
  return {
    mediaType: impact.mediaType,
    mediaName: impact.mediaName === "Mitjà pendent" ? "" : impact.mediaName,
    title: impact.title,
    publishedAt: impact.publishedAt,
    campaign: impact.campaign,
    importance: impact.importance,
    language: impact.language,
    territory: impact.territory,
    url: impact.url ?? "",
    author: impact.author ?? "",
    notes: impact.notes,
    ots: impact.ots ?? undefined,
    ave: impact.ave ?? undefined,
    audienceMonthly: impact.audienceMonthly ?? undefined,
    economicMonthly: impact.economicMonthly ?? undefined,
  };
}

/** Retorna només els camps que han canviat. */
export function canvisDe(impact: Impact, esborrany: Esborrany) {
  const original = esborranyDe(impact);
  const canvis: Partial<Impact> = {};
  for (const camp of CAMPS_EDITABLES) {
    if (original[camp] !== esborrany[camp]) {
      (canvis as Record<string, unknown>)[camp] = esborrany[camp];
    }
  }
  return canvis;
}

export function useEsborrany(impact: Impact) {
  const [esborrany, setEsborrany] = useState<Esborrany>(() => esborranyDe(impact));
  const canvia = <K extends keyof Esborrany>(camp: K, valor: Esborrany[K]) =>
    setEsborrany((actual) => ({ ...actual, [camp]: valor }));
  return { esborrany, canvia };
}

const IDIOMES = ["Català", "Castellà", "Anglès", "Francès", "Italià", "Altres", "—"];

export function Editor({
  esborrany,
  canvia,
  impact,
  notaXifres,
}: {
  esborrany: Esborrany;
  canvia: <K extends keyof Esborrany>(camp: K, valor: Esborrany[K]) => void;
  impact: Impact;
  /** D'on surten l'audiència i el valor, si són estàndard. */
  notaXifres?: string;
}) {
  const campanyes = [...CAMPANYES.map((c) => c.nom), CAMPANYA_GENERAL, SENSE_CAMPANYA];
  if (esborrany.campaign && !campanyes.includes(esborrany.campaign)) campanyes.push(esborrany.campaign);
  const idiomes = IDIOMES.includes(esborrany.language) || !esborrany.language ? IDIOMES : [...IDIOMES, esborrany.language];
  const territoris: string[] = [...TERRITORIS, "—"];
  if (esborrany.territory && !territoris.includes(esborrany.territory)) territoris.push(esborrany.territory);

  return (
    <div className="editor">
      <fieldset className="camp">
        <legend>Tipus</legend>
        <div className="segmentat">
          {TIPUS.map((tipus) => (
            <button
              type="button"
              key={tipus.value}
              className={esborrany.mediaType === tipus.value ? "triat" : ""}
              aria-pressed={esborrany.mediaType === tipus.value}
              onClick={() => canvia("mediaType", tipus.value)}
            >
              {tipus.label}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="camp">
        <span>Mitjà</span>
        <input
          value={esborrany.mediaName}
          placeholder="Nom del diari, web, ràdio o televisió"
          onChange={(e) => canvia("mediaName", e.target.value)}
        />
      </label>

      <label className="camp">
        <span>Titular</span>
        <textarea rows={3} value={esborrany.title} onChange={(e) => canvia("title", e.target.value)} />
      </label>

      <div className="dosColumnes">
        <label className="camp">
          <span>Data</span>
          <input
            value={esborrany.publishedAt}
            placeholder="dd/mm/aaaa"
            onChange={(e) => canvia("publishedAt", e.target.value)}
          />
        </label>

        <label className="camp">
          <span>Campanya</span>
          <select value={esborrany.campaign} onChange={(e) => canvia("campaign", e.target.value)}>
            {campanyes.map((nom) => (
              <option key={nom} value={nom}>
                {nom}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="camp">
        <legend>Importància</legend>
        <div className="segmentat">
          {IMPORTANCIES.map((imp) => (
            <button
              type="button"
              key={imp.value}
              className={esborrany.importance === imp.value ? `triat imp-${imp.value}` : ""}
              aria-pressed={esborrany.importance === imp.value}
              onClick={() => canvia("importance", imp.value)}
            >
              {imp.label}
            </button>
          ))}
        </div>
      </fieldset>

      <Xifres esborrany={esborrany} canvia={canvia} impact={impact} nota={notaXifres} />

      <details className="mesDades">
        <summary>Més dades</summary>

        <div className="dosColumnes">
          <label className="camp">
            <span>Idioma</span>
            <select value={esborrany.language} onChange={(e) => canvia("language", e.target.value)}>
              {idiomes.map((idioma) => (
                <option key={idioma} value={idioma}>
                  {idioma}
                </option>
              ))}
            </select>
          </label>

          <label className="camp">
            <span>Territori</span>
            <select value={esborrany.territory} onChange={(e) => canvia("territory", e.target.value)}>
              {territoris.map((territori) => (
                <option key={territori} value={territori}>
                  {territori}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="camp">
          <span>Enllaç (URL)</span>
          <input value={esborrany.url} onChange={(e) => canvia("url", e.target.value)} />
        </label>

        <label className="camp">
          <span>Autor/a</span>
          <input value={esborrany.author} onChange={(e) => canvia("author", e.target.value)} />
        </label>

        <label className="camp">
          <span>Notes internes</span>
          <textarea rows={2} value={esborrany.notes} onChange={(e) => canvia("notes", e.target.value)} />
        </label>

        <Metriques impact={impact} />
      </details>
    </div>
  );
}

/** Audiència i valor econòmic: es poden escriure a mà (la TV i la ràdio buscades a mà no en porten). */
function Xifres({
  esborrany,
  canvia,
  impact,
  nota,
}: {
  esborrany: Esborrany;
  canvia: <K extends keyof Esborrany>(camp: K, valor: Esborrany[K]) => void;
  impact: Impact;
  nota?: string;
}) {
  const camps = campsXifres(esborrany.mediaType, impact);
  const buides = !esborrany[camps.audiencia] && !esborrany[camps.valor];
  const esEmissio = esborrany.mediaType === "TV" || esborrany.mediaType === "RADIO";

  return (
    <div className="xifresFitxa">
      <div className="dosColumnes">
        <CampNumero
          key={camps.audiencia}
          etiqueta={camps.etAudiencia}
          valor={esborrany[camps.audiencia]}
          onChange={(valor) => canvia(camps.audiencia, valor)}
        />
        <CampNumero
          key={camps.valor}
          etiqueta={camps.etValor}
          valor={esborrany[camps.valor]}
          onChange={(valor) => canvia(camps.valor, valor)}
        />
      </div>
      {nota && !buides && <p className="ajuda">{nota} Si les teniu exactes, canvieu-les.</p>}
      {nota && buides && <p className="ajuda">{nota} S’hi posaran quan apliqueu els criteris des de l’inici.</p>}
      {buides && esEmissio && !nota && (
        <p className="ajuda">
          Les notícies de TV i ràdio buscades a mà no porten audiència ni valor. Si els teniu, escriviu-los aquí i
          comptaran a l’informe.
        </p>
      )}
    </div>
  );
}

function CampNumero({
  etiqueta,
  valor,
  onChange,
}: {
  etiqueta: string;
  valor?: number;
  onChange: (valor: number | undefined) => void;
}) {
  const [text, setText] = useState(() => numeroPerEditar(valor));
  const invalid = text.trim() !== "" && llegeixNumero(text) === undefined;

  return (
    <label className="camp">
      <span>{etiqueta}</span>
      <input
        inputMode="decimal"
        value={text}
        placeholder="Sense dada"
        aria-invalid={invalid}
        onChange={(e) => {
          setText(e.target.value);
          onChange(llegeixNumero(e.target.value));
        }}
      />
      {invalid && <small className="errorCamp">Escriu només el número (per exemple, 120.000).</small>}
    </label>
  );
}

export function Metriques({ impact }: { impact: Impact }) {
  const files: [string, string][] = [
    ["Difusió", numero(impact.diffusion)],
    ["Lectors / audiència (OTS)", numero(impact.ots)],
    ["Audiència mensual", numero(impact.audienceMonthly)],
    ["Audiència diària (AMD)", numero(impact.amd ?? impact.audienceDaily)],
    ["Valor publicitari (AVE)", euros(impact.ave)],
    ["Valor online mensual", euros(impact.economicMonthly)],
    ["Secció", impact.section ?? "—"],
    ["Pàgina del diari", impact.pageNumber ?? "—"],
  ];
  const visibles = files.filter(([, valor]) => valor !== "—");
  if (!visibles.length) return null;

  return (
    <dl className="metriques">
      {visibles.map(([etiqueta, valor]) => (
        <div key={etiqueta}>
          <dt>{etiqueta}</dt>
          <dd>{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** URL de la imatge de cada pàgina del PDF que forma la notícia. */
export function imatgesDe(impact: Impact) {
  if (!impact.pageImage) return [];
  const final = impact.pdfPageEnd ?? impact.pdfPageStart;
  const urls = [impact.pageImage];
  const patro = /page-(\d{3})\.png/;
  if (final > impact.pdfPageStart && patro.test(impact.pageImage)) {
    for (let pagina = impact.pdfPageStart + 1; pagina <= Math.min(final, impact.pdfPageStart + 15); pagina++) {
      urls.push(impact.pageImage.replace(patro, `page-${String(pagina).padStart(3, "0")}.png`));
    }
  }
  return urls;
}

export function Pagines({ impact }: { impact: Impact }) {
  const imatges = imatgesDe(impact);

  if (!imatges.length) {
    return <div className="senseImatge">No hi ha imatge d’aquesta pàgina.</div>;
  }

  return (
    <div className="pagines">
      {imatges.map((url, index) => (
        <a key={url} href={url} target="_blank" rel="noreferrer" title="Obrir la pàgina en gran">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Pàgina ${impact.pdfPageStart + index} del recull`} loading="lazy" />
        </a>
      ))}
    </div>
  );
}

export function EtiquetaEstat({ status }: { status: string }) {
  return <span className={`etiqueta estat-${status}`}>{etiquetaEstat(status)}</span>;
}

export function textPagines(impact: Impact) {
  return impact.pdfPageEnd && impact.pdfPageEnd > impact.pdfPageStart
    ? `Pàgines ${impact.pdfPageStart}–${impact.pdfPageEnd}`
    : `Pàgina ${impact.pdfPageStart}`;
}

/** Motiu que es proposa en descartar una notícia, segons per què estava per revisar. */
export function motiuSuggerit(motius: string[]) {
  const text = motius.join(" ").toLowerCase();
  if (text.includes("repetida")) return "Repetida";
  if (text.includes("no parla de la capitalitat")) return "No parla de la Capitalitat";
  if (text.includes("no es pot llegir") || text.includes("no té text") || text.includes("és una imatge")) return "No es pot llegir";
  return undefined;
}

/** Tria del motiu en descartar una notícia. */
export function TriaMotiu({
  titol,
  boto = "Descartar",
  suggerit,
  onTria,
  onCancela,
}: {
  titol: string;
  boto?: string;
  suggerit?: string;
  onTria: (motiu: string) => void;
  onCancela?: () => void;
}) {
  const [altre, setAltre] = useState<string | null>(null);

  return (
    <div className="triaMotiu" role="group" aria-label={titol}>
      <div className="capTriaMotiu">
        <h3>{titol}</h3>
        {onCancela && (
          <button className="enllac" onClick={onCancela}>
            Cancel·lar
          </button>
        )}
      </div>
      <div className="opcionsMotiu">
        {MOTIUS_DESCART.map((motiu) => (
          <button key={motiu} className={motiu === suggerit ? "boto suggerit" : "boto"} onClick={() => onTria(motiu)}>
            {motiu}
          </button>
        ))}
        <button className={altre !== null ? "boto suggerit" : "boto"} onClick={() => setAltre(altre ?? "")}>
          Un altre motiu…
        </button>
      </div>
      {altre !== null && (
        <form
          className="altreMotiu"
          onSubmit={(e) => {
            e.preventDefault();
            if (altre.trim()) onTria(altre.trim());
          }}
        >
          <input
            autoFocus
            value={altre}
            maxLength={200}
            placeholder="Escriu el motiu"
            aria-label="Motiu"
            onChange={(e) => setAltre(e.target.value)}
          />
          <button className="boto perill" type="submit" disabled={!altre.trim()}>
            {boto}
          </button>
        </form>
      )}
    </div>
  );
}
