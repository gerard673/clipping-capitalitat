import type { PressRecull } from "@/lib/model";
import { agrupaPerMes, nomsReculls } from "@/lib/periode";

/** Opcions d'un desplegable de reculls, agrupades per mes i ordenades per data. */
export default function OpcionsReculls({
  reculls,
  sufix,
}: {
  reculls: PressRecull[];
  sufix?: (recull: PressRecull) => string;
}) {
  const noms = nomsReculls(reculls);
  return (
    <>
      {agrupaPerMes(reculls).map((grup) => (
        <optgroup key={grup.mes} label={grup.mes}>
          {grup.reculls.map((recull) => (
            <option key={recull.id} value={recull.id}>
              {`${noms.get(recull.id)}${sufix ? sufix(recull) : ""}`}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
