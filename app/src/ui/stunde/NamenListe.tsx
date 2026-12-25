import { Fragment } from 'react';

/**
 * Names in a row inside a sentence. Each stands in its own <bdi>: without it two neighbouring right-to-left names
 * (Arabic, Hebrew) and the arrow or comma between them form one right-to-left run, so the second is shown first.
 */
export function NamenListe({ namen, trenner = ', ' }: { namen: readonly string[]; trenner?: string }) {
  return (
    <>
      {namen.map((name, i) => (
        <Fragment key={i}>
          {i > 0 && trenner}
          <bdi>{name}</bdi>
        </Fragment>
      ))}
    </>
  );
}
