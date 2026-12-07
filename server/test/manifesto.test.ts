import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gerar, lerManifesto, ManifestoInvalido, validar, LIMITE_BYTES } from '../release/manifesto.ts'

const entrada = {
  commit: '8187037b24fa7dff915f425c65cdb0c20cf31640',
  tag: '0.11.2',
  digest: 'sha256:29367732460432e4e6528241f3ceb096bb71fb9f7b9ed76816cfac35a651301d',
  runId: 47725824111,
  ciRunId: 47706215416,
  scanArtifactId: 1001,
  provenanceArtifactId: 1002,
}
const valido = () => JSON.parse(new TextDecoder().decode(gerar(entrada)))
const recusa = (objeto: unknown, trecho: RegExp) =>
  assert.throws(() => validar(objeto), (e: unknown) => e instanceof ManifestoInvalido && trecho.test(e.message))

test('gera exatamente o contrato v1, em UTF-8 e abaixo do limite', () => {
  const bytes = gerar(entrada)
  assert.ok(bytes.byteLength <= LIMITE_BYTES)
  assert.deepEqual(JSON.parse(new TextDecoder().decode(bytes)), {
    version: 1,
    repository: 'lamarques/asfalto-turbo',
    application: 'asfalto-turbo',
    commit: entrada.commit,
    tag: '0.11.2',
    digest: entrada.digest,
    run_id: 47725824111,
    evidence: { ci_run_id: 47706215416, scan_artifact_id: 1001, provenance_artifact_id: 1002 },
  })
})

test('a saída é determinística e relida sem perdas', () => {
  assert.deepEqual(gerar(entrada), gerar(entrada))
  assert.deepEqual(lerManifesto(gerar(entrada)), valido())
})

for (const [nome, mudanca, trecho] of [
  ['commit abreviado', { commit: '8187037' }, /commit/],
  ['commit em maiúsculas', { commit: '8187037B24FA7DFF915F425C65CDB0C20CF31640' }, /commit/],
  ['tag com sufixo de pré-lançamento', { tag: '0.11.2-rc.1' }, /tag/],
  ['tag com dois componentes', { tag: '0.11' }, /tag/],
  ['tag com prefixo v', { tag: 'v0.11.2' }, /tag/],
  ['tag com zero à esquerda', { tag: '01.2.3' }, /tag/],
  ['digest sem algoritmo', { digest: '29367732460432e4e6528241f3ceb096bb71fb9f7b9ed76816cfac35a651301d' }, /digest/],
  ['digest curto', { digest: 'sha256:29367732' }, /digest/],
  ['digest com referência completa', { digest: 'ghcr.io/lamarques/asfalto-turbo@sha256:' + '0'.repeat(64) }, /digest/],
  ['repositório diferente', { repository: 'outro/repositorio' }, /repository/],
  ['aplicação diferente', { application: 'outro' }, /application/],
  ['versão do contrato diferente', { version: 2 }, /version/],
  ['run_id como texto', { run_id: '47725824111' }, /run_id/],
  ['run_id zero', { run_id: 0 }, /run_id/],
  ['run_id fracionário', { run_id: 1.5 }, /run_id/],
  ['campo extra', { comando: 'kubectl apply' }, /campos/],
] as const) {
  test(`recusa: ${nome}`, () => recusa({ ...valido(), ...mudanca }, trecho))
}

test('recusa campo ausente', () => {
  const objeto = valido()
  delete objeto.digest
  recusa(objeto, /campos/)
})

test('recusa evidências ausentes, extras, nulas, negativas ou em texto', () => {
  for (const evidence of [
    { ci_run_id: 1, scan_artifact_id: 2 },
    { ci_run_id: 1, scan_artifact_id: 2, provenance_artifact_id: 3, url: 'https://exemplo.com' },
    { ci_run_id: 1, scan_artifact_id: 2, provenance_artifact_id: null },
    { ci_run_id: 1, scan_artifact_id: -2, provenance_artifact_id: 3 },
    { ci_run_id: '1', scan_artifact_id: 2, provenance_artifact_id: 3 },
    { ci_run_id: 1, scan_artifact_id: 2, provenance_artifact_id: 0 },
    null,
    [],
  ]) recusa({ ...valido(), evidence }, /evidence/)
})

test('recusa o que não é objeto', () => {
  for (const x of [null, [], 'texto', 7]) recusa(x, /objeto/)
})

test('gerar recusa entrada inválida em vez de emitir o manifesto', () => {
  assert.throws(() => gerar({ ...entrada, scanArtifactId: 0 }), ManifestoInvalido)
  assert.throws(() => gerar({ ...entrada, digest: 'sha256:xyz' }), ManifestoInvalido)
})

test('leitura recusa arquivo grande, UTF-8 inválido e JSON inválido', () => {
  const grande = new TextEncoder().encode(JSON.stringify({ ...valido(), enchimento: 'a'.repeat(LIMITE_BYTES) }))
  assert.throws(() => lerManifesto(grande), /maior que/)
  assert.throws(() => lerManifesto(new Uint8Array([0xff, 0xfe, 0x7b])), /UTF-8/)
  assert.throws(() => lerManifesto(new TextEncoder().encode('{nao-e-json')), /JSON/)
})

const cli = join(import.meta.dirname, '..', 'release', 'gerar-manifesto.ts')
const ambiente = (extra: Record<string, string>, saida: string) => ({
  PATH: process.env.PATH ?? '',
  SAIDA: saida,
  COMMIT: entrada.commit,
  TAG: entrada.tag,
  DIGEST: entrada.digest,
  RUN_ID: String(entrada.runId),
  CI_RUN_ID: String(entrada.ciRunId),
  SCAN_ARTIFACT_ID: String(entrada.scanArtifactId),
  PROVENANCE_ARTIFACT_ID: String(entrada.provenanceArtifactId),
  ...extra,
})

const pastaNova = () => join(mkdtempSync(join(tmpdir(), 'manifesto-')), 'saida')

test('a CLI grava somente release-manifest.json, idêntico ao gerador', () => {
  const saida = pastaNova()
  const r = spawnSync(process.execPath, [cli], { env: ambiente({}, saida), encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(readdirSync(saida), ['release-manifest.json'])
  assert.deepEqual(new Uint8Array(readFileSync(join(saida, 'release-manifest.json'))), gerar(entrada))
})

test('a CLI falha sem gravar nada quando uma entrada é inválida ou falta', () => {
  for (const extra of [{ DIGEST: 'sha256:curto' }, { CI_RUN_ID: 'abc' }, { SCAN_ARTIFACT_ID: '' }, { TAG: '1.0' }]) {
    const saida = pastaNova()
    const r = spawnSync(process.execPath, [cli], { env: ambiente(extra, saida), encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.equal(existsSync(saida), false, 'nada deve ser criado quando a entrada é inválida')
  }
})

test('a CLI recusa pasta de saída pré-existente e não toca em manifesto antigo', () => {
  const saida = pastaNova()
  mkdirSync(saida)
  writeFileSync(join(saida, 'release-manifest.json'), 'manifesto antigo')
  const r = spawnSync(process.execPath, [cli], { env: ambiente({}, saida), encoding: 'utf8' })
  assert.equal(r.status, 1)
  assert.match(r.stderr, /pasta nova/)
  assert.equal(readFileSync(join(saida, 'release-manifest.json'), 'utf8'), 'manifesto antigo')
})

test('a CLI recusa saída que já existe como arquivo', () => {
  const saida = pastaNova()
  writeFileSync(saida, 'arquivo')
  const r = spawnSync(process.execPath, [cli], { env: ambiente({}, saida), encoding: 'utf8' })
  assert.equal(r.status, 1)
  assert.equal(readFileSync(saida, 'utf8'), 'arquivo')
})

test('a CLI recusa SAIDA vazia', () => {
  const r = spawnSync(process.execPath, [cli], { env: ambiente({ SAIDA: '' }, ''), encoding: 'utf8' })
  assert.equal(r.status, 1)
})

// Fixtures de paridade: o mesmo arquivo pode ser executado pelo validador da plataforma para comparar os resultados.
const casos: { nome: string; json: string; valido: boolean }[] = JSON.parse(
  readFileSync(join(import.meta.dirname, 'fixtures', 'manifesto', 'casos.json'), 'utf8'),
)
for (const caso of casos) {
  test(`paridade: ${caso.nome}`, () => {
    const bytes = new TextEncoder().encode(caso.json)
    if (caso.valido) lerManifesto(bytes)
    else assert.throws(() => lerManifesto(bytes), ManifestoInvalido)
  })
}

test('recusa BOM UTF-8, mesmo com o resto válido', () => {
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...gerar(entrada)])
  assert.throws(() => lerManifesto(bom), /BOM/)
})

test('limite de 4096 bytes: aceita exatamente 4096 e recusa 4097', () => {
  const base = new TextDecoder().decode(gerar(entrada)).trimEnd()
  const com = (n: number) => new TextEncoder().encode(base + ' '.repeat(n - new TextEncoder().encode(base).byteLength))
  assert.equal(com(LIMITE_BYTES).byteLength, LIMITE_BYTES)
  assert.deepEqual(lerManifesto(com(LIMITE_BYTES)), valido())
  assert.throws(() => lerManifesto(com(LIMITE_BYTES + 1)), /maior que/)
})

test('IDs acima de Number.MAX_SAFE_INTEGER são recusados na geração', () => {
  assert.throws(() => gerar({ ...entrada, runId: Number.MAX_SAFE_INTEGER + 1 }), ManifestoInvalido)
  assert.throws(() => gerar({ ...entrada, ciRunId: Number.MAX_SAFE_INTEGER + 2 }), ManifestoInvalido)
  assert.ok(gerar({ ...entrada, runId: Number.MAX_SAFE_INTEGER }).byteLength > 0)
})

test('a chave __proto__ não contamina nem passa como campo válido', () => {
  const texto = new TextDecoder().decode(gerar(entrada)).replace('"version": 1', '"__proto__": {"x": 1}, "version": 1')
  assert.throws(() => lerManifesto(new TextEncoder().encode(texto)), ManifestoInvalido)
  assert.equal(({} as Record<string, unknown>).x, undefined)
})

test('recusa estruturas aninhadas além do contrato com ManifestoInvalido, sem RangeError', () => {
  const profundo = (abre: string, fecha: string, n: number) => new TextEncoder().encode(abre.repeat(n) + fecha.repeat(n))
  for (const bytes of [
    profundo('[', ']', 2000),
    profundo('{"a":', '}', 600),
    profundo('[', '', 4096),
    profundo('{"a":[', ']}', 400),
  ]) {
    assert.ok(bytes.byteLength <= LIMITE_BYTES)
    assert.throws(() => lerManifesto(bytes), (e: unknown) => e instanceof ManifestoInvalido && /níveis|inválido/.test(e.message))
  }
  const comNivelExtra = new TextDecoder().decode(gerar(entrada)).replace('"ci_run_id": ' + entrada.ciRunId, '"ci_run_id": {"x": 1}')
  assert.throws(() => lerManifesto(new TextEncoder().encode(comNivelExtra)), ManifestoInvalido)
})

test('o contrato válido usa exatamente dois níveis de objeto', () => {
  assert.ok(lerManifesto(gerar(entrada)))
})
