/** Scroll behaviour for programmatic scrolling: no animation when the person asked for less motion. */
export function scrollVerhalten(wenigBewegung: boolean): 'auto' | 'smooth' {
  return wenigBewegung ? 'auto' : 'smooth';
}
