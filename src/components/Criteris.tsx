import {
  ABAST,
  CAMPANYA_GENERAL,
  CAMPANYES,
  IMPORTANCIA,
  MITJANS_RADIO,
  MITJANS_TV,
  PARAULES_CAPITALITAT,
} from "@/lib/criteris";

const n = (value: number) => value.toLocaleString("ca-ES");
const imp = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export default function Criteris() {
  return (
    <section className="pantalla criteris">
      <div className="capPantalla">
        <div>
          <h1>Com es classifica</h1>
          <p className="entradeta">
            Quan puges un recull, l’eina llegeix cada pàgina i aplica aquests criteris. El que pot decidir amb
            seguretat ho classifica sol; el que no, ho deixa a «Per revisar» amb el motiu.
          </p>
        </div>
      </div>

      <div className="graellaCriteris">
        <article className="targeta">
          <h2>Tipus de notícia</h2>
          <p>
            Es fa servir la secció del recull on apareix la pàgina: <b>Premsa</b>, <b>Online</b>, <b>TV</b> o{" "}
            <b>Ràdio</b>.
          </p>
          <ul>
            <li>
              La premsa mensual, bimestral, trimestral o semestral es classifica com a <b>Revista</b>.
            </li>
            <li>
              Les notícies web de televisions i ràdios es compten com a TV o Ràdio: {MITJANS_TV.slice(0, 6).join(", ")}
              … / {MITJANS_RADIO.slice(0, 6).join(", ")}…
            </li>
          </ul>
        </article>

        <article className="targeta">
          <h2>Mitjà, titular, data i xifres</h2>
          <p>
            Es llegeixen de la capçalera de cada fitxa del recull: nom del mitjà, data, difusió, lectors, audiència i
            valor publicitari. Els noms s’unifiquen (per exemple, «lavanguardia.com» i «La Vanguardia (Ed. Català)»
            compten com a <b>La Vanguardia</b>).
          </p>
        </article>

        <article className="targeta">
          <h2>Articles de diverses pàgines</h2>
          <p>
            Si un article ocupa més d’una pàgina del PDF (el recull ho indica amb el mateix codi de document o la
            mateixa adreça web), les pàgines s’uneixen en una sola notícia.
          </p>
        </article>

        <article className="targeta">
          <h2>Notícies repetides</h2>
          <p>
            Si la mateixa notícia (mateixa adreça web o mateix codi) ja és en aquest recull o en un altre, es descarta
            automàticament perquè no es compti dues vegades. Es pot recuperar des de l’arxiu.
          </p>
          <p>
            Cada notícia descartada guarda el motiu: «Repetida» (amb el recull i la pàgina on hi ha l’altra còpia) o
            el que tria qui la descarta a mà. Es veu a l’arxiu i a l’Excel.
          </p>
        </article>

        <article className="targeta ampla">
          <h2>Campanya</h2>
          <p>
            Es busquen aquestes paraules al titular i al text (les del titular compten el triple). Guanya la campanya
            amb més coincidències. Si no en surt cap, la notícia va a <b>{CAMPANYA_GENERAL}</b>.
          </p>
          <table>
            <thead>
              <tr>
                <th>Campanya</th>
                <th>Paraules clau</th>
              </tr>
            </thead>
            <tbody>
              {CAMPANYES.map((c) => (
                <tr key={c.nom}>
                  <td>
                    <b>{c.nom}</b>
                    <small>{c.descripcio}</small>
                  </td>
                  <td>{c.paraules.join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>

        <article className="targeta ampla">
          <h2>Importància</h2>
          <p>
            Depèn de dues coses: si la Capitalitat surt <b>al titular</b>, <b>només al text</b> o gens, i de
            l’<b>abast del mitjà</b>.
          </p>
          <table className="taulaImportancia">
            <thead>
              <tr>
                <th></th>
                <th>Abast gran</th>
                <th>Abast mitjà</th>
                <th>Abast petit</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["titular", "Al titular"],
                  ["text", "Només al text"],
                  ["cap", "No s'hi veu"],
                ] as const
              ).map(([clau, etiqueta]) => (
                <tr key={clau}>
                  <th>{etiqueta}</th>
                  <td className={`imp-${IMPORTANCIA[clau].gran}`}>{imp(IMPORTANCIA[clau].gran)}</td>
                  <td className={`imp-${IMPORTANCIA[clau].mitja}`}>{imp(IMPORTANCIA[clau].mitja)}</td>
                  <td className={`imp-${IMPORTANCIA[clau].petit}`}>{imp(IMPORTANCIA[clau].petit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul>
            <li>
              <b>Abast gran:</b> online amb més de {n(ABAST.online.gran)} visitants al mes; premsa amb més de{" "}
              {n(ABAST.premsa.gran)} lectors; ràdio o TV amb més de {n(ABAST.emissio.gran)} oients.
            </li>
            <li>
              <b>Abast petit:</b> online amb menys de {n(ABAST.online.mitja)} visitants al mes; premsa amb menys de{" "}
              {n(ABAST.premsa.mitja)} lectors; ràdio o TV amb menys de {n(ABAST.emissio.mitja)} oients.
            </li>
            <li>Si el recull no en dona xifres, es considera abast mitjà.</li>
            <li>
              Expressions que compten com a «parla de la Capitalitat»: {PARAULES_CAPITALITAT.slice(0, 8).join(" · ")}… i
              totes les paraules clau de les campanyes.
            </li>
          </ul>
        </article>

        <article className="targeta ampla">
          <h2>Audiència i valor de la TV i la ràdio</h2>
          <p>
            Les notícies de TV i ràdio que busqueu a mà no porten audiència ni valor econòmic. Hi ha tres maneres
            d’afegir-los:
          </p>
          <ul>
            <li>
              <b>Estàndards per programa o cadena.</b> Si el programa (Telenotícies, Betevé Notícies, El matí de Ràdio
              4…) o la cadena té xifres de referència, l’audiència és la del programa i el valor és el temps d’emissió
              per un preu per minut. El temps es llegeix del minutatge de la pàgina («Del minut 26:20 al 27:10»). Si no
              n’hi ha, es fa servir un valor fix. Les xifres de referència són al fitxer{" "}
              <code>src/lib/criteris.ts</code>.
            </li>
            <li>
              <b>A la pàgina del PDF.</b> Si a la pàgina que feu a mà hi escriviu «Audiència: 120.000» i «Valor: 3.500
              €», l’eina les llegeix.
            </li>
            <li>
              <b>A mà a l’eina.</b> A la fitxa de cada notícia, o a l’arxiu amb el filtre «Hi falten xifres».
            </li>
          </ul>
          <p>Mai se substitueixen unes xifres que la notícia ja tingui.</p>
        </article>

        <article className="targeta ampla destacat">
          <h2>Quan queda «Per revisar»</h2>
          <ul>
            <li>No s’ha pogut llegir el nom del mitjà.</li>
            <li>No s’ha pogut saber si és premsa, online, TV o ràdio.</li>
            <li>El text de l’article és una imatge o no es pot llegir, i per tant no se’n sap el titular.</li>
            <li>
              El titular s’ha llegit malament del PDF: lletres soltes («m un d o»), paraules partides («Anto- ni»),
              columnes barrejades o una frase agafada a mitges.
            </li>
            <li>No parla de la Capitalitat, de Barcelona ni d’arquitectura: potser no és rellevant.</li>
            <li>És una pàgina sense capçalera que podria ser la continuació de l’article anterior.</li>
            <li>No s’ha reconegut el format de la pàgina.</li>
          </ul>
          <p className="nota">
            Vols canviar algun criteri (una campanya nova, una paraula clau, un llindar d’audiència)? Tots són al
            fitxer <code>src/lib/criteris.ts</code>.
          </p>
        </article>
      </div>
    </section>
  );
}
