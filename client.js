// 模型分工：浏览器侧。在主侧栏和设置页提供入口。
window.__ModuleLoader__.load({
  id: 'dsh-model-routing',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect } = React

    const BASE = '/dsh-model-routing'
    const PANEL = 'model-routing'
    const LABEL = '模型分工'

    function ModelRouting() {
  const STRINGS = {
    zh: {
      title: '模型分工',
      lead: '为五类任务分别指定模型，并查看各家用量与余额。',
      tasks: '任务分工',
      save: '保存',
      saving: '保存中…',
      saved: '已保存',
      restoreDefaults: '恢复默认',
      loading: '加载中…',
      ready: '就绪',
      notLoaded: '未加载',
      unsavedChanges: '有未保存修改',
      emptyCatalog: '还没在 DSH 里配置模型提供方。请在设置 → 模型里添加，或手动填写。',
      addManual: '手动添加',
      manualPlaceholder: 'provider/model',
      noLongerConfigured: '已不存在',
      missingModelSuffix: (label) => `（${label}）`,
      usageAndBalance: '用量与余额',
      routedUsage: '中转用量',
      provider: '提供方',
      calls: '调用次数',
      input: '输入',
      output: '输出',
      balance: '手记余额',
      date: '日期',
      noRoutedUsage: '尚未使用分身模型',
      localTitle: '本机（deepseek）最近 7 天',
      balanceNote: '余额中转站不提供接口，由你手填；用量来自本机记录的调用日志。',
      readConfigError: '读不到配置：',
      saveFailed: '保存失败：',
      invalidResponse: '响应无效',
      errorSeparator: '；',
      planningLabel: '规划与文案',
      planningHint: '长文论证、写说明稿、审改文字。',
      codeLabel: '写代码',
      codeHint: '写脚本、改配置、生成图表的代码。',
      imageLabel: '出图',
      imageHint: '生成或改写图片、封面、插图；不写代码。',
      reviewLabel: '看图审错',
      reviewHint: '检查图纸、界面和版面，指出问题。',
      executeLabel: '决策与执行',
      executeHint: '唯一能改文件、运行脚本并做最终验证。',
    },
    en: {
      title: 'Model routing',
      lead: 'Pick a model for each of the five kinds of work, and check usage and balance.',
      tasks: 'Model per task',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      restoreDefaults: 'Restore defaults',
      loading: 'Loading…',
      ready: 'Ready',
      notLoaded: 'Not loaded',
      unsavedChanges: 'Unsaved changes',
      emptyCatalog: 'No model provider is configured in DSH yet. Add one in Settings → Models, or fill it in by hand.',
      addManual: 'Add by hand',
      manualPlaceholder: 'provider/model',
      noLongerConfigured: 'no longer configured',
      missingModelSuffix: (label) => ` (${label})`,
      usageAndBalance: 'Usage and balance',
      routedUsage: 'Routed usage',
      provider: 'Provider',
      calls: 'Calls',
      input: 'Input',
      output: 'Output',
      balance: 'Balance',
      date: 'Date',
      noRoutedUsage: 'No routed model used yet',
      localTitle: 'This machine (deepseek), last 7 days',
      balanceNote: 'Relays expose no balance API, so balances are typed in by hand; usage comes from the local call log.',
      readConfigError: 'Could not read config: ',
      saveFailed: 'Save failed: ',
      invalidResponse: 'Invalid response',
      errorSeparator: '; ',
      planningLabel: 'Planning and writing',
      planningHint: 'Long arguments, documentation, editing prose.',
      codeLabel: 'Code',
      codeHint: 'Scripts, configuration changes, chart-generating code.',
      imageLabel: 'Images',
      imageHint: 'Generate or edit images, covers and illustrations; no code.',
      reviewLabel: 'Review',
      reviewHint: 'Inspect drawings, interfaces and layouts, and name the problems.',
      executeLabel: 'Execution',
      executeHint: 'The only role that edits files, runs scripts and verifies the result.',
    },
  }

  const lang = (() => {
    try {
      const htmlLang = document.documentElement.getAttribute('lang') || ''
      if (htmlLang) return htmlLang.toLowerCase().startsWith('zh') ? 'zh' : 'en'
    } catch {}
    try {
      const nav = navigator.language || ''
      return nav.toLowerCase().startsWith('zh') ? 'zh' : 'en'
    } catch {}
    return 'en'
  })()
  const t = STRINGS[lang] || STRINGS.en

  const React = require('react')
  const h = React.createElement
  const { useEffect, useRef, useState } = React
  const base = '/dsh-model-routing'
  const routes = [
    { key: 'planning', label: t.planningLabel, hint: t.planningHint },
    { key: 'code', label: t.codeLabel, hint: t.codeHint },
    { key: 'image', label: t.imageLabel, hint: t.imageHint },
    { key: 'review', label: t.reviewLabel, hint: t.reviewHint },
    { key: 'execute', label: t.executeLabel, hint: t.executeHint },
  ]
  const styles = {
    wrap: {
      boxSizing: 'border-box',
      width: '100%',
      maxWidth: 760,
      padding: '18px 22px',
      fontSize: 13,
      lineHeight: 1.7,
    },
    title: { fontSize: 17, fontWeight: 600, margin: '0 0 6px' },
    badge: { fontSize: 11, opacity: 0.6, marginBottom: 10 },
    section: { marginTop: 18 },
    sectionTitle: { fontSize: 13, fontWeight: 600, margin: '0 0 8px' },
    row: {
      display: 'grid',
      gridTemplateColumns: '110px minmax(0, 1fr)',
      alignItems: 'center',
      gap: 12,
      padding: '8px 0',
      borderBottom: '1px solid rgba(127,127,127,0.18)',
    },
    label: { fontWeight: 500 },
    hint: { opacity: 0.62, fontSize: 12, marginTop: 2 },
    field: {
      boxSizing: 'border-box',
      width: '100%',
      maxWidth: 320,
      padding: '5px 8px',
      borderRadius: 6,
      border: '1px solid rgba(127,127,127,0.35)',
      background: 'transparent',
      color: 'inherit',
      fontSize: 12.5,
    },
    actions: { marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
    button: {
      padding: '6px 14px',
      borderRadius: 6,
      border: '1px solid rgba(127,127,127,0.4)',
      background: 'rgba(127,127,127,0.10)',
      color: 'inherit',
      fontSize: 12.5,
    },
    muted: { opacity: 0.65, fontSize: 12 },
    error: { color: '#df8b7c', fontSize: 12 },
    table: { width: '100%', borderCollapse: 'collapse', fontSize: 12 },
    th: { textAlign: 'left', fontWeight: 500, opacity: 0.65, padding: '4px 6px' },
    td: { padding: '4px 6px', borderTop: '1px solid rgba(127,127,127,0.15)' },
  }

  const [catalog, setCatalog] = useState(null)
  const [server, setServer] = useState(null)
  const [draft, setDraft] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(null)
  const [manualText, setManualText] = useState('')
  const [manualModels, setManualModels] = useState([])
  const saveRequest = useRef(null)

  async function request(path, options) {
    const response = await fetch(base + path, {
      credentials: 'same-origin',
      ...options,
    })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    return response.json()
  }

  useEffect(() => {
    const controller = new AbortController()
    const options = { cache: 'no-store', signal: controller.signal }

    async function load() {
      const [catalogResult, stateResult] = await Promise.allSettled([
        request('/catalog', options),
        request('/state', options),
      ])
      if (controller.signal.aborted) return

      if (catalogResult.status === 'fulfilled') {
        setCatalog(catalogResult.value.providers)
      }
      if (stateResult.status === 'fulfilled') {
        const data = stateResult.value
        setServer(data)
        setDraft({ routing: data.routing, balances: data.balances })
      }

      const failures = [
        ['/catalog', catalogResult],
        ['/state', stateResult],
      ].filter(([, result]) => result.status === 'rejected')
      if (failures.length) {
        setLoadError(t.readConfigError + failures.map(([path, result]) =>
          path + ' ' + (result.reason?.message || String(result.reason)),
        ).join(t.errorSeparator))
      }
      setLoading(false)
    }

    load()
    return () => {
      controller.abort()
      saveRequest.current?.abort()
      saveRequest.current = null
    }
  }, [])

  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setSaved(null), 2000)
    return () => clearTimeout(timer)
  }, [saved])

  const busy = loading || saving
  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
  const serverBalances = server?.balances ?? {}
  const draftBalances = draft?.balances ?? {}
  const balanceNames = Object.keys(draftBalances)
  const dirty = Boolean(draft && server && (
    routes.some(({ key }) =>
      draft.routing[key]?.provider !== server.routing[key]?.provider ||
      draft.routing[key]?.model !== server.routing[key]?.model,
    ) ||
    balanceNames.length !== Object.keys(serverBalances).length ||
    balanceNames.some((name) =>
      !hasOwn(serverBalances, name) || draftBalances[name] !== serverBalances[name],
    )
  ))

  function updateDraft(update) {
    if (busy || saveRequest.current || !draft) return
    setDraft(update)
    setSaved(null)
  }

  async function save() {
    if (busy || saveRequest.current || !draft) return
    const controller = new AbortController()
    saveRequest.current = controller
    setSaving(true)
    setSaved(null)
    setSaveError('')

    try {
      const data = await request('/routing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routing: draft.routing, balances: draft.balances }),
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      if (data.ok !== true || !data.routing || !data.balances) {
        throw new Error(data.error || t.invalidResponse)
      }
      const readback = { routing: data.routing, balances: data.balances }
      setServer((previous) => ({ ...previous, ...readback }))
      setDraft(readback)
      setSaved(readback)
    } catch (error) {
      if (!controller.signal.aborted) {
        setSaveError(t.saveFailed + (error?.message || String(error)))
      }
    } finally {
      if (saveRequest.current === controller) {
        saveRequest.current = null
        setSaving(false)
      }
    }
  }

  const groups = new Map()
  for (const provider of catalog ?? []) {
    groups.set(provider.id, {
      label: provider.displayName || provider.id,
      models: new Set(provider.models),
    })
  }

  const catalogEmpty = catalog !== null &&
    !Array.from(groups.values()).some(({ models }) => models.size > 0)

  for (const { provider, model } of manualModels) {
    if (!groups.has(provider)) {
      groups.set(provider, { label: provider, models: new Set() })
    }
    groups.get(provider).models.add(model)
  }

  const modelValue = ({ provider, model }) => provider + '|' + model
  const hasModel = ({ provider, model }) => groups.get(provider)?.models.has(model)
  const modelsByValue = new Map()
  const groupOptions = []
  for (const [provider, { label, models }] of groups) {
    if (!models.size) continue
    const options = Array.from(models, (model) => {
      const selection = { provider, model }
      const value = modelValue(selection)
      modelsByValue.set(value, selection)
      return h('option', { key: model, value }, model)
    })
    groupOptions.push(h('optgroup', { key: provider, label }, ...options))
  }

  const separator = manualText.indexOf('/')
  const manualProvider = separator < 0 ? '' : manualText.slice(0, separator).trim()
  const manualModel = separator < 0 ? '' : manualText.slice(separator + 1).trim()
  const canAddManual = Boolean(manualProvider && manualModel)

  function addManual() {
    if (busy || saveRequest.current || !canAddManual) return
    setManualModels((previous) => {
      if (previous.some(({ provider, model }) =>
        provider === manualProvider && model === manualModel,
      )) return previous
      return [...previous, { provider: manualProvider, model: manualModel }]
    })
    setManualText('')
  }

  function renderRoute({ key, label, hint }) {
    const emptySelection = { provider: '', model: '' }
    const current = draft?.routing?.[key] ?? emptySelection
    const configured = server?.routing?.[key] ?? emptySelection
    const options = new Map(modelsByValue)
    options.set('', emptySelection)

    const missingOptions = []
    for (const selection of [current, configured]) {
      if ((!selection.provider && !selection.model) || hasModel(selection)) continue
      const value = modelValue(selection)
      if (options.has(value)) continue
      options.set(value, selection)
      missingOptions.push(h('option', { key: value, value },
        selection.provider + ' / ' + selection.model +
        (catalog === null ? '' : t.missingModelSuffix(t.noLongerConfigured)),
      ))
    }

    return h('label', { key, style: styles.row },
      h('span', null,
        h('span', { style: styles.label }, label),
        h('span', { style: { ...styles.hint, display: 'block' } }, hint),
      ),
      h('select', {
        style: styles.field,
        'aria-label': label,
        value: current.provider || current.model ? modelValue(current) : '',
        disabled: busy || !draft || groupOptions.length === 0,
        onChange: (event) => {
          const selection = options.get(event.target.value)
          if (!selection) return
          updateDraft((previous) => ({
            ...previous,
            routing: { ...previous.routing, [key]: selection },
          }))
        },
      },
      h('option', { value: '' }, '—'),
      ...missingOptions,
      ...groupOptions),
    )
  }

  function fmt(number) {
    if (!number) return '0'
    if (number >= 1e6) return (number / 1e6).toFixed(2) + 'M'
    if (number >= 1e3) return (number / 1e3).toFixed(1) + 'k'
    return String(number)
  }

  function table(label, columns, rows) {
    return h('table', { style: styles.table, 'aria-label': label },
      h('thead', null, h('tr', null,
        ...columns.map((column) =>
          h('th', { key: column, scope: 'col', style: styles.th }, column),
        ),
      )),
      h('tbody', null, ...rows),
    )
  }

  const relay = server?.relay?.byProvider ?? {}
  const relayUsageNames = Object.keys(relay)
  const relayNames = Array.from(new Set([...relayUsageNames, ...Object.keys(serverBalances)]))
  const relayRows = relayNames.map((name) => {
    const row = hasOwn(relay, name) ? relay[name] : undefined
    return h('tr', { key: name },
      h('td', { style: styles.td }, name),
      h('td', { style: styles.td }, String(row?.calls ?? 0)),
      h('td', { style: styles.td }, fmt(row?.input)),
      h('td', { style: styles.td }, fmt(row?.output)),
      h('td', { style: styles.td },
        h('input', {
          type: 'number',
          step: 'any',
          'aria-label': name + ' ' + t.balance,
          style: { ...styles.field, maxWidth: 110, padding: '2px 6px' },
          value: hasOwn(draftBalances, name) ? draftBalances[name] : '',
          disabled: busy || !draft,
          onChange: (event) => {
            const { value, valueAsNumber, validity } = event.target
            if (validity.badInput || (value !== '' && !Number.isFinite(valueAsNumber))) return
            updateDraft((previous) => {
              const balances = { ...previous.balances, [name]: valueAsNumber }
              if (value === '') delete balances[name]
              return { ...previous, balances }
            })
          },
        }),
      ),
    )
  })

  const localTitle = t.localTitle
  const localRows = (server?.local?.days ?? []).slice()
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 7)
    .map((row) => h('tr', { key: row.date },
      h('td', { style: styles.td }, row.date),
      h('td', { style: styles.td }, fmt(row.input)),
      h('td', { style: styles.td }, fmt(row.output)),
    ))

  return h('div', { style: styles.wrap },
    h('h2', { style: styles.title }, t.title),
    h('div', { style: styles.muted }, t.lead),
    h('div', { style: styles.badge, role: 'status' },
      'v1.0.0 · ' + (loading ? t.loading : catalog !== null && draft ? t.ready : t.notLoaded),
    ),

    h('div', { style: styles.section },
      h('div', { style: styles.sectionTitle }, t.tasks),
      ...routes.map(renderRoute),
      catalogEmpty ? h('div', { style: { marginTop: 10 } },
        h('div', { style: styles.muted }, t.emptyCatalog),
        h('div', { style: styles.actions },
          h('input', {
            type: 'text',
            placeholder: t.manualPlaceholder,
            'aria-label': t.manualPlaceholder,
            style: styles.field,
            value: manualText,
            disabled: busy,
            onChange: (event) => setManualText(event.target.value),
          }),
          h('button', {
            type: 'button',
            style: styles.button,
            disabled: busy || !canAddManual,
            onClick: addManual,
          }, t.addManual),
        ),
      ) : null,
    ),

    h('div', { style: styles.actions },
      h('button', {
        type: 'button',
        style: styles.button,
        onClick: save,
        disabled: busy || !draft,
      }, saving ? t.saving : t.save),
      dirty ? h('span', { style: { fontSize: 12, opacity: 0.7 } }, t.unsavedChanges) : null,
      h('button', {
        type: 'button',
        style: styles.button,
        disabled: busy || !draft || !server?.defaults,
        onClick: () => {
          if (server?.defaults) {
            updateDraft((previous) => ({ ...previous, routing: server.defaults }))
          }
        },
      }, t.restoreDefaults),
      saved ? h('span', { style: styles.muted, role: 'status' }, t.saved) : null,
    ),
    loadError ? h('div', { style: styles.error, role: 'alert' }, loadError) : null,
    saveError ? h('div', { style: styles.error, role: 'alert' }, saveError) : null,

    h('div', { style: styles.section },
      h('div', { style: styles.sectionTitle }, t.usageAndBalance),
      table(t.routedUsage, [t.provider, t.calls, t.input, t.output, t.balance], relayRows),
      server && relayUsageNames.length === 0
        ? h('div', { style: styles.muted }, t.noRoutedUsage)
        : null,
      h('div', { style: { marginTop: 12 } },
        h('div', { style: { ...styles.muted, marginBottom: 4 } }, localTitle),
        table(localTitle, [t.date, t.input, t.output], localRows),
      ),
      h('div', { style: { ...styles.muted, marginTop: 8 } }, t.balanceNote),
    ),
  )
}

    function SectionIcon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 20, height: 20, 'aria-hidden': true,
        style: { display: 'block' },
      },
        h('path', {
          d: 'M4 6h6v5H4zM14 6h6v5h-6zM4 13h6v5H4zM14 13h6v5h-6z',
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round',
        }),
      )
    }

    return {
      inject: ['slots', 'uiWorkspace'],
      apply(ctx) {
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: PANEL,
          order: 45,
        }, SectionIcon))
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: PANEL,
          order: 45,
          label: LABEL,
        }, ModelRouting))

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL,
          order: 35,
          label: () => LABEL,
        }, SectionIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL,
        }, ModelRouting))
      },
    }
  },
})
