const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

function lettersFor(index: number, length: number): string {
  let value = index
  let result = ''
  for (let i = 0; i < length; i += 1) {
    result = LETTERS[value % 26] + result
    value = Math.floor(value / 26)
  }
  return result
}

/**
 * UID order:
 *   0000-9999  →  A000-A999, B000-B999, ... Z999
 *   → AA00-AA99, AB00-AB99, ... ZZ99
 *   → AAA0-AAA9 ... ZZZ9
 *   → AAAA-ZZZZ
 * Pure numbers come first; after that letters are added from the first
 * position. The sequence ends at ZZZZ.
 */
export function uidFromIndex(index: number): string | null {
  if (!Number.isInteger(index) || index < 0) return null
  if (index < 10_000) return String(index).padStart(4, '0')

  let remaining = index - 10_000
  for (let letterCount = 1; letterCount <= 4; letterCount += 1) {
    const digitCount = 4 - letterCount
    const digitBase = 10 ** digitCount
    const blockSize = 26 ** letterCount * digitBase
    if (remaining < blockSize) {
      const numericPart = remaining % digitBase
      const letterPart = Math.floor(remaining / digitBase)
      const digits =
        digitCount === 0 ? '' : String(numericPart).padStart(digitCount, '0')
      return lettersFor(letterPart, letterCount) + digits
    }
    remaining -= blockSize
  }

  return null
}
