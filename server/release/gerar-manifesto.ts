// CLI do manifesto de release. Lê as entradas de variáveis de ambiente, grava release-manifest.json numa pasta nova (que não pode existir antes)
// e recusa qualquer entrada fora do contrato. Não acessa rede nem credenciais.
// Requisito para o workflow que a usar (PR posterior): SAIDA nova em RUNNER_TEMP por run/tentativa; upload somente
// após o sucesso desta CLI, nunca com `if: always()`, e com `if-no-files-found: error`.
//   SAIDA=pasta COMMIT=... TAG=... DIGEST=... RUN_ID=... CI_RUN_ID=... SCAN_ARTIFACT_ID=... PROVENANCE_ARTIFACT_ID=... node release/gerar-manifesto.ts
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gerar, ManifestoInvalido } from './manifesto.ts'

function numero(nome: string): number {
  const valor = process.env[nome] ?? ''
  if (!/^[1-9]\d*$/.test(valor)) throw new ManifestoInvalido(`${nome} deve ser um inteiro positivo`)
  return Number(valor)
}

function texto(nome: string): string {
  const valor = process.env[nome]
  if (!valor) throw new ManifestoInvalido(`${nome} é obrigatório`)
  return valor
}

try {
  const saida = texto('SAIDA')
  const bytes = gerar({
    commit: texto('COMMIT'),
    tag: texto('TAG'),
    digest: texto('DIGEST'),
    runId: numero('RUN_ID'),
    ciRunId: numero('CI_RUN_ID'),
    scanArtifactId: numero('SCAN_ARTIFACT_ID'),
    provenanceArtifactId: numero('PROVENANCE_ARTIFACT_ID'),
  })
  // A pasta de saída precisa ser nova: um manifesto antigo nunca é reaproveitado nem sobrescrito.
  try {
    mkdirSync(saida)
  } catch {
    throw new ManifestoInvalido('SAIDA deve ser uma pasta nova que ainda não existe')
  }
  try {
    writeFileSync(join(saida, 'release-manifest.json'), bytes, { flag: 'wx' })
  } catch (erro) {
    rmSync(saida, { recursive: true, force: true })
    throw erro
  }
  console.log(`release-manifest.json gerado (${bytes.byteLength} bytes)`)
} catch (erro) {
  if (erro instanceof ManifestoInvalido) {
    console.error(`::error::${erro.message}`)
    process.exit(1)
  }
  throw erro
}
