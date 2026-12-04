// 模型分工 · Host 侧：配置、用量、模型目录（从 DSH 配置里读 provider/model）
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const req = createRequire(import.meta.url)
let defineTool
try {
  const m = req('@deepseek-ai/dsh-tools')
  if (typeof m.defineTool === 'function') defineTool = m.defineTool
} catch {
  // 兼容未安装工具定义模块的环境
}
if (!defineTool) defineTool = (x) => x

export const inject = ['tools']

const CONFIG_PATH = path.join(os.homedir(), '.dsh', 'model-routing.json')
const LEDGER_PATH = path.join(os.homedir(), '.dsh', 'storages', 'cost-meter', 'ledger.json')
const USAGE_PATH = path.join(os.homedir(), '.dsh', 'model-routing-usage.json')
const PROFILES_ROOT = path.join(os.homedir(), '.dsh', 'profiles')

const ROUTE_KEYS = ['planning', 'code', 'image', 'review', 'execute']

const ROUTE_LABELS = {
  planning: '规划与文案',
  code: '写代码',
  image: '出图',
  review: '看图审错',
  execute: '决策与执行',
}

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

// 极简 YAML 片段解析：认 providers 下的两种写法
//   写法 A（DSH 自己的 patch 用这种）：
//     providers:
//       uuapi-gpt:
//         displayName: UUAPI GPT
//         models:
//           - id: gpt-6.2-sol
//   写法 B（有些版本 / 手写配置用这种）：
//     providers:
//       - id: uuapi-gpt
//         displayName: UUAPI GPT
//         models:
//           - gpt-6.2-sol
// 缩进不写死：以 providers: 之后第一行的缩进为准。
function parseProvidersFromPatch(text) {
  const lines = text.split(/\r?\n/)
  const providers = []
  const indentOf = (line) => line.match(/^ */)[0].length

  let i = 0
  while (i < lines.length) {
    if (!/^\s*providers:\s*$/.test(lines[i])) {
      i++
      continue
    }

    const providersIndent = indentOf(lines[i])
    let childIndent = -1
    let current = null
    let inModels = false
    let modelIndent = -1
    i++

    for (; i < lines.length; i++) {
      const raw = lines[i]
      if (!raw.trim() || raw.trim().startsWith('#')) continue
      const indent = indentOf(raw)

      if (indent <= providersIndent) break
      if (childIndent < 0) childIndent = indent
      if (indent < childIndent) break

      const listForm = raw.match(/^\s*-\s*id:\s*['"]?([A-Za-z0-9_.-]+)['"]?\s*$/)
      const mapForm = indent === childIndent ? raw.match(/^\s*([A-Za-z0-9_.-]+):\s*$/) : null
      if (listForm || mapForm) {
        const id = (listForm ? listForm[1] : mapForm[1]).trim()
        if (!providers.some((x) => x.id === id)) {
          current = { id, displayName: id, models: [] }
          providers.push(current)
        } else {
          current = providers.find((x) => x.id === id)
        }
        inModels = false
        continue
      }
      if (!current) continue

      const nameMatch = raw.match(/^\s*displayName:\s*(.+?)\s*$/)
      if (nameMatch) {
        current.displayName = nameMatch[1].replace(/^['"]|['"]$/g, '')
        continue
      }
      if (/^\s*models:\s*$/.test(raw)) {
        inModels = true
        modelIndent = indent
        continue
      }
      if (inModels) {
        if (indent <= modelIndent) {
          inModels = false
          continue
        }
        const idForm = raw.match(/^\s*-\s*id:\s*['"]?([A-Za-z0-9_.:/ -]+?)['"]?\s*$/)
        const plainForm = raw.match(/^\s*-\s*['"]?([A-Za-z0-9_.:/ -]+?)['"]?\s*$/)
        const hit = idForm || plainForm
        if (hit) {
          const model = hit[1].trim()
          if (model && !current.models.includes(model)) current.models.push(model)
        }
      }
    }
  }

  return providers.filter((p) => p.models.length > 0)
}

function readCatalog() {
  const files = listPatchFiles()
  const tried = []
  for (const item of files) {
    let text = ''
    try {
      text = fs.readFileSync(item.file, 'utf8')
    } catch (err) {
      tried.push({ file: item.file, ok: false, why: String(err && err.message) })
      continue
    }
    if (!text.includes('llm-pi-ai') && !text.includes('allowedModels') && !text.includes('providers:')) {
      tried.push({ file: item.file, ok: false, why: '没有 providers / allowedModels' })
      continue
    }
    const providers = parseProvidersFromPatch(text)
    const allowed = parseAllowedModels(text)
    const merged = mergeAllowedModels(providers, allowed)
    tried.push({ file: item.file, ok: merged.length > 0, why: '' })
    if (merged.length > 0) {
      return { profile: item.profile, source: item.file, providers: merged, tried }
    }
  }
  return { profile: '', source: '', providers: [], tried }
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

/* ---------- 系统提示与工具 ---------- */

// 两个 agent 接口共用默认路由，工具参数只接收任务类型。
function readCurrentRouting() {
  return readConfig().routing
}

function isConfigured(row) {
  return Boolean(row && row.provider.trim() && row.model.trim())
}

function toPromptLine(value) {
  return value.replace(/[\r\n\v\f\u0085\u2028\u2029]+/g, ' ').trim()
}

function clipPromptValue(value, limit) {
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value
}

function buildRoutingPrompt() {
  const routing = readCurrentRouting()
  const keys = ROUTE_KEYS.filter((key) => isConfigured(routing[key]))
  if (!keys.length) return ''

  const header = '【模型分工】按任务选模型，不要一律用默认模型：'
  const footer = '用 subagent 时把 provider/model 传进去；当前任务不属于这五类就用默认模型。'
  const rows = keys.map((key) => ({
    prefix: `- ${ROUTE_LABELS[key]} → `,
    provider: toPromptLine(routing[key].provider),
    model: toPromptLine(routing[key].model),
  }))
  const lines = rows.map(({ prefix, provider, model }) => `${prefix}${provider}/${model}`)
  const fullText = [header, ...lines, footer].join('\n')
  if (fullText.length <= 1000) return fullText

  const shortFooter = `${footer}带省略号的条目用 routing_for 查询完整值。`
  const fixedLength = header.length + shortFooter.length + rows.length + 1
  const lineLimit = Math.floor((1000 - fixedLength) / rows.length)
  const shortLines = rows.map(({ prefix, provider, model }) => {
    const budget = lineLimit - prefix.length - 1
    const providerLimit = Math.min(provider.length, Math.max(Math.floor(budget / 2), budget - model.length))
    const modelLimit = budget - providerLimit
    return `${prefix}${clipPromptValue(provider, providerLimit)}/${clipPromptValue(model, modelLimit)}`
  })
  return [header, ...shortLines, shortFooter].join('\n')
}

function routingResult(routing, task) {
  if (!ROUTE_KEYS.includes(task)) return { ok: 0, error: 'unknown_task', task: task.slice(0, 120) }
  const row = routing[task]
  if (!isConfigured(row)) return { ok: 0, error: 'not_configured', task }
  return { ok: 1, task, provider: row.provider, model: row.model }
}

function routingToolText(args) {
  const task = typeof args?.task === 'string' ? args.task : ''
  const routing = readCurrentRouting()
  // 每类占一个数组项，整个列表仍序列化成单行 JSON。
  const result = task === 'list'
    ? { ok: 1, task, routes: ROUTE_KEYS.map((key) => routingResult(routing, key)) }
    : routingResult(routing, task)
  return JSON.stringify(result).replace(/[\u0085\u2028\u2029]/g, (char) => {
    return `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`
  })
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
  let refreshPrompt

  if (config.injectPrompt !== false) {
    ctx.inject(['systemPrompt'], (promptCtx) => {
      const systemPrompt = promptCtx.systemPrompt
      if (!systemPrompt) return

      let disposeSection
      const syncSection = () => {
        const routing = readCurrentRouting()
        const hasRoutes = ROUTE_KEYS.some((key) => isConfigured(routing[key]))

        if (hasRoutes && !disposeSection) {
          disposeSection = systemPrompt.section({
            name: 'dsh-model-routing',
            order: 60,
            text: buildRoutingPrompt,
          })
        } else if (!hasRoutes && disposeSection) {
          disposeSection()
          disposeSection = undefined
        }
      }

      // 保存后立即同步注册状态，也检测插件外部对配置文件的修改。
      syncSection()
      fs.watchFile(CONFIG_PATH, { persistent: false, interval: 250 }, syncSection)
      refreshPrompt = syncSection

      return () => {
        refreshPrompt = undefined
        fs.unwatchFile(CONFIG_PATH, syncSection)
        if (disposeSection) disposeSection()
      }
    })
  }

  ctx.inject(['tools'], (toolsCtx) => {
    if (!toolsCtx.tools) return

    const dispose = toolsCtx.tools.register(defineTool({
      name: 'routing_for',
      description: '任务确实需要交给别的模型时（如写代码、出图、审图），先查该任务的路由，再把返回的 provider/model 传给 subagent。小事直接处理，避免过度分工。',
      parameters: {
        task: { type: 'string', description: '任务类型：planning | code | image | review | execute | list。list 查询全部五类。' },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { text: { type: 'string', required: true } },
        },
        render: (_args, value) => [{ type: 'text', text: value.text }],
      },
      async execute(args) {
        return { text: routingToolText(args) }
      },
    }))

    if (typeof dispose === 'function') return dispose
  })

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
            if (!workspace && refreshPrompt) {
              try {
                refreshPrompt()
              } catch {
                // 提示段同步失败时仍返回实际的保存结果
              }
            }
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

export { readCatalog, parseProvidersFromPatch }
``