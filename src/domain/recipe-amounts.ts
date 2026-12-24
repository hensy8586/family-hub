type Rational = { n: bigint; d: bigint }
type Amount = Rational | [Rational, Rational] | null

const vulgar: Record<string, [number, number]> = {
  '¼': [1, 4],
  '½': [1, 2],
  '¾': [3, 4],
  '⅐': [1, 7],
  '⅑': [1, 9],
  '⅒': [1, 10],
  '⅓': [1, 3],
  '⅔': [2, 3],
  '⅕': [1, 5],
  '⅖': [2, 5],
  '⅗': [3, 5],
  '⅘': [4, 5],
  '⅙': [1, 6],
  '⅚': [5, 6],
  '⅛': [1, 8],
  '⅜': [3, 8],
  '⅝': [5, 8],
  '⅞': [7, 8],
}
function exact(text: string): Rational | null {
  const value = text.trim().replaceAll('⁄', '/')
  const fraction = /^(?:(\d{1,8})\s+)?(\d{1,8})\s*\/\s*(\d{1,8})$/.exec(value)
  if (fraction) {
    const d = BigInt(fraction[3]!)
    if (d === 0n) throw new RangeError('A fraction needs a nonzero denominator.')
    return { n: BigInt(fraction[1] ?? 0) * d + BigInt(fraction[2]!), d }
  }
  const common = /^(\d{0,8})\s*([¼½¾⅐⅑⅒⅓⅔⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])$/.exec(value)
  if (common) {
    const pair = vulgar[common[2]!]
    if (pair) {
      const d = BigInt(pair[1])
      return { n: BigInt(common[1] || 0) * d + BigInt(pair[0]), d }
    }
  }
  const decimal = /^(\d{0,8})(?:\.(\d{1,8}))?$/.exec(value)
  if (!decimal || !value) return null
  const digits = decimal[2] ?? ''
  const d = 10n ** BigInt(digits.length)
  return { n: BigInt(decimal[1] || 0) * d + BigInt(digits || 0), d }
}
function amount(text: string): Amount {
  const range = text.split(/\s*[-–—～]\s*/)
  if (range.length === 2) {
    const start = exact(range[0]!),
      end = exact(range[1]!)
    if (start && end) {
      if (start.n * end.d > end.n * start.d)
        throw new RangeError('Enter the smaller quantity first.')
      return [start, end]
    }
  }
  return exact(text)
}
export function validAmount(text: string) {
  try {
    amount(text)
    return true
  } catch {
    return false
  }
}

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) {
    const rest = a % b
    a = b
    b = rest
  }
  return a
}
function practical(value: Rational, base: number, target: number) {
  const n = value.n * BigInt(target),
    d = value.d * BigInt(base)
  const whole = n / d,
    remainder = n % d
  if (remainder === 0n) return String(whole)
  const factor = gcd(remainder, d)
  const reduced = { n: remainder / factor, d: d / factor }
  const glyph = Object.keys(vulgar).find((ch) => {
    const pair = vulgar[ch]!
    return reduced.n === BigInt(pair[0]) && reduced.d === BigInt(pair[1])
  })
  if (glyph) return (whole === 0n ? '' : String(whole)) + glyph
  return (whole === 0n ? '' : whole + ' ') + reduced.n + '/' + reduced.d
}

export function scaleAmount(source: string, base: number, target: number) {
  if (base === target) return source
  const parsed = amount(source)
  if (!parsed) return source
  return Array.isArray(parsed)
    ? parsed.map((value) => practical(value, base, target)).join('–')
    : practical(parsed, base, target)
}
