// 目录解析的回归测试：直接跑 `node tests/catalog.test.mjs`
// 不依赖 DSH 运行时，用假的 ctx 加载宿主插件，检查 /catalog 输出结构。
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

// 用 fileURLToPath 解路径：工作区目录名带空格，手工 decode 会把 %20 二次编码
const here = path.dirname(fileURLToPath(import.meta.url))
const entry = pathToFileURL(path.join(here, '..', 'index.js')).href
const mod = await import(entry)

const routes = new Map()
const ctx = {
  inject(_services, cb) {
    cb({
      webServer: {
        register(route) {
          routes.set(route.path, route.handler)
          return () => {}
        },
      },
    })
  },
}

mod.apply(ctx, {})

assert.ok(routes.has('/dsh-model-routing/catalog'), 'catalog 路由应存在')
assert.ok(routes.has('/dsh-model-routing/state'), 'state 路由应存在')
assert.ok(routes.has('/dsh-model-routing/routing'), 'routing 路由应存在')

function req(method, url) {
  return { method, url, async *[Symbol.asyncIterator]() {} }
}
function res() {
  const box = { status: 0, body: '' }
  return {
    writeHead(s) { box.status = s },
    end(t) { box.body = t },
    get box() { return box },
  }
}

const r = res()
await routes.get('/dsh-model-routing/catalog')(req('GET', '/dsh-model-routing/catalog'), r)
assert.equal(r.box.status, 200)
const data = JSON.parse(r.box.body)
assert.ok(Array.isArray(data.providers), 'providers 必须是数组')

for (const p of data.providers) {
  assert.equal(typeof p.id, 'string')
  assert.ok(Array.isArray(p.models))
  for (const m of p.models) assert.equal(typeof m, 'string')
  // 同一模型不应重复出现
  assert.equal(new Set(p.models).size, p.models.length, `${p.id} 的模型列表有重复`)
}

const s = res()
await routes.get('/dsh-model-routing/state')(req('GET', '/dsh-model-routing/state'), s)
assert.equal(s.box.status, 200)
const st = JSON.parse(s.box.body)
for (const key of ['planning', 'code', 'image', 'review', 'execute']) {
  assert.ok(st.routing[key], `routing 缺少 ${key}`)
}

console.log('catalog 测试通过：providers =', data.providers.length,
  '| models =', data.providers.reduce((a, p) => a + p.models.length, 0))
