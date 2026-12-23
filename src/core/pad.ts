/** A number of a list as it is written on the page: 1 -> "01". */
export const pad = (n: number): string => String(n).padStart(2, '0');
