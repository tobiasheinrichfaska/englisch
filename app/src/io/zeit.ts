/** A promise that gives up after `ms`: undefined instead of an answer (a refusal counts as no answer, too). */
export function hoechstens<T>(versprechen: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((fertig) => {
    const frist = setTimeout(() => fertig(undefined), ms);
    versprechen.then(
      (wert) => {
        clearTimeout(frist);
        fertig(wert);
      },
      () => {
        clearTimeout(frist);
        fertig(undefined);
      },
    );
  });
}
