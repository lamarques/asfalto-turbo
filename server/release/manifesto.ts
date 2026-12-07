// Gerador e validador do manifesto de release (contrato v1 da Lamarques Cloud).
// Lógica pura: sem rede, sem variáveis de ambiente, sem arquivos. A CLI está em gerar-manifesto.ts.
// O manifesto é só uma referência: não autoriza deploy nem prova segurança. Nada de comandos, URLs ou credenciais.

export const REPOSITORIO = 'lamarques/asfalto-turbo'
export const APLICACAO = 'asfalto-turbo'
export const LIMITE_BYTES = 4096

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
  if (typeof objeto.tag !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(objeto.tag))
    throw new ManifestoInvalido('tag deve ser uma versão estável de 3 componentes, por exemplo 0.11.2')
  if (typeof objeto.digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(objeto.digest))
    throw new ManifestoInvalido('digest deve ser sha256: seguido de 64 hexadecimais minúsculos')
  if (!inteiroPositivo(objeto.run_id)) throw new ManifestoInvalido('run_id deve ser um inteiro positivo')
  const evidencia = objeto.evidence
  if (!objetoSimples(evidencia) || !mesmasChaves(evidencia, CAMPOS_EVIDENCIA))
    throw new ManifestoInvalido('evidence deve ter exatamente ci_run_id, scan_artifact_id e provenance_artifact_id')
  for (const campo of CAMPOS_EVIDENCIA) {
    if (!inteiroPositivo(evidencia[campo])) throw new ManifestoInvalido(`evidence.${campo} deve ser um inteiro positivo`)
  }
  return objeto as unknown as Manifesto
}

/** Interpreta o texto do arquivo (JSON UTF-8, até 4096 bytes) e valida. */
export function lerManifesto(bytes: Uint8Array): Manifesto {
  if (bytes.byteLength > LIMITE_BYTES) throw new ManifestoInvalido(`manifesto maior que ${LIMITE_BYTES} bytes`)
  let texto: string
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new ManifestoInvalido('o manifesto não é UTF-8 válido')
  }
  let objeto: unknown
  try {
    objeto = JSON.parse(texto)
  } catch {
    throw new ManifestoInvalido('o manifesto não é JSON válido')
  }
  return validar(objeto)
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
