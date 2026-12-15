import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const base = new URL('..', import.meta.url)
const read = (name) => readFileSync(new URL(name, base), 'utf8')

test('package declares the bundle, client entry and display resources', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name, 'dsh-context-cleaner')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.deepEqual(pkg.dsh.client.inject, [
    '@deepseek-ai/dsh-client-ui-conversation',
    '@deepseek-ai/dsh-client-ui-session',
    '@deepseek-ai/dsh-client-ui-workspace',
    '@deepseek-ai/dsh-api-remotes',
  ])
  assert.equal(pkg.dsh.compatibility.dsh, '>=0.2.2-rc.5 <0.3.0')
  for (const file of ['cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'README.md']) {
    assert.ok(existsSync(new URL(file, base)), file)
  }
  assert.ok(read('cordis.patch.yml').includes('dsh-context-cleaner'))
})

test('locale files carry plugin manager metadata', () => {
  for (const locale of ['en', 'zh']) {
    const data = JSON.parse(read(`locale/${locale}.json`))
    assert.equal(typeof data.meta.title, 'string')
    assert.equal(typeof data.meta.description, 'string')
    assert.equal(data.meta.detail, `docs/DETAIL.${locale === 'zh' ? 'zh.' : ''}md`)
  }
})

test('copy describes branching instead of keeping up to a turn', () => {
  const readme = read('README.md')
  assert.ok(readme.includes('分叉'))
  assert.equal(readme.includes('保留到此轮'), false)
  assert.ok(read('docs/DETAIL.zh.md').includes('分叉'))
  assert.ok(JSON.parse(read('locale/zh.json')).meta.description.includes('分叉'))
})

test('copy describes the simple mode, ordering and context help', () => {
  const readme = read('README.md')
  for (const word of ['简单模式', '倒序', '感叹号']) assert.ok(readme.includes(word), word)
  assert.ok(read('docs/DETAIL.md').includes('Simple mode'))
  assert.ok(read('docs/DETAIL.zh.md').includes('简单模式'))
  assert.ok(JSON.parse(read('locale/zh.json')).meta.description.includes('简单'))
  assert.ok(JSON.parse(read('locale/en.json')).meta.description.includes('Simple'))
})
