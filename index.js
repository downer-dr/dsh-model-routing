// 模型分工 · Host 侧：配置、用量、模型目录（从 DSH 配置里读 provider/model）
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const CONFIG_PATH = path.join(os.homedir(), '.dsh', 'model-routing.json')
const LEDGER_PATH = path.join(os.homedir(), '.dsh', 'storages', 'cost-meter', 'ledger.json')
const USAGE_PATH = path.join(os.homedir(), '.dsh', 'model-routing-usage.json')
const PROFILES_ROOT = path.join(os.homedir(), '.dsh', 'profiles')

const ROUTE_KEYS = ['planning', 'code', 'image', 'review', 'execute']

// 旧版把「代码」和「出图」合成一类，读配置时展开，升级不掉值
const LEGACY_ROUTES = { code_image: ['code', 'image'] }

const DEFAULT_ROUTING = {
  planning: { provider: '', model: '' },
  code: { provider: '', model: '' },
  image: { provider: '', model: '' },
  review: { provider: '', model: '' },
  execute: { provider: '', model: '' },
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

/* ---------- 模型目录：从 profile 的 cordis.patch.yml 里解析 llm-pi-ai 的 providers ---------- */

// 内置提供方（不写在 patch 的 llm-pi-ai 里）从 allowedModels 里认出来
function parseAllowedModels(text) {
  const pairs = []
  const lines = text.split(/\r?\n/)
  let provider = ''
  for (const line of lines) {
    const pm = line.match(/^\s*-\s*provider:\s*['"]?([A-Za-z0-9_.-]+)['"]?\s*$/)
    if (pm) {
      provider = pm[1]
      continue
    }
    const mm = line.match(/^\s*model:\s*['"]?([A-Za-z0-9_.-]+)['"]?\s*$/)
    if (mm && provider) {
      pairs.push({ provider, model: mm[1] })
      provider = '' // 一个 provider 只跟一个 model，避免把后面的 model 误挂过来
      continue
    }
    // 遇到其它顶层插件或非列表配置，清空待配对的 provider
    if (/^- id:/.test(line)) provider = ''
  }
  return pairs
}

function mergeAllowedModels(providers, allowed) {
  const byId = new Map(providers.map((p) => [p.id, p]))
  for (const { provider, model } of allowed) {
    if (!byId.has(provider)) {
      const created = { id: provider, displayName: provider, models: [] }
      byId.set(provider, created)
      providers.push(created)
    }
    const entry = byId.get(provider)
    if (!entry.models.includes(model)) entry.models.push(model)
  }
  return providers
}


function listPatchFiles() {
  const out = []
  try {
    for (const entry of fs.readdirSync(PROFILES_ROOT, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const file = path.join(PROFILES_ROOT, entry.name, 'cordis.patch.yml')
      try {
        const stat = fs.statSync(file)
        out.push({ file, mtime: stat.mtimeMs, profile: entry.name })
      } catch {
        // 该 profile 没有 patch，跳过
      }
    }
  } catch {
    // profiles 根目录不存在
  }
  return out.sort((a, b) => b.mtime - a.mtime)
}

// 极简 YAML 片段解析：只认 llm-pi-ai 下的 providers → displayName / models[].id
function parseProvidersFromPatch(text) {
  const lines = text.split(/\r?\n/)
  const providers = []
  let inPiAi = false
  let current = null
  let inModels = false

  const indentOf = (line) => line.match(/^ */)[0].length

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim() || line.trim().startsWith('#')) continue

    if (/^\s*-\s*id:\s*llm-pi-ai\s*$/.test(line)) {
      inPiAi = true
      continue
    }
    // 只有顶格的 "- id:" 才是「下一个插件」；模型项是缩进的 "- id: 模型名"
    if (inPiAi && /^- id:/.test(line)) {
      inPiAi = false
      current = null
      inModels = false
      continue
    }
    if (!inPiAi) continue

    const providerMatch = line.match(/^(\s+)([A-Za-z0-9_.-]+):\s*$/)
    if (providerMatch && indentOf(line) === 6) {
      current = { id: providerMatch[2], displayName: providerMatch[2], models: [] }
      providers.push(current)
      inModels = false
      continue
    }
    if (!current) continue

    const nameMatch = line.match(/^\s+displayName:\s*(.+?)\s*$/)
    if (nameMatch) {
      current.displayName = nameMatch[1].replace(/^['"]|['"]$/g, '')
      continue
    }
    if (/^\s+models:\s*$/.test(line)) {
      inModels = true
      continue
    }
    if (inModels) {
      const modelMatch = line.match(/^\s+-\s*id:\s*(.+?)\s*$/)
      if (modelMatch) {
        current.models.push(modelMatch[1].replace(/^['"]|['"]$/g, ''))
        continue
      }
      if (/^\s+[A-Za-z]/.test(line) && !/^\s+-\s/.test(line) && indentOf(line) <= 8) {
        inModels = false
      }
    }
  }

  return providers.filter((p) => p.models.length > 0)
}

function readCatalog() {
  const files = listPatchFiles()
  for (const item of files) {
    let text = ''
    try {
      text = fs.readFileSync(item.file, 'utf8')
    } catch {
      continue
    }
    if (!text.includes('llm-pi-ai') && !text.includes('allowedModels')) continue
    const providers = parseProvidersFromPatch(text)
    const allowed = parseAllowedModels(text)
    const merged = mergeAllowedModels(providers, allowed)
    if (merged.length > 0) {
      return { profile: item.profile, source: item.file, providers: merged }
    }
  }
  return { profile: '', source: '', providers: [] }
}

/* ---------- 配置 ---------- */

function normalizeRouting(raw) {
  const routing = {}
  for (const key of ROUTE_KEYS) {
    const row = raw && raw[key]
    routing[key] =
      row && typeof row.provider === 'string' && typeof row.model === 'string'
        ? { provider: row.provider, model: row.model }
        : { ...DEFAULT_ROUTING[key] }
  }
  return routing
}

function readConfig() {
  const raw = readJson(CONFIG_PATH, null) || {}
  const isV2 = raw && raw.version === 2
  const defaultEntry = isV2 ? raw.default || {} : raw
  const balances = (isV2 ? defaultEntry.balances : raw.balances) || {}
  const workspaces = {}
  if (isV2 && raw.workspaces && typeof raw.workspaces === 'object') {
    for (const [key, entry] of Object.entries(raw.workspaces)) {
      workspaces[key] = normalizeRouting(entry)
    }
  }
  return { routing: normalizeRouting(defaultEntry), balances, workspaces }
}

function writeConfig(payload) {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true })
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8')
}

/* ---------- 用量 ---------- */

function readCalls() {
  const data = readJson(USAGE_PATH, { calls: [] })
  const list = Array.isArray(data && data.calls) ? data.calls : []
  const byProvider = {}
  let total = { input: 0, output: 0, calls: 0 }
  for (const c of list) {
    const key = String(c.provider || 'unknown')
    if (!byProvider[key]) byProvider[key] = { input: 0, output: 0, calls: 0, models: {} }
    const inTok = Number(c.input) || 0
    const outTok = Number(c.output) || 0
    byProvider[key].input += inTok
    byProvider[key].output += outTok
    byProvider[key].calls += 1
    const model = String(c.model || 'unknown')
    byProvider[key].models[model] = (byProvider[key].models[model] || 0) + inTok + outTok
    total = { input: total.input + inTok, output: total.output + outTok, calls: total.calls + 1 }
  }
  return { byProvider, total, recent: list.slice(-12).reverse() }
}

function localUsage() {
  const ledger = readJson(LEDGER_PATH, null)
  if (!ledger || typeof ledger !== 'object') return { days: [], total: { input: 0, output: 0 } }
  const days = ledger.days && typeof ledger.days === 'object' ? ledger.days : {}
  const rows = Object.keys(days)
    .sort()
    .slice(-7)
    .map((k) => {
      const d = days[k] || {}
      return { date: k, input: Number(d.input) || 0, output: Number(d.output) || 0 }
    })
  const total = rows.reduce(
    (a, r) => ({ input: a.input + r.input, output: a.output + r.output }),
    { input: 0, output: 0 },
  )
  return { days: rows, total }
}

/* ---------- HTTP ---------- */

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString('utf8')
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(payload))
}

export function apply(ctx, config = {}) {
  const base = typeof config.basePath === 'string' && config.basePath ? config.basePath : '/dsh-model-routing'

  ctx.inject(['webServer'], (webCtx) => {
    const disposers = []

    disposers.push(
      webCtx.webServer.register({
        kind: 'exact',
        path: `${base}/catalog`,
        handler: async (req, res) => {
          if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
          try {
            const catalog = readCatalog()
            return sendJson(res, 200, catalog)
          } catch (err) {
            return sendJson(res, 500, { error: String(err && err.message ? err.message : err) })
          }
        },
      }),
    )

    disposers.push(
      webCtx.webServer.register({
        kind: 'exact',
        path: `${base}/state`,
        handler: async (req, res) => {
          if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
          try {
            const url = new URL(req.url || '/', 'http://localhost')
            const workspace = url.searchParams.get('workspace') || ''
            const { routing, balances, workspaces } = readConfig()
            const entry = workspace && workspaces[workspace] ? workspaces[workspace] : routing
            const effectiveBalances = workspace && workspaces[workspace] ? (readJson(CONFIG_PATH, {}) || {}).workspaces?.[workspace]?.balances || {} : balances
            return sendJson(res, 200, {
              workspace,
              useDefault: !(workspace && workspaces[workspace]),
              routing: entry,
              defaults: DEFAULT_ROUTING,
              balances: effectiveBalances,
              savedWorkspaces: Object.keys(workspaces),
              catalog: readCatalog(),
              relay: readCalls(),
              local: localUsage(),
              configPath: CONFIG_PATH,
              usagePath: USAGE_PATH,
            })
          } catch (err) {
            return sendJson(res, 500, { error: String(err && err.message ? err.message : err) })
          }
        },
      }),
    )

    disposers.push(
      webCtx.webServer.register({
        kind: 'exact',
        path: `${base}/routing`,
        handler: async (req, res) => {
          if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
          try {
            const body = await readBody(req)
            if (!body || typeof body !== 'object') return sendJson(res, 400, { error: 'invalid body' })
            const raw = readJson(CONFIG_PATH, {}) || {}
            const isV2 = raw && raw.version === 2
            const routing = {}
            for (const key of ROUTE_KEYS) {
              const row = body.routing && body.routing[key]
              if (!row || typeof row.provider !== 'string' || typeof row.model !== 'string') {
                return sendJson(res, 400, { error: `missing route: ${key}` })
              }
              routing[key] = { provider: row.provider.slice(0, 120), model: row.model.slice(0, 120) }
            }
            const balances = {}
            if (body.balances && typeof body.balances === 'object') {
              for (const [k, v] of Object.entries(body.balances)) {
                const num = Number(v)
                if (Number.isFinite(num)) balances[k] = num
              }
            } else {
              Object.assign(balances, (isV2 ? raw.default || {} : raw).balances || {})
            }

            const workspace = typeof body.workspace === 'string' ? body.workspace.slice(0, 400) : ''
            const next = isV2 ? raw : { version: 2, default: { ...normalizeRouting(raw), balances: raw.balances || {} }, workspaces: {} }
            next.version = 2
            next.workspaces = next.workspaces && typeof next.workspaces === 'object' ? next.workspaces : {}
            if (!next.default) next.default = { ...DEFAULT_ROUTING, balances: {} }

            if (workspace) {
              next.workspaces[workspace] = { ...routing, balances }
            } else {
              next.default = { ...routing, balances }
            }
            writeConfig(next)
            return sendJson(res, 200, { ok: true, workspace, routing, balances })
          } catch (err) {
            return sendJson(res, 500, { error: String(err && err.message ? err.message : err) })
          }
        },
      }),
    )

    return () => {
      for (const dispose of disposers) {
        try {
          dispose()
        } catch {
          // 忽略卸载异常
        }
      }
    }
  })
}
