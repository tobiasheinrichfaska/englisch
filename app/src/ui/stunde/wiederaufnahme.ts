// React side of wiederaufnahme: the context and its hook. The class itself lives in io/wiederaufnahme.ts
// (the React-free part); its names are re-exported so imports stay stable.
import { createContext, useContext } from 'react';
import type { WiederApi } from '../../io/wiederaufnahme';

export {
  EREIGNIS_MIN_MS,
  FREMDER_CODE,
  GEHALTEN_MS,
  Wiederaufnahme,
  kommtZurueck,
  streuen,
  type Verbund,
  type WiederApi,
  type WiederZustand,
} from '../../io/wiederaufnahme';

export const WiederKontext = createContext<WiederApi | null>(null);

export function useWiederaufnahme(): WiederApi {
  const api = useContext(WiederKontext);
  if (!api) throw new Error('useWiederaufnahme außerhalb von StundeAnbieter');
  return api;
}
