// Gerador e validador do manifesto de release (contrato v1 da Lamarques Cloud).
// Lógica pura: sem rede, sem variáveis de ambiente, sem arquivos. A CLI está em gerar-manifesto.ts.
// O manifesto é só uma referência: não autoriza deploy nem prova segurança. Nada de comandos, URLs ou credenciais.

export const REPOSITORIO = 'lamarques/asfalto-turbo'
export const APLICACAO = 'asfalto-turbo'
export const LIMITE_BYTES = 4096
export const PROFUNDIDADE_MAXIMA = 2

export interface Evidencias {
  ci_run_id: number
  scan_artifact_id: number
  provenance_artifact_id: number
}

export interface Manifesto {
  version: 1
  repository: typeof REPOSITORIO
  application: typeof APLICACAO
  commit: string
  tag: string
  digest: string
  run_id: number
  evidence: Evidencias
}

export class ManifestoInvalido extends Error {}

const CAMPOS = ['version', 'repository', 'application', 'commit', 'tag', 'digest', 'run_id', 'evidence']
const CAMPOS_EVIDENCIA = ['ci_run_id', 'scan_artifact_id', 'provenance_artifact_id']

function inteiroPositivo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0
}

function objetoSimples(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

function mesmasChaves(objeto: Record<string, unknown>, esperadas: string[]): boolean {
  const chaves = Object.keys(objeto).sort()
  return chaves.length === esperadas.length && [...esperadas].sort().every((chave, i) => chave === chaves[i])
}

/** Valida um objeto já lido do JSON. Lança ManifestoInvalido com o motivo; devolve o objeto tipado. */
export function validar(objeto: unknown): Manifesto {
  if (!objetoSimples(objeto)) throw new ManifestoInvalido('o manifesto deve ser um objeto')
  if (!mesmasChaves(objeto, CAMPOS)) throw new ManifestoInvalido('campos do manifesto diferentes do contrato v1')
  if (objeto.version !== 1) throw new ManifestoInvalido('version deve ser 1')
  if (objeto.repository !== REPOSITORIO) throw new ManifestoInvalido(`repository deve ser ${REPOSITORIO}`)
  if (objeto.application !== APLICACAO) throw new ManifestoInvalido(`application deve ser ${APLICACAO}`)
  if (typeof objeto.commit !== 'string' || !/^[0-9a-f]{40}$/.test(objeto.commit))
    throw new ManifestoInvalido('commit deve ser o SHA completo (40 hexadecimais minúsculos)')
  if (typeof objeto.tag !== 'string' || !/^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/.test(objeto.tag))
    throw new ManifestoInvalido('tag deve ser uma versão estável de 3 componentes de até 9 dígitos, por exemplo 0.11.2')
  if (typeof objeto.digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(objeto.digest))
    throw new ManifestoInvalido('digest deve ser sha256: seguido de 64 hexadecimais minúsculos')
  if (!inteiroPositivo(objeto.run_id)) throw new ManifestoInvalido('run_id deve ser um inteiro positivo')
  const evidencia = objeto.evidence
  if (!objetoSimples(evidencia) || !mesmasChaves(evidencia, CAMPOS_EVIDENCIA))
    throw new ManifestoInvalido('evidence deve ter exatamente ci_run_id, scan_artifact_id e provenance_artifact_id')
  for (const campo of CAMPOS_EVIDENCIA) {
    if (!inteiroPositivo(evidencia[campo])) throw new ManifestoInvalido(`evidence.${campo} deve ser um inteiro positivo`)
  }
  // Cópia em objetos simples: o leitor estrito usa objetos sem protótipo.
  return {
    version: 1,
    repository: REPOSITORIO,
    application: APLICACAO,
    commit: objeto.commit,
    tag: objeto.tag,
    digest: objeto.digest,
    run_id: objeto.run_id,
    evidence: {
      ci_run_id: evidencia.ci_run_id as number,
      scan_artifact_id: evidencia.scan_artifact_id as number,
      provenance_artifact_id: evidencia.provenance_artifact_id as number,
    },
  }
}

/** Marca um número que não é inteiro canônico dentro do intervalo seguro; a validação o recusa. */
const NUMERO_INVALIDO = Symbol('numero-invalido')

/**
 * Leitor JSON estrito: recusa chaves duplicadas em qualquer objeto, números que não sejam inteiros
 * canônicos e seguros (sem fração, expoente, zero à esquerda, "-0" ou acima de Number.MAX_SAFE_INTEGER)
 * e qualquer conteúdo depois do valor. JSON.parse aceita duplicatas e perde precisão, por isso não é usado.
 */
function lerJsonEstrito(texto: string): unknown {
  let i = 0
  let profundidade = 0
  const falha = (motivo: string): never => {
    throw new ManifestoInvalido(`JSON inválido: ${motivo}`)
  }
  const espaco = () => {
    while (i < texto.length && ' \t\n\r'.includes(texto[i])) i++
  }
  const literal = (palavra: string, valor: unknown) => {
    if (!texto.startsWith(palavra, i)) falha(`token inesperado na posição ${i}`)
    i += palavra.length
    return valor
  }
  const cadeia = (): string => {
    const inicio = i
    i++
    while (i < texto.length && texto[i] !== '"') {
      if (texto.charCodeAt(i) < 0x20) falha('caractere de controle em texto')
      i += texto[i] === '\\' ? 2 : 1
    }
    if (i >= texto.length) falha('texto não terminado')
    i++
    try {
      return JSON.parse(texto.slice(inicio, i))
    } catch {
      return falha('texto inválido')
    }
  }
  const numero = (): unknown => {
    const m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(texto.slice(i))
    if (!m) return falha(`token inesperado na posição ${i}`)
    i += m[0].length
    if (!/^(0|[1-9]\d*)$/.test(m[0])) return NUMERO_INVALIDO
    return BigInt(m[0]) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(m[0]) : NUMERO_INVALIDO
  }
  const valor = (): unknown => {
    espaco()
    const c = texto[i]
    if (c === '{' || c === '[') {
      // O contrato só admite a raiz e o objeto evidence; recusar antes de recursão profunda (RangeError).
      if (++profundidade > PROFUNDIDADE_MAXIMA) falha(`estrutura aninhada além de ${PROFUNDIDADE_MAXIMA} níveis`)
    }
    try {
      return lerValor(c)
    } finally {
      if (c === '{' || c === '[') profundidade--
    }
  }
  const lerValor = (c: string | undefined): unknown => {
    if (c === '{') {
      i++
      const objeto: Record<string, unknown> = Object.create(null)
      espaco()
      if (texto[i] === '}') return (i++, objeto)
      for (;;) {
        espaco()
        if (texto[i] !== '"') falha(`chave esperada na posição ${i}`)
        const chave = cadeia()
        if (chave in objeto) falha(`chave duplicada: ${chave}`)
        espaco()
        if (texto[i++] !== ':') falha('":" esperado')
        objeto[chave] = valor()
        espaco()
        if (texto[i] === ',') { i++; continue }
        if (texto[i] === '}') return (i++, objeto)
        falha(`"," ou "}" esperado na posição ${i}`)
      }
    }
    if (c === '[') {
      i++
      const lista: unknown[] = []
      espaco()
      if (texto[i] === ']') return (i++, lista)
      for (;;) {
        lista.push(valor())
        espaco()
        if (texto[i] === ',') { i++; continue }
        if (texto[i] === ']') return (i++, lista)
        falha(`"," ou "]" esperado na posição ${i}`)
      }
    }
    if (c === '"') return cadeia()
    if (c === 't') return literal('true', true)
    if (c === 'f') return literal('false', false)
    if (c === 'n') return literal('null', null)
    return numero()
  }
  const resultado = valor()
  espaco()
  if (i !== texto.length) falha('conteúdo depois do valor')
  return resultado
}

/** Interpreta o texto do arquivo (JSON UTF-8 sem BOM, até 4096 bytes) e valida. */
export function lerManifesto(bytes: Uint8Array): Manifesto {
  if (bytes.byteLength > LIMITE_BYTES) throw new ManifestoInvalido(`manifesto maior que ${LIMITE_BYTES} bytes`)
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) throw new ManifestoInvalido('o manifesto não pode ter BOM UTF-8')
  let texto: string
  try {
    texto = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw new ManifestoInvalido('o manifesto não é UTF-8 válido')
  }
  return validar(lerJsonEstrito(texto))
}

export interface Entrada {
  commit: string
  tag: string
  digest: string
  runId: number
  ciRunId: number
  scanArtifactId: number
  provenanceArtifactId: number
}

/** Monta o manifesto com os campos fixos do contrato, na ordem canônica, e o valida antes de devolver os bytes. */
export function gerar(entrada: Entrada): Uint8Array {
  const manifesto = {
    version: 1,
    repository: REPOSITORIO,
    application: APLICACAO,
    commit: entrada.commit,
    tag: entrada.tag,
    digest: entrada.digest,
    run_id: entrada.runId,
    evidence: {
      ci_run_id: entrada.ciRunId,
      scan_artifact_id: entrada.scanArtifactId,
      provenance_artifact_id: entrada.provenanceArtifactId,
    },
  }
  const bytes = new TextEncoder().encode(JSON.stringify(manifesto, null, 2) + '\n')
  lerManifesto(bytes)
  return bytes
}
