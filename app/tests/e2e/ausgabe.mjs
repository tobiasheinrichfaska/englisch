// Output of the browser checks. On a pipe (the GitHub runner) Node writes stdout asynchronously: what does not
// fit into the pipe (64 KiB) waits in the process, and process.exit drops it. The WebKit log of the CI stopped
// mid-line after exactly 65 536 bytes, so the failed checks and the summary never showed. Hence: wait until
// stdout has taken the text, then exit.

/** Writes the text (plus a line break) and resolves once stdout has handed it on. */
export function ausgeben(text) {
  return new Promise((fertig, fehler) => {
    process.stdout.write(`${text}\n`, (e) => (e ? fehler(e) : fertig()));
  });
}

/** The failed lines again at the end, so a long log shows them without scrolling. */
export function zusammenfassung(zeilen) {
  const falsch = zeilen.filter((z) => z.startsWith('✗'));
  if (falsch.length === 0) return 'ALLE PRÜFUNGEN BESTANDEN';
  return `${falsch.length} PRÜFUNG(EN) FEHLGESCHLAGEN:\n${falsch.join('\n')}`;
}

/** Ends the process with the code once everything written before has left stdout and stderr. */
export async function beenden(code) {
  await new Promise((fertig) => process.stdout.write('', () => fertig()));
  await new Promise((fertig) => process.stderr.write('', () => fertig()));
  process.exit(code);
}
