// 模型分工 · Host 侧：配置、用量、模型目录和工作区列表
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
const WORKSPACES_PATH = path.join(os.homedir(), '.dsh', 'storages', 'workspace.json')
const USAGE_PATH = path.join(os.homedir(), '.dsh', 'model-routing-usage.json')
const PROFILES_ROOT = path.join(os.homedir(), '.dsh', 'profiles')
const MAX_LEDGER_BYTES = 20 * 1024 * 1024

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

/* ---------- 模型目录 ---------- */

let runtimeCatalog = new Map()

async function refreshRuntimeCatalog(llm, signal) {
  try {
    const entries = await Promise.all(llm.listProviders().map(async ({ id, name }) => {
      try {
        const models = (await llm.listModels(id)).map((model) => model.id)
        return [id, { displayName: name, models }]
      } catch {
        // 单个提供方的模型目录不可用，跳过本次结果
        return null
      }
    }))

    // 一次替换整份缓存，让已经开始的请求继续读取原快照
    if (!signal.aborted) runtimeCatalog = new Map(entries.filter(Boolean))
  } catch {
    // 提供方列表不可用时沿用上一份缓存
  }
}

function patchLines(text) {
  const lines = []
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const content = raw.trimStart()
    if (!content || content.startsWith('#')) continue
    lines.push({ indent: raw.length - content.length, text: content.trimEnd() })
  }
  return lines
}

// 片段解析只处理目录需要的块式映射、列表和单行标量
function yamlScalar(text) {
  const value = text.trim()
  if (value.startsWith('#')) return ''
  const single = value.match(/^'((?:[^']|'')*)'(?:\s+#.*)?$/)
  if (single) return single[1].replace(/''/g, "'")
  const double = value.match(/^("(?:[^"\\]|\\.)*")(?:\s+#.*)?$/)
  if (double) {
    try {
      return JSON.parse(double[1])
    } catch {
      return double[1].slice(1, -1)
    }
  }
  return value.replace(/\s+#.*$/, '').trimEnd()
}

function yamlField(text) {
  const match = text.match(/^('(?:[^']|'')*'|"(?:[^"\\]|\\.)*"|[^:]+?):(?:[ \t]+(.*))?$/)
  if (!match) return null
  return { key: yamlScalar(match[1]), value: yamlScalar(match[2] || '') }
}

function yamlListItem(text) {
  return text.match(/^-(?:([ \t]+)(.*))?$/)
}

function yamlBlockEnd(lines, index, limit, allowIndentlessList = false) {
  const indent = lines[index].indent
  let end = index + 1
  while (end < limit) {
    const line = lines[end]
    if (line.indent < indent) break
    if (line.indent === indent && !(allowIndentlessList && yamlListItem(line.text))) break
    end++
  }
  return end
}

function* yamlFields(lines) {
  const indent = lines[0]?.indent
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    if (line.indent !== indent || yamlListItem(line.text)) {
      i++
      continue
    }
    const field = yamlField(line.text)
    const end = yamlBlockEnd(lines, i, lines.length, field?.value === '')
    if (field) yield { ...field, children: lines.slice(i + 1, end) }
    i = end
  }
}

function* yamlItems(lines) {
  const indent = lines[0]?.indent
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    const item = line.indent === indent ? yamlListItem(line.text) : null
    if (!item) {
      i++
      continue
    }
    const end = yamlBlockEnd(lines, i, lines.length)
    const children = lines.slice(i + 1, end)
    const content = item[2] || ''
    if (content && !content.startsWith('#')) {
      children.unshift({ indent: indent + 1 + item[1].length, text: content })
    }
    yield { content, children }
    i = end
  }
}

function* namedYamlBlocks(lines, name) {
  for (let i = 0; i < lines.length; i++) {
    const field = yamlField(lines[i].text)
    if (field?.key !== name || field.value !== '') continue
    const end = yamlBlockEnd(lines, i, lines.length, true)
    yield lines.slice(i + 1, end)
    i = end - 1
  }
}

function readProviderFields(fields, mapId = '') {
  let id = mapId
  let displayName = ''
  const models = []
  for (const field of fields) {
    if (field.key === 'id' && !id) id = field.value
    if (field.key === 'displayName' && !displayName && field.value.trim()) {
      displayName = field.value
    }
    if (field.key !== 'models' || field.value !== '') continue
    for (const item of yamlItems(field.children)) {
      const model = !item.content || yamlField(item.content)
        ? [...yamlFields(item.children)].find((entry) => entry.key === 'id')?.value
        : yamlScalar(item.content)
      if (model?.trim()) models.push(model.trim())
    }
  }
  return id.trim() ? { id: id.trim(), displayName, models } : null
}

// providers 支持以提供方 ID 为键的映射，也支持以 id 开头的列表
function parseProviderEntries(lines) {
  const providers = []
  for (const block of namedYamlBlocks(lines, 'providers')) {
    if (!block.length) continue
    if (yamlListItem(block[0].text)) {
      for (const item of yamlItems(block)) {
        const provider = readProviderFields(yamlFields(item.children))
        if (provider) providers.push(provider)
      }
    } else {
      for (const entry of yamlFields(block)) {
        if (entry.value !== '') continue
        const provider = readProviderFields(yamlFields(entry.children), entry.key)
        if (provider) providers.push(provider)
      }
    }
  }
  return providers
}

function readModelPair(fields) {
  let provider = ''
  let model = ''
  for (const field of fields) {
    if (field.key === 'provider') provider = field.value.trim()
    if (field.key === 'model') model = field.value.trim()
  }
  return provider && model ? { id: provider, displayName: '', models: [model] } : null
}

// 内置提供方也会出现在子代理的 allowedModels 里
function parseAllowedModels(lines) {
  const providers = []
  for (const block of namedYamlBlocks(lines, 'allowedModels')) {
    for (const item of yamlItems(block)) {
      const provider = readModelPair(yamlFields(item.children))
      if (provider) providers.push(provider)
    }
  }
  return providers
}

function parseAgentDefaultModel(lines) {
  for (let i = 0; i < lines.length; i++) {
    const item = yamlListItem(lines[i].text)
    const field = item?.[2] ? yamlField(item[2]) : null
    if (field?.key !== 'id' || field.value !== 'agent-default-model') continue

    const end = yamlBlockEnd(lines, i, lines.length)
    const fields = yamlFields(lines.slice(i + 1, end))
    for (const entry of fields) {
      if (entry.key !== 'config' || entry.value !== '') continue
      const provider = readModelPair(yamlFields(entry.children))
      if (provider) return [provider]
    }
    i = end - 1
  }
  return []
}

function mergeProviders(entries, useFallbackName = true) {
  const byId = new Map()
  for (const { id, displayName, models } of entries) {
    if (!byId.has(id)) byId.set(id, { id, displayName: '', models: new Set() })
    const entry = byId.get(id)
    if (!entry.displayName && displayName.trim()) entry.displayName = displayName
    for (const model of models) entry.models.add(model)
  }

  return [...byId.values()]
    .filter((entry) => entry.models.size > 0)
    .map(({ id, displayName, models }) => ({
      id,
      displayName: displayName || (useFallbackName ? id : ''),
      models: [...models],
    }))
}

function parseProvidersFromPatch(text) {
  return mergeProviders(parseProviderEntries(patchLines(text)))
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

async function readLedger() {
  try {
    const flags = fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0)
    const file = await fs.promises.open(LEDGER_PATH, flags)
    try {
      const stat = await file.stat()
      if (!stat.isFile() || stat.size > MAX_LEDGER_BYTES) return null

      // 异步读取，额外探测一个字节，发现文件在读取期间增长时跳过本次快照
      const buffer = Buffer.allocUnsafe(stat.size + 1)
      let offset = 0
      while (offset < buffer.length) {
        const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset)
        if (!bytesRead) break
        offset += bytesRead
      }
      if (offset !== stat.size) return null

      const ledger = JSON.parse(buffer.toString('utf8', 0, offset))
      return isRecord(ledger) && isRecord(ledger.days) ? ledger : null
    } finally {
      await file.close()
    }
  } catch {
    return null
  }
}

function parseLedgerModels(ledger) {
  const byId = new Map()
  let count = 0
  for (const day of Object.values(ledger?.days ?? {})) {
    const pairs = day?.byProviderModel
    if (!isRecord(pairs)) continue
    for (const key of Object.keys(pairs)) {
      const colon = key.indexOf(':')
      if (colon < 1) continue
      const id = key.slice(0, colon)
      const model = key.slice(colon + 1)
      if (!id.trim() || !model.trim()) continue

      // 同一组合跨日只保留一份，统计账本中读到的唯一组合数
      if (!byId.has(id)) byId.set(id, new Set())
      const models = byId.get(id)
      if (models.has(model)) continue
      models.add(model)
      count++
    }
  }

  const providers = [...byId].map(([id, models]) => ({ id, displayName: '', models }))
  return { providers, count }
}

function readProfileCatalog() {
  const files = listPatchFiles()
  const tried = []
  for (const item of files) {
    // 按来源统计合并去重前读到的模型条数
    const counts = { providers: 0, allowedModels: 0, 'agent-default-model': 0 }
    let text
    try {
      text = fs.readFileSync(item.file, 'utf8')
    } catch (err) {
      tried.push({ file: item.file, ok: false, why: String(err && err.message), counts })
      continue
    }

    const lines = patchLines(text)
    const providers = parseProviderEntries(lines)
    const allowed = parseAllowedModels(lines)
    const agentDefault = parseAgentDefaultModel(lines)
    counts.providers = providers.reduce((sum, entry) => sum + entry.models.length, 0)
    counts.allowedModels = allowed.length
    counts['agent-default-model'] = agentDefault.length

    const merged = mergeProviders([...providers, ...allowed, ...agentDefault], false)
    const ok = merged.length > 0
    tried.push({ file: item.file, ok, why: ok ? '' : '三个来源均未读到模型', counts })
    if (ok) return { profile: item.profile, source: item.file, providers: merged, tried }
  }
  return { profile: '', source: '', providers: [], tried }
}

async function readCatalog(ledger, runtimeSnapshot = runtimeCatalog) {
  const catalog = readProfileCatalog()
  if (ledger === undefined) ledger = await readLedger()

  const { providers, count } = parseLedgerModels(ledger)
  catalog.tried.push({
    file: LEDGER_PATH,
    ok: count > 0,
    why: count ? '' : ledger ? '账本未读到模型' : '账本不可用，已跳过',
    counts: { ledger: count },
  })

  if (count && !catalog.source) catalog.source = LEDGER_PATH

  const runtimeProviders = []
  for (const [id, { displayName, models }] of runtimeSnapshot) {
    const file = `llm.listModels(${id})`
    runtimeProviders.push({ id, displayName, models })
    catalog.tried.push({ file, ok: true, why: '', counts: { models: models.length } })
    if (models.length && !catalog.source) catalog.source = file
  }

  catalog.providers = mergeProviders([...catalog.providers, ...providers, ...runtimeProviders])
  return catalog
}

/* ---------- 配置 ---------- */

function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isRoute(row) {
  return Boolean(row && typeof row.provider === 'string' && typeof row.model === 'string')
}

function readRouteOverrides(raw) {
  const routing = {}
  for (const key of ROUTE_KEYS) {
    const row = raw?.[key]
    if (isRoute(row)) routing[key] = { provider: row.provider, model: row.model }
  }
  for (const [legacyKey, keys] of Object.entries(LEGACY_ROUTES)) {
    const row = raw?.[legacyKey]
    if (!isRoute(row)) continue
    for (const key of keys) {
      if (!routing[key]) routing[key] = { provider: row.provider, model: row.model }
    }
  }
  return routing
}

function normalizeRouting(raw) {
  const overrides = readRouteOverrides(raw)
  return Object.fromEntries(ROUTE_KEYS.map((key) => [key, overrides[key] || { ...DEFAULT_ROUTING[key] }]))
}

function readConfig(raw = readJson(CONFIG_PATH, {})) {
  const isV2 = raw?.version === 2
  const defaultEntry = isV2 ? raw.default : raw
  const workspaces = new Map()
  if (isV2 && isRecord(raw.workspaces)) {
    for (const [key, entry] of Object.entries(raw.workspaces)) {
      if (!isRecord(entry)) continue
      workspaces.set(key, {
        routing: readRouteOverrides(entry),
        balances: isRecord(entry.balances) ? entry.balances : {},
      })
    }
  }
  return {
    routing: normalizeRouting(defaultEntry),
    balances: isRecord(defaultEntry?.balances) ? defaultEntry.balances : {},
    workspaces,
  }
}

function writeConfig(payload) {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true })
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8')
}

// 比较时忽略大小写和尾部分隔符，保留路径内部的反斜杠
function workspaceKey(workspace) {
  return workspace.replace(/[\\/]+$/, '').toLowerCase()
}

async function readWorkspaces() {
  try {
    const text = await fs.promises.readFile(WORKSPACES_PATH, 'utf8')
    const table = JSON.parse(text)?.tables?.workspaces
    if (!isRecord(table)) return []

    const workspaces = new Map()
    for (const entry of Object.values(table)) {
      const workspacePath = entry?.path
      if (typeof workspacePath !== 'string' || !workspacePath.trim()) continue
      const key = workspaceKey(workspacePath)
      if (workspaces.has(key)) continue

      // 同时识别两种分隔符，根路径没有末段时沿用原路径
      const stripped = workspacePath.replace(/[\\/]+$/, '')
      const name = /^[A-Za-z]:$/.test(stripped)
        ? workspacePath
        : stripped.split(/[\\/]/).pop() || workspacePath
      workspaces.set(key, { path: workspacePath, name })
    }

    return [...workspaces.values()].sort((a, b) => {
      if (a.path === b.path) return 0
      return a.path < b.path ? -1 : 1
    })
  } catch {
    return []
  }
}

function resolveRouting(config, workspace = '') {
  let entry
  if (workspace) {
    entry = config.workspaces.get(workspace)
    if (!entry) {
      const key = workspaceKey(workspace)
      for (const [savedWorkspace, candidate] of config.workspaces) {
        if (workspaceKey(savedWorkspace) === key) entry = candidate
      }
    }
  }
  return {
    workspace,
    scope: entry ? 'workspace' : 'default',
    overrides: entry ? ROUTE_KEYS.filter((key) => Object.hasOwn(entry.routing, key)) : [],
    routing: { ...config.routing, ...entry?.routing },
    balances: { ...config.balances, ...entry?.balances },
  }
}

function readCurrentRouting(workspace = '') {
  return resolveRouting(readConfig(), workspace)
}

/* ---------- 系统提示与工具 ---------- */

function contextWorkspace(assembleContext) {
  const session = assembleContext?.session
  const candidates = [
    assembleContext?.workspace,
    assembleContext?.cwd,
    assembleContext?.workspacePath,
    session?.workspace,
    session?.cwd,
    session?.workspacePath,
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate) return candidate
    for (const key of ['path', 'cwd', 'root', 'rootPath', 'directory']) {
      if (typeof candidate?.[key] === 'string' && candidate[key]) return candidate[key]
    }
  }
  // session 字符串也可能是会话 ID，仅识别有明确路径前缀的值
  return typeof session === 'string' && /^(?:[\\/]|[A-Za-z]:[\\/]|\.\.?[\\/])/.test(session)
    ? session
    : ''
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

function appendRuntimeModels(text) {
  const prefix = '\n运行时目录中的部分模型：'
  const models = new Set()
  let remaining = 1000 - text.length - prefix.length
  if (remaining <= 0) return text

  // 提示段同步读取缓存，并在剩余长度内保留完整的模型标识
  for (const [provider, entry] of runtimeCatalog) {
    for (const model of entry.models) {
      const label = `${toPromptLine(provider)}/${toPromptLine(model)}`
      if (models.has(label)) continue
      const length = label.length + (models.size ? 1 : 0)
      if (length > remaining) continue
      models.add(label)
      remaining -= length
    }
  }

  return models.size ? `${text}${prefix}${[...models].join('、')}` : text
}

function buildRoutingPrompt(assembleContext) {
  const workspace = contextWorkspace(assembleContext)
  const { routing, scope } = readCurrentRouting(workspace)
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
  if (fullText.length <= 1000) return appendRuntimeModels(fullText)

  const shortFooter = scope === 'workspace'
    ? `${footer}带省略号的条目用 routing_for 查询，并传入当前工作区路径。`
    : `${footer}带省略号的条目用 routing_for 查询完整值。`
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
  const workspace = typeof args?.workspace === 'string' ? args.workspace : ''
  const { routing, scope } = readCurrentRouting(workspace)
  // 每类占一个数组项，整个列表仍序列化成单行 JSON
  const result = task === 'list'
    ? { ok: 1, task, routes: ROUTE_KEYS.map((key) => routingResult(routing, key)) }
    : routingResult(routing, task)
  return JSON.stringify({ ...result, scope }).replace(/[\u0085\u2028\u2029]/g, (char) => {
    return `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`
  })
}

/* ---------- 用量 ---------- */

function readCalls() {
  const data = readJson(USAGE_PATH, { calls: [] })
  const list = Array.isArray(data && data.calls) ? data.calls : []
  const byProvider = Object.create(null)
  let total = { input: 0, output: 0, calls: 0 }
  for (const c of list) {
    const key = String(c.provider || 'unknown')
    if (!byProvider[key]) byProvider[key] = { input: 0, output: 0, calls: 0, models: Object.create(null) }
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

function localUsage(ledger) {
  const days = ledger?.days ?? {}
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

function queryWorkspace(req) {
  const url = new URL(req.url || '/', 'http://localhost')
  return url.searchParams.get('workspace') ?? ''
}

export function apply(ctx, config = {}) {
  const base = typeof config.basePath === 'string' && config.basePath ? config.basePath : '/dsh-model-routing'
  let refreshPrompt
  let refreshRuntime

  ctx.inject(['llm'], (llmCtx) => {
    const llm = llmCtx.llm
    if (!llm) return

    const controller = new AbortController()
    let pending
    const refresh = () => {
      // 并发请求复用正在进行的刷新
      pending ??= refreshRuntimeCatalog(llm, controller.signal).finally(() => {
        pending = undefined
      })
      return pending
    }

    refreshRuntime = refresh
    void refresh()

    return () => {
      controller.abort()
      refreshRuntime = undefined
      runtimeCatalog = new Map()
    }
  })

  if (config.injectPrompt !== false) {
    ctx.inject(['systemPrompt'], (promptCtx) => {
      const systemPrompt = promptCtx.systemPrompt
      if (!systemPrompt) return

      let disposeSection
      const syncSection = () => {
        const { routing, workspaces } = readConfig()
        const hasRoutes = ROUTE_KEYS.some((key) => isConfigured(routing[key]))
          || [...workspaces.values()].some((entry) => Object.values(entry.routing).some(isConfigured))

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

      // 保存后立即同步注册状态，也检测插件外部对配置文件的修改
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
        workspace: { type: 'string', required: false, description: '工作区路径，可省略。省略时查询默认分工。' },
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
            const runtimeSnapshot = runtimeCatalog
            void refreshRuntime?.()
            const catalog = await readCatalog(undefined, runtimeSnapshot)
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
        path: `${base}/workspaces`,
        handler: async (req, res) => {
          if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
          return sendJson(res, 200, { ok: true, workspaces: await readWorkspaces() })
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
            const runtimeSnapshot = runtimeCatalog
            void refreshRuntime?.()
            const activeWorkspace = queryWorkspace(req)
            const current = readConfig()
            const effective = resolveRouting(current, activeWorkspace)
            const hasWorkspaceOverride = effective.scope === 'workspace'
            // 目录和本地用量共享同一次账本读取
            const [ledger, workspaces] = await Promise.all([readLedger(), readWorkspaces()])
            return sendJson(res, 200, {
              ...effective,
              activeWorkspace,
              hasWorkspaceOverride,
              useDefault: !hasWorkspaceOverride,
              defaults: DEFAULT_ROUTING,
              savedWorkspaces: [...current.workspaces.keys()],
              workspaces,
              catalog: await readCatalog(ledger, runtimeSnapshot),
              relay: readCalls(),
              local: localUsage(ledger),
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
          if (req.method !== 'GET' && req.method !== 'POST') {
            return sendJson(res, 405, { error: 'method not allowed' })
          }
          try {
            if (req.method === 'GET') {
              return sendJson(res, 200, readCurrentRouting(queryWorkspace(req)))
            }

            const body = await readBody(req)
            if (!isRecord(body)) return sendJson(res, 400, { error: 'invalid body' })
            if (body.workspace !== undefined && typeof body.workspace !== 'string') {
              return sendJson(res, 400, { error: 'invalid workspace' })
            }
            if (!isRecord(body.routing)) return sendJson(res, 400, { error: 'invalid routing' })

            const workspace = body.workspace || ''
            const routing = {}
            // 默认分工仍须提供五类，工作区提交的条目替换该工作区的覆盖
            for (const key of ROUTE_KEYS) {
              if (workspace && !Object.hasOwn(body.routing, key)) continue
              const row = body.routing[key]
              if (!isRoute(row)) return sendJson(res, 400, { error: `missing route: ${key}` })
              routing[key] = { provider: row.provider.slice(0, 120), model: row.model.slice(0, 120) }
            }

            const raw = readJson(CONFIG_PATH, {}) || {}
            const current = readConfig(raw)
            const next = raw.version === 2 ? raw : { version: 2 }
            if (!isRecord(next.default)) next.default = { ...current.routing, balances: current.balances }
            next.workspaces = Object.assign(
              Object.create(null),
              isRecord(next.workspaces) ? next.workspaces : {},
            )

            let balances = current.balances
            if (workspace) {
              const key = workspaceKey(workspace)
              let previousKey = Object.hasOwn(next.workspaces, workspace) ? workspace : undefined
              for (const saved of Object.keys(next.workspaces)) {
                if (workspaceKey(saved) !== key) continue
                previousKey ??= saved
                delete next.workspaces[saved]
              }
              balances = current.workspaces.get(previousKey)?.balances || {}
            }
            if (isRecord(body.balances)) {
              balances = Object.create(null)
              for (const [key, value] of Object.entries(body.balances)) {
                const num = Number(value)
                if (Number.isFinite(num)) balances[key] = num
              }
            }

            if (workspace) {
              next.workspaces[workspace] = { ...routing, balances }
            } else {
              next.default = { ...routing, balances }
            }
            writeConfig(next)

            if (refreshPrompt) {
              try {
                refreshPrompt()
              } catch {
                // 提示段同步失败时仍返回实际的保存结果
              }
            }
            return sendJson(res, 200, { ok: true, ...resolveRouting(readConfig(next), workspace) })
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
