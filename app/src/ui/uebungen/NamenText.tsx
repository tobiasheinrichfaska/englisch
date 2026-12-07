import { Fragment } from 'react';
import type { NamenTeil } from '../../logic/uebungen/typen';

/** A name or label in parts: the English ones get lang="en" (a screen reader changes voice), the rest is German. */
export function NamenText({ teile, text }: { teile?: readonly NamenTeil[] | undefined; text: string }) {
  return (
    <>
      {(teile ?? [{ t: text }]).map((teil, i) =>
        teil.en ? (
          <span key={i} lang="en">
            {teil.t}
          </span>
        ) : (
          <Fragment key={i}>{teil.t}</Fragment>
        ),
      )}
    </>
  );
}
