/**
 * CRITERIS DE CLASSIFICACIÓ AUTOMÀTICA
 *
 * Aquest fitxer recull totes les regles que fa servir l'eina per classificar
 * les notícies dels reculls sense intervenció humana. Si una notícia no es pot
 * classificar amb seguretat, queda "Per revisar" amb el motiu.
 *
 * Per canviar un criteri (afegir una campanya, una paraula clau, un mitjà...)
 * només cal editar les llistes d'aquest fitxer.
 */

export type Campanya = {
  nom: string;
  descripcio: string;
  /** Paraules o expressions (sense accents, en minúscules). Es busquen com a paraula sencera. */
  paraules: string[];
};

/**
 * Campanyes. Si una notícia en conté paraules clau de més d'una, guanya la que
 * en té més (les del titular compten el triple). Si no en conté cap però parla
 * de la Capitalitat, es classifica com a "Capitalitat general".
 */
export const CAMPANYES: Campanya[] = [
  {
    nom: "Congrés UIA",
    descripcio: "Congrés Mundial d'Arquitectes UIA 2026",
    paraules: [
      "uia",
      "congres mundial d'arquitectes",
      "congres mundial de l'arquitectura",
      "congreso mundial de arquitectos",
      "congreso mundial de arquitectura",
      "world congress of architects",
    ],
  },
  {
    nom: "Any Gaudí / Capitalitat",
    descripcio: "Centenari de Gaudí i Sagrada Família",
    paraules: ["gaudi", "sagrada familia", "any gaudi", "ano gaudi"],
  },
  {
    nom: "Maqueta de Barcelona",
    descripcio: "La gran maqueta de la ciutat",
    paraules: ["maqueta", "maquetes", "maquetas"],
  },
  {
    nom: "Llum BCN",
    descripcio: "Festival Llum BCN",
    paraules: ["llum bcn", "llumbcn"],
  },
  {
    nom: "ISE",
    descripcio: "Integrated Systems Europe",
    paraules: ["ise", "integrated systems europe", "ise 2026"],
  },
  {
    nom: "Open House / Barris",
    descripcio: "Open House i activitats als barris",
    paraules: ["open house", "48h open house", "open barri", "open barris"],
  },
  {
    nom: "Voluntariat",
    descripcio: "Programa de voluntariat",
    paraules: ["voluntaris", "voluntariat", "voluntarios", "voluntariado"],
  },
  {
    nom: "Vogue / projecció internacional",
    descripcio: "Vogue i projecció internacional",
    paraules: ["vogue"],
  },
];

export const CAMPANYA_GENERAL = "Capitalitat general";
export const SENSE_CAMPANYA = "Sense campanya";

/**
 * Expressions que indiquen que la notícia parla de la Capitalitat.
 * Serveixen per decidir la importància (si surten al titular, la notícia és més important).
 * Com que de les notícies online el recull només inclou les primeres línies, que no
 * hi surtin no vol dir que la notícia no en parli: en aquest cas es classifica com a
 * "Capitalitat general" amb importància baixa.
 */
export const PARAULES_CAPITALITAT = [
  "capital mundial de l'arquitectura",
  "capital mundial de la arquitectura",
  "capital mundial",
  "world capital of architecture",
  "capitale mondiale",
  "capitale mondiale de l'architecture",
  "capitale mondiale dell'architettura",
  "hauptstadt der architektur",
  "weltkulturhauptstadt der architektur",
  "capitalitat",
  "capitalidad",
  "barcelona 2026",
  "bcn 2026",
  "arquitectura 2026",
  "unesco-uia",
];

/**
 * Si una notícia no conté cap d'aquestes arrels (ni la Capitalitat ni cap campanya),
 * queda per revisar perquè potser no és rellevant.
 */
export const PARAULES_CONTEXT = [
  "arquitect",
  "architect",
  "architett",
  "barcelona",
  "bcn",
  "urbanis",
  "urbanit",
  "disseny",
  "diseno",
  "racionalis",
  "modernis",
  "patrimoni",
];

/** Si el text d'una notícia té menys caràcters que això, es demana revisar-la. */
export const TEXT_MINIM = 120;

/**
 * Mitjans que es consideren TV o Ràdio encara que apareguin a la secció Online
 * (es comprova al nom del mitjà i al domini de la URL).
 */
export const MITJANS_TV = [
  "3cat",
  "tv3",
  "betevé",
  "beteve",
  "rtve",
  "europapress.tv",
  "plastico.tv",
  "tvsantcugat",
  "la 2",
  "la sexta",
  "antena 3",
  "telecinco",
  "cuatro",
  "8tv",
];

export const MITJANS_RADIO = [
  "rac1",
  "rac 1",
  "catalunya ràdio",
  "catalunya radio",
  "nuevaradio",
  "capitalradio",
  "cadena ser",
  "cadenaser",
  "cope",
  "onda cero",
  "ondacero",
  "ràdio",
];

/**
 * Noms unificats de mitjans. Si el nom detectat o el domini conté la clau,
 * es fa servir el nom de la dreta. Serveix perquè els informes no separin
 * "lavanguardia.com" i "La Vanguardia (Ed. Català)".
 */
export const MITJANS_ALIES: [string, string][] = [
  ["lavanguardia", "La Vanguardia"],
  ["la vanguardia", "La Vanguardia"],
  ["elperiodico", "El Periódico"],
  ["el periodico", "El Periódico"],
  ["elpais", "El País"],
  ["el pais", "El País"],
  ["elmundo", "El Mundo"],
  ["el mundo", "El Mundo"],
  ["ara.cat", "Ara"],
  ["elnacional", "El Nacional"],
  ["el nacional", "El Nacional"],
  ["naciodigital", "Nació Digital"],
  ["elpuntavui", "El Punt Avui"],
  ["el punt avui", "El Punt Avui"],
  ["europapress", "Europa Press"],
  ["europa press", "Europa Press"],
  ["3cat", "3Cat"],
  ["tv3", "3Cat"],
  ["beteve", "Betevé"],
  ["betevé", "Betevé"],
  ["rac1", "RAC1"],
  ["rac 1", "RAC1"],
  ["cadenaser", "Cadena SER"],
  ["cadena ser", "Cadena SER"],
  ["larazon", "La Razón"],
  ["la razon", "La Razón"],
  ["la razón", "La Razón"],
  ["abc.es", "ABC"],
  ["expansion", "Expansión"],
  ["expansión", "Expansión"],
  ["regio7", "Regió7"],
  ["diaridegirona", "Diari de Girona"],
  ["diari de girona", "Diari de Girona"],
  ["metropoliabierta", "Metrópoli Abierta"],
  ["thenewbarcelonapost", "The New Barcelona Post"],
  ["timeout", "Time Out"],
  ["time out", "Time Out"],
  ["nuvol", "Núvol"],
  ["núvol", "Núvol"],
  ["ajuntament.barcelona.cat", "Ajuntament de Barcelona"],
  ["laciutat.cat", "La Ciutat"],
  ["la ciutat diari", "La Ciutat"],
  ["vogue", "Vogue"],
  ["idealista", "Idealista"],
  ["catalunyapress", "Catalunya Press"],
  ["vilaweb", "VilaWeb"],
  ["eldiario.es", "elDiario.es"],
  ["publico.es", "Público"],
  ["lavozdebarcelona", "La Voz de Barcelona"],
  ["elespanol", "El Español"],
  ["elconfidencial", "El Confidencial"],
  ["20minutos", "20minutos"],
];

/**
 * Abast del mitjà segons les dades del recull.
 *  - Online: audiència mensual (GFK) o audiència mitjana diària (AMD) en el format antic.
 *  - Premsa: lectors (Num. Lec / OTS).
 *  - Ràdio i TV: OTS (oients o espectadors).
 * Si no hi ha dades, l'abast es considera "mitjà".
 */
export const ABAST = {
  online: { gran: 1_000_000, mitja: 50_000 },
  onlineAntic: { gran: 500_000, mitja: 50_000 },
  premsa: { gran: 200_000, mitja: 40_000 },
  emissio: { gran: 100_000, mitja: 20_000 },
};

/**
 * Importància = protagonisme de la Capitalitat × abast del mitjà.
 *
 *                       Abast gran   Abast mitjà   Abast petit
 *  Al titular           Alta         Alta          Mitjana
 *  Només al text        Mitjana      Mitjana       Baixa
 *  No s'esmenta         Baixa        Baixa         Baixa
 */
export const IMPORTANCIA: Record<"titular" | "text" | "cap", Record<"gran" | "mitja" | "petit", "alta" | "mitjana" | "baixa">> = {
  titular: { gran: "alta", mitja: "alta", petit: "mitjana" },
  text: { gran: "mitjana", mitja: "mitjana", petit: "baixa" },
  cap: { gran: "baixa", mitja: "baixa", petit: "baixa" },
};

/**
 * Territori del mitjà.
 *  - Premsa: segons la zona de difusió que indica el recull.
 *  - Online: mitjans de Barcelona, dominis .cat i mitjans catalans coneguts → Catalunya;
 *    dominis d'altres països → Internacional; la resta → Estatal.
 */
export const MITJANS_BARCELONA = [
  "beteve",
  "betevé",
  "barcelona.cat",
  "laciutat.cat",
  "metropoliabierta",
  "bcnmes",
  "totbarcelona",
  "thenewbarcelonapost",
  "timeout.cat",
  "timeout.es/barcelona",
  "lavozdebarcelona",
  "barcelonaactiva",
];

export const MITJANS_CATALANS = [
  "lavanguardia",
  "la vanguardia",
  "elperiodico",
  "el periodico",
  "ara.cat",
  "elnacional",
  "naciodigital",
  "elpuntavui",
  "vilaweb",
  "regio7",
  "diaridegirona",
  "segre",
  "diaridetarragona",
  "3cat",
  "tv3",
  "rac1",
  "catalunya radio",
  "catalunya ràdio",
  "nuvol",
  "catalunyapress",
  "elmon",
  "eltemps",
  "el9nou",
  "el 9 nou",
];

export const TERRITORIS = ["Barcelona", "Catalunya", "Estatal", "Internacional"] as const;

/* ------------------------------------------------------------------ */
/* Motius per descartar una notícia a mà                              */
/* ------------------------------------------------------------------ */

/** Opcions que surten en descartar una notícia (també s'hi pot escriure un altre motiu). */
export const MOTIUS_DESCART = [
  "Repetida",
  "No parla de la Capitalitat",
  "Publicitat, agenda o programació",
  "No es pot llegir",
];

/* ------------------------------------------------------------------ */
/* TV i ràdio: audiència i valor estàndard                            */
/* ------------------------------------------------------------------ */

/**
 * Xifres de referència per als impactes de TV i ràdio que es busquen a mà (i que per tant no porten
 * audiència ni valor). Quan una notícia coincideix amb un estàndard:
 *  - l'audiència és la del programa o la cadena;
 *  - el valor és el temps d'emissió × el valor per minut. El temps es llegeix del minutatge de la
 *    pàgina ("Del minut 26:20 al 27:10", "De l'01:45 al 06:30"). Si no n'hi ha, es fa servir
 *    `valorSenseMinutatge`.
 * Les xifres només s'afegeixen si la notícia no en té: mai se substitueixen les que ja hi ha.
 * L'ordre importa: es fa servir el primer que coincideix, per això els programes van abans que les cadenes.
 */
export type EstandardEmissio = {
  nom: string;
  tipus: "TV" | "RADIO";
  /** Paraules que el reconeixen al nom del mitjà, al programa, al titular o a l'enllaç. */
  paraules: string[];
  /** Persones que el veuen o l'escolten. */
  audiencia?: number;
  /** Euros per minut d'emissió. */
  valorPerMinut?: number;
  /** Euros quan la pàgina no diu quanta estona dura la notícia. */
  valorSenseMinutatge?: number;
};

export const ESTANDARDS_EMISSIO: EstandardEmissio[] = [
  // Programes de televisió
  { nom: "Telenotícies (TV3)", tipus: "TV", paraules: ["telenoticies"] },
  { nom: "Betevé Notícies", tipus: "TV", paraules: ["btv noticies", "beteve noticies"] },
  { nom: "Bon dia Barcelona (Betevé)", tipus: "TV", paraules: ["bon dia barcelona"] },
  { nom: "Via 15 (La Xarxa / Betevé)", tipus: "TV", paraules: ["via 15"] },
  { nom: "L'Informatiu (La 1)", tipus: "TV", paraules: ["linformatiu", "l'informatiu"] },
  { nom: "Punts de vista (La 2)", tipus: "TV", paraules: ["punts de vista"] },

  // Programes i cadenes de ràdio
  { nom: "El matí de Ràdio 4", tipus: "RADIO", paraules: ["mati de radio 4"] },
  { nom: "Ràdio 4 (altres programes)", tipus: "RADIO", paraules: ["radio 4"] },
  { nom: "Catalunya Ràdio", tipus: "RADIO", paraules: ["catalunya radio"] },
  { nom: "RAC1", tipus: "RADIO", paraules: ["rac1", "rac 1"] },
  { nom: "Cadena SER", tipus: "RADIO", paraules: ["cadena ser", "cadenaser"] },
  { nom: "Onda Cero", tipus: "RADIO", paraules: ["onda cero", "ondacero"] },
  { nom: "Ràdio Nacional d'Espanya", tipus: "RADIO", paraules: ["radio nacional", "rne"] },
  { nom: "Ràdio Sant Boi", tipus: "RADIO", paraules: ["radio sant boi"] },

  // Cadenes de televisió (altres programes)
  { nom: "TV3 / 3Cat (altres programes)", tipus: "TV", paraules: ["tv3", "3cat", "3catinfo"] },
  { nom: "Betevé (altres programes)", tipus: "TV", paraules: ["beteve", "btv"] },
  { nom: "La Xarxa", tipus: "TV", paraules: ["la xarxa"] },
  { nom: "RTVE (La 1, La 2...)", tipus: "TV", paraules: ["la 1", "la 2", "rtve"] },
];
