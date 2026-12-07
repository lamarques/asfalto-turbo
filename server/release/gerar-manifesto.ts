// CLI do manifesto de release. Lê as entradas de variáveis de ambiente, grava release-manifest.json no diretório indicado
// e recusa qualquer entrada fora do contrato. Não acessa rede nem credenciais.
//   SAIDA=pasta COMMIT=... TAG=... DIGEST=... RUN_ID=... CI_RUN_ID=... SCAN_ARTIFACT_ID=... PROVENANCE_ARTIFACT_ID=... node release/gerar-manifesto.ts
import { mkdirSync, writeFileSync } from 'node:fs'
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
  mkdirSync(saida, { recursive: true })
  writeFileSync(join(saida, 'release-manifest.json'), bytes)
  console.log(`release-manifest.json gerado (${bytes.byteLength} bytes)`)
} catch (erro) {
  if (erro instanceof ManifestoInvalido) {
    console.error(`::error::${erro.message}`)
    process.exit(1)
  }
  throw erro
}
