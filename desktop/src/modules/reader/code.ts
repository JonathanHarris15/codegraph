// codegraph: module reader
import { posix } from 'node:path'
import ts from 'typescript'

/** What one file's code says, as far as the reader can tell. */
export type FileCode = {
  names: string[]
  /** What it imports, by the words it uses and the line it does it on, and
   *  the names it takes: `default` for a default import, `*` for all, and
   *  whether it takes only types, which reach nothing when the program runs. */
  imports: { from: string; line: number; names: string[]; types: boolean }[]
  /** Strings that look like an address in the app, for leads-to. */
  addresses: string[]
  /** Where it reaches out of its container in the code itself, in words, by
   *  the line the statement starts on: `imports node:fs`, `calls fetch`. */
  reaches: { what: string; line: number }[]
  /** Where a watched field, such as an entity's status, is compared to words
   *  (ADR 0043): `x.status === 'staged'`, a switch on it, `[...].includes(x.status)`
   *  or a query `where('status', '==', 'staged')`. */
  compares: { field: string; words: string[]; line: number }[]
}

/** Node's own libraries that reach the disk, a process or the network. */
const BUILTINS = new Set(['child_process', 'cluster', 'dgram', 'dns', 'fs', 'fs/promises', 'http', 'http2', 'https', 'net', 'tls', 'worker_threads'])
/** Libraries whose whole job is to reach something outside: the desktop the
 *  app runs on, a database, a service on the network. */
const PACKAGES = [
  /^electron$/, /^firebase(\/|$)/, /^firebase-admin(\/|$)/, /^@anthropic-ai\/sdk/, /^openai(\/|$)/, /^axios$/, /^node-fetch$/, /^got$/,
  /^execa$/, /^pg$/, /^postgres$/, /^mysql2(\/|$)/, /^mongodb$/, /^mongoose$/, /^redis$/, /^ioredis$/, /^better-sqlite3$/, /^sqlite3$/,
  /^@prisma\/client/, /^@aws-sdk\//, /^@google-cloud\//, /^@supabase\//, /^@octokit\//,
]
const reachesOut = (specifier: string): boolean => BUILTINS.has(specifier.replace(/^node:/, '')) || PACKAGES.some((p) => p.test(specifier))
/** What a page, a feature or a trigger may not do itself, called or made new. */
const OUTSIDE_CALLS = new Set(['fetch'])
const OUTSIDE_MADE = new Set(['WebSocket', 'XMLHttpRequest', 'EventSource'])

/** An import that only takes types reaches nothing when the program runs. */
const onlyTypes = (statement: ts.ImportDeclaration | ts.ExportDeclaration): boolean => {
  if (ts.isExportDeclaration(statement)) return statement.isTypeOnly
  const clause = statement.importClause
  if (!clause) return false
  if (clause.isTypeOnly) return true
  const bound = clause.namedBindings
  return !clause.name && !!bound && ts.isNamedImports(bound) && bound.elements.length > 0 && bound.elements.every((e) => e.isTypeOnly)
}

const SCRIPT = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/i

const kindOf = (path: string): ts.ScriptKind =>
  /\.tsx$/i.test(path) ? ts.ScriptKind.TSX : /\.jsx$/i.test(path) ? ts.ScriptKind.JSX : /\.(js|mjs|cjs)$/i.test(path) ? ts.ScriptKind.JS : ts.ScriptKind.TS

/** Only TypeScript and JavaScript are read for now; other files still count
 *  by their tags, with no names inside. */
export const readCode = (path: string, text: string, watch: Set<string> = new Set()): FileCode => {
  const code: FileCode = { names: [], imports: [], addresses: [], reaches: [], compares: [] }
  if (!SCRIPT.test(path)) return code
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, kindOf(path))
  const lineOf = (node: ts.Node): number => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
  const reach = (what: string, line: number): void => {
    if (!code.reaches.some((r) => r.what === what && r.line === line)) code.reaches.push({ what, line })
  }

  for (const statement of file.statements) {
    if (
      (ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement) ||
        ts.isTypeAliasDeclaration(statement) ||
        ts.isEnumDeclaration(statement)) &&
      statement.name
    )
      code.names.push(statement.name.text)
    else if (ts.isVariableStatement(statement))
      for (const declared of statement.declarationList.declarations)
        if (ts.isIdentifier(declared.name)) code.names.push(declared.name.text)

    if (
      (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
      statement.moduleSpecifier &&
      ts.isStringLiteral(statement.moduleSpecifier)
    ) {
      const from = statement.moduleSpecifier.text
      code.imports.push({ from, line: lineOf(statement), names: takenBy(statement), types: onlyTypes(statement) })
      if (reachesOut(from) && !onlyTypes(statement)) reach(`imports ${from}`, lineOf(statement))
    }
  }

  // A statement's own first line, so a require deep in a file reports the
  // line a person would write its wire's words on, as an import does.
  const isStatement = (node: ts.Node): boolean =>
    node.kind >= ts.SyntaxKind.FirstStatement && node.kind <= ts.SyntaxKind.LastStatement
  const bound = new Set<ts.Node>()
  const compared = (node: ts.Node): void => {
    const said = (field: string, words: (string | null)[]): void => {
      const kept = words.filter((w): w is string => w !== null)
      if (watch.has(field) && kept.length) code.compares.push({ field, words: kept, line: lineOf(node) })
    }
    if (ts.isBinaryExpression(node) && EQUALS.has(node.operatorToken.kind)) {
      const [side, other] = wordOf(node.right) !== null ? [node.left, node.right] : [node.right, node.left]
      said(fieldOf(side), [wordOf(other)])
    } else if (ts.isSwitchStatement(node))
      said(fieldOf(node.expression), node.caseBlock.clauses.map((c) => (ts.isCaseClause(c) ? wordOf(c.expression) : null)))
    else if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const [first, second, third] = node.arguments
      if (node.expression.name.text === 'includes' && first && ts.isArrayLiteralExpression(node.expression.expression))
        said(fieldOf(first), node.expression.expression.elements.map(wordOf))
      else if (node.expression.name.text === 'where' && first && second && third && wordOf(first) !== null)
        said(wordOf(first)!, ts.isArrayLiteralExpression(third) ? third.elements.map(wordOf) : [wordOf(third)])
    }
  }
  const walk = (node: ts.Node, at: number): void => {
    const line = isStatement(node) ? lineOf(node) : at
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && /^\/[\w\-/:]*$/.test(node.text))
      code.addresses.push(node.text)
    // An address built as it runs, `/notes/${id}`, stands for any value there.
    if (ts.isTemplateExpression(node)) {
      const built = node.head.text + node.templateSpans.map((span) => ':any' + span.literal.text).join('')
      if (/^\/[\w\-/:]*$/.test(built)) code.addresses.push(built)
    }
    // `const { a } = require('./m')` reaches the same way an import does, and
    // takes the names it picks out; the module whole is `*`.
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const call = ts.isAwaitExpression(node.initializer) ? node.initializer.expression : node.initializer
      const from = asksFor(call)
      if (from) {
        bound.add(call)
        code.imports.push({ from, line, names: pickedOut(node.name), types: false })
        if (reachesOut(from)) reach(`imports ${from}`, line)
      }
    }
    const from = asksFor(node)
    if (from && !bound.has(node)) {
      code.imports.push({ from, line, names: ['*'], types: false })
      if (reachesOut(from)) reach(`imports ${from}`, line)
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && OUTSIDE_CALLS.has(node.expression.text))
      reach(`calls ${node.expression.text}`, line)
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && OUTSIDE_MADE.has(node.expression.text))
      reach(`makes a ${node.expression.text}`, line)
    if (ts.isPropertyAccessExpression(node) && node.name.text === 'env' && ts.isIdentifier(node.expression) && node.expression.text === 'process')
      reach('reads the environment', line)
    if (watch.size) compared(node)
    node.forEachChild((child) => walk(child, line))
  }
  walk(file, 1)
  return code
}

const EQUALS = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken])
const wordOf = (node: ts.Node): string | null => (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : null)
/** The field a value is read from: `g.status`, `g['status']`, or `status`. */
const fieldOf = (node: ts.Node): string =>
  ts.isPropertyAccessExpression(node)
    ? node.name.text
    : ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression)
      ? node.argumentExpression.text
      : ts.isIdentifier(node)
        ? node.text
        : ''

/** What a `require('…')` or an `import('…')` reaches, where its address is
 *  written out. A container written in CommonJS makes its wires this way, and
 *  the reader must see them, or nothing a tag says could match (ADR 0008). */
const asksFor = (node: ts.Node): string | null => {
  if (!ts.isCallExpression(node)) return null
  const called = node.expression
  const asks = (ts.isIdentifier(called) && called.text === 'require') || called.kind === ts.SyntaxKind.ImportKeyword
  const [first] = node.arguments
  return asks && first && ts.isStringLiteral(first) ? first.text : null
}

/** The names a require picks out of what it reaches, or `*` for the whole of
 *  it, which is held to no front door. */
const pickedOut = (name: ts.BindingName): string[] => {
  if (!ts.isObjectBindingPattern(name)) return ['*']
  return name.elements.map((element) => {
    const taken = element.propertyName ?? element.name
    return !element.dotDotDotToken && ts.isIdentifier(taken) ? taken.text : '*'
  })
}

/** The names an import or re-export takes from the file it reaches. */
const takenBy = (statement: ts.ImportDeclaration | ts.ExportDeclaration): string[] => {
  if (ts.isExportDeclaration(statement)) {
    const clause = statement.exportClause
    if (!clause) return ['*']
    return ts.isNamedExports(clause) ? clause.elements.map((e) => (e.propertyName ?? e.name).text) : ['*']
  }
  const clause = statement.importClause
  if (!clause) return []
  const names = clause.name ? ['default'] : []
  const bound = clause.namedBindings
  if (bound && ts.isNamespaceImport(bound)) names.push('*')
  else if (bound) names.push(...bound.elements.map((e) => (e.propertyName ?? e.name).text))
  return names
}

/** Path aliases a repo's tsconfig sets, like `~/*` to `./app/*`. */
export type Aliases = { prefix: string; to: string[] }[]

export const readAliases = (text: string | undefined): Aliases => {
  if (!text) return []
  const parsed = ts.parseConfigFileTextToJson('tsconfig.json', text).config as
    | { compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> } }
    | undefined
  const options = parsed?.compilerOptions ?? {}
  const base = options.baseUrl ?? '.'
  return Object.entries(options.paths ?? {}).map(([pattern, targets]) => ({
    prefix: pattern.replace(/\*$/, ''),
    to: targets.map((target) => posix.normalize(posix.join(base, target.replace(/\*$/, '')))),
  }))
}

const ENDINGS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '/index.ts', '/index.tsx', '/index.js', '/index.jsx']

/** The file an import reaches, if it is one in this repo. */
export const resolveImport = (
  from: string,
  specifier: string,
  files: Set<string>,
  aliases: Aliases,
): string | null => {
  const bases: string[] = []
  if (specifier.startsWith('.')) bases.push(posix.normalize(posix.join(posix.dirname(from), specifier)))
  else
    for (const alias of aliases)
      if (alias.prefix && specifier.startsWith(alias.prefix))
        for (const to of alias.to) bases.push(posix.normalize(posix.join(to, specifier.slice(alias.prefix.length))))

  for (const base of bases) {
    const plain = base.replace(/^\.\//, '')
    const tries = [plain, plain.replace(/\.(m|c)?js$/, '')]
    for (const tried of tries) for (const ending of ENDINGS) if (files.has(tried + ending)) return tried + ending
  }
  return null
}
