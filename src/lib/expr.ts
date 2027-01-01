export class ExprError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExprError'
  }
}

export type EvalContext = Record<string, number>

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
  tau: 2 * Math.PI,
  τ: 2 * Math.PI,
  phi: (1 + Math.sqrt(5)) / 2,
  φ: (1 + Math.sqrt(5)) / 2,
}

const FUNCS: Record<string, (...args: number[]) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  atan2: Math.atan2,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  hypot: Math.hypot,
  mod: (a: number, b: number) => a % b,
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lp' }
  | { type: 'rp' }
  | { type: 'comma' }
  | { type: 'eof' }

type Node =
  | { type: 'num'; value: number }
  | { type: 'var'; name: string }
  | { type: 'unary'; arg: Node }
  | { type: 'binary'; op: string; left: Node; right: Node }
  | { type: 'call'; name: string; args: Node[] }

function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  const n = input.length
  while (i < n) {
    const c = input[i]
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      i += 1
      continue
    }
    if (c === '(') {
      tokens.push({ type: 'lp' })
      i += 1
      continue
    }
    if (c === ')') {
      tokens.push({ type: 'rp' })
      i += 1
      continue
    }
    if (c === ',') {
      tokens.push({ type: 'comma' })
      i += 1
      continue
    }
    if (c === '+') {
      tokens.push({ type: 'op', value: '+' })
      i += 1
      continue
    }
    if ((c === '*' && input[i + 1] === '*') || c === '^') {
      tokens.push({ type: 'op', value: '^' })
      i += c === '^' ? 1 : 2
      continue
    }
    if (c === '*' || c === '×') {
      tokens.push({ type: 'op', value: '*' })
      i += 1
      continue
    }
    if (c === '/' || c === '÷') {
      tokens.push({ type: 'op', value: '/' })
      i += 1
      continue
    }
    if (c === '%') {
      tokens.push({ type: 'op', value: '%' })
      i += 1
      continue
    }
    if (c === '-' || c === '−') {
      tokens.push({ type: 'op', value: '-' })
      i += 1
      continue
    }
    if ((c >= '0' && c <= '9') || (c === '.' && input[i + 1] >= '0' && input[i + 1] <= '9')) {
      const start = i
      i += 1
      while (i < n && ((input[i] >= '0' && input[i] <= '9') || input[i] === '.')) i += 1
      if (input[i] === 'e' || input[i] === 'E') {
        let j = i + 1
        if (input[j] === '+' || input[j] === '-') j += 1
        if (input[j] >= '0' && input[j] <= '9') {
          i = j
          while (i < n && input[i] >= '0' && input[i] <= '9') i += 1
        }
      }
      const text = input.slice(start, i)
      const value = Number(text)
      if (!Number.isFinite(value)) throw new ExprError(`Bad number "${text}"`)
      tokens.push({ type: 'num', value })
      continue
    }
    if (/[A-Za-zπτεφ_]/.test(c)) {
      const start = i
      i += 1
      while (i < n && /[A-Za-z0-9πτεφ_]/.test(input[i])) i += 1
      tokens.push({ type: 'id', value: input.slice(start, i) })
      continue
    }
    throw new ExprError(`Unexpected character "${c}"`)
  }
  tokens.push({ type: 'eof' })
  return tokens
}

class Parser {
  private index = 0
  constructor(private tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.index] ?? { type: 'eof' }
  }

  private eat(): Token {
    const token = this.peek()
    this.index += 1
    return token
  }

  private expect(type: Token['type'], label: string): Token {
    const token = this.peek()
    if (token.type !== type) throw new ExprError(`Expected ${label}`)
    return this.eat()
  }

  parse(): Node {
    const node = this.parseExpr()
    if (this.peek().type !== 'eof') throw new ExprError('Unexpected extra input')
    return node
  }

  private opValue(): string | null {
    const token = this.peek()
    return token.type === 'op' ? token.value : null
  }

  private parseExpr(): Node {
    let left = this.parseTerm()
    let op = this.opValue()
    while (op === '+' || op === '-') {
      this.eat()
      left = { type: 'binary', op, left, right: this.parseTerm() }
      op = this.opValue()
    }
    return left
  }

  private parseTerm(): Node {
    let left = this.parseFactor()
    let op = this.opValue()
    while (op === '*' || op === '/' || op === '%') {
      this.eat()
      left = { type: 'binary', op, left, right: this.parseFactor() }
      op = this.opValue()
    }
    return left
  }

  private parseFactor(): Node {
    const token = this.peek()
    if (token.type === 'op' && (token.value === '-' || token.value === '+')) {
      this.eat()
      const arg = this.parseFactor()
      return token.value === '+' ? arg : { type: 'unary', arg }
    }
    return this.parsePower()
  }

  private parsePower(): Node {
    const base = this.parsePrimary()
    if (this.opValue() === '^') {
      this.eat()
      return { type: 'binary', op: '^', left: base, right: this.parseFactor() }
    }
    return base
  }

  private parsePrimary(): Node {
    const token = this.eat()
    if (token.type === 'num') return { type: 'num', value: token.value }
    if (token.type === 'lp') {
      const inner = this.parseExpr()
      this.expect('rp', ')')
      return inner
    }
    if (token.type === 'id') {
      if (this.peek().type === 'lp') {
        this.eat()
        const args: Node[] = []
        if (this.peek().type !== 'rp') {
          args.push(this.parseExpr())
          while (this.peek().type === 'comma') {
            this.eat()
            args.push(this.parseExpr())
          }
        }
        this.expect('rp', ')')
        if (args.length === 0) throw new ExprError(`${token.value} needs an argument`)
        return { type: 'call', name: token.value, args }
      }
      return { type: 'var', name: token.value }
    }
    throw new ExprError('Expected a number, a name, or a parenthesis')
  }
}

function lookup(name: string, ctx: EvalContext): number {
  if (Object.prototype.hasOwnProperty.call(ctx, name) && typeof ctx[name] === 'number') return ctx[name]
  const lower = name.toLowerCase()
  if ((lower === 't' || lower === 'x' || lower === 'y' || lower === 'theta') && typeof ctx[lower] === 'number') {
    return ctx[lower]
  }
  if (name === 'θ' && typeof ctx.theta === 'number') return ctx.theta
  const constant = CONSTANTS[name] ?? CONSTANTS[lower]
  if (constant !== undefined) return constant
  throw new ExprError(`Unknown name "${name}". Use t, theta, pi, sin, cos, exp.`)
}

function evalNode(node: Node, ctx: EvalContext): number {
  switch (node.type) {
    case 'num':
      return node.value
    case 'var':
      return lookup(node.name, ctx)
    case 'unary':
      return -evalNode(node.arg, ctx)
    case 'binary': {
      const left = evalNode(node.left, ctx)
      const right = evalNode(node.right, ctx)
      switch (node.op) {
        case '+':
          return left + right
        case '-':
          return left - right
        case '*':
          return left * right
        case '/':
          return left / right
        case '%':
          return left % right
        case '^':
          return left ** right
        default:
          throw new ExprError(`Unknown operator "${node.op}"`)
      }
    }
    case 'call': {
      const fn = FUNCS[node.name.toLowerCase()]
      if (!fn) throw new ExprError(`Unknown function "${node.name}"`)
      return fn(...node.args.map((arg) => evalNode(arg, ctx)))
    }
  }
}

/** Compile a math expression. There is no eval of JavaScript, only the functions listed in the lab. */
export function compileExpression(source: string): (ctx: EvalContext) => number {
  const trimmed = source.trim()
  if (!trimmed) throw new ExprError('Enter an expression')
  if (trimmed.length > 600) throw new ExprError('Expression is too long')
  const ast = new Parser(tokenize(trimmed)).parse()
  return (ctx) => evalNode(ast, ctx)
}

export function evaluateExpression(source: string, ctx: EvalContext): number {
  return compileExpression(source)(ctx)
}

const RESERVED_NAMES = new Set([
  't', 'x', 'y', 'n', 'f', 'theta',
  'pi', 'e', 'phi', 'tau',
  ...Object.keys(FUNCS),
])

/** Names a formula uses that are not inputs, constants, or functions. */
export function collectVariables(source: string): string[] {
  const trimmed = source.trim()
  if (!trimmed) return []
  const tokens = tokenize(trimmed)
  const names: string[] = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (token.type !== 'id') continue
    const next = tokens[i + 1]
    if (next?.type === 'lp') continue
    const name = token.value
    if (RESERVED_NAMES.has(name.toLowerCase())) continue
    if (!names.includes(name)) names.push(name)
  }
  return names
}
