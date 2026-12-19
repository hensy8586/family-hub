// Feature removal checks our fallbacks. This does not emulate the Safari engine.
export function withoutNewApis() {
  for (const [target, names] of [
    [window, ['structuredClone', 'HTMLDialogElement']],
    [Crypto.prototype, ['randomUUID']],
    [Object, ['hasOwn', 'groupBy']],
    [Array.prototype, ['at', 'toSorted', 'findLast', 'findLastIndex']],
    [Promise, ['withResolvers']],
    [AbortSignal, ['timeout', 'any']],
  ] as const)
    for (const name of names) Reflect.deleteProperty(target, name)
}
