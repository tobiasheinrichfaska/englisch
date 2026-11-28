// One lesson across several devices. The host — the teacher's
// device, always the first of `geraete` — holds this state and sends all of it after every change; the other
// devices only send requests (nachrichten.ts). The teacher's device only steers — no
// child sits at it. It is the one record of who sits where: a device brings the names stored on it, the
// host takes them over or changes them, and the device stores exactly the names the host gives it (no
// second list of who sits there). The host gives a task to chosen children — whole devices or single
// children: only their devices show it, until it is done; the other devices work on as normal.
//
// Reading goes round, one reader per card, and alternates between the devices:
// Mia (iPad 1), Tom (iPad 2), Lea (iPad 1), Ben (iPad 2) … The order is fixed
// when the task starts (`reihe`); a child taken out of the lesson drops out of it, a child moved to another
// device reads there.
//
// Several tasks run side by side, for several groups in parallel — each
// device takes part in one at most; the teacher changes a task's order from the next card on and gives
// single cards to another child (`vergeben`); and a task may run as „Schnappen“: the children see what comes
// and grab a text („Ich lese!“) — who read in this round waits until everyone had one, the last one gets the
// card by itself, so that nobody is left out.
export * from './typen';
export * from './abfragen';
export * from './aenderung';
export * from './geraete';
export * from './aufgaben';
export { MAX_TEILNEHMER } from '../uebungen/runde';
