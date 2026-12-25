/** For layers that can stand still: tells whether any of the numbers a layer is drawn from has changed since the last call. */
export function createWatch(): (values: number[]) => boolean {
  let last: number[] = [];
  return (values) => {
    const same = values.length === last.length && values.every((v, i) => v === last[i]);
    last = values;
    return !same;
  };
}
