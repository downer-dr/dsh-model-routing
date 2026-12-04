// 模型分工：浏览器侧。在主侧栏和设置页提供入口。
window.__ModuleLoader__.load({
  id: 'dsh-model-routing',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    // 原生下拉的选项由浏览器自己画：底色跟系统/页面配色走，文字却继承主题色。
    // 主题跟着系统变，所以每次渲染时现算一次，深色/浅色各给一套可读的颜色。
    function isDarkTheme() {
      try {
        const bg = getComputedStyle(document.body).backgroundColor
        const parts = bg.match(/[0-9]+/g)
        if (!parts || parts.length < 3) return true
        const r = Number(parts[0])
        const g = Number(parts[1])
        const b = Number(parts[2])
        return (r * 299 + g * 587 + b * 114) / 1000 < 128
      } catch {
        return true
      }
    }

    function optionStyle() {
      return isDarkTheme()
        ? { color: '#f2f2f2', background: '#1f1f1f' }
        : { color: '#1b1b1b', background: '#ffffff' }
    }

    const BASE = '/dsh-model-routing'
    const PANEL = 'model-routing'
    const LABEL = '模型分工'
    const WORKSPACE_KEY = 'dsh-model-routing:workspace'
    const ROUTE_KEYS = ['planning', 'code', 'image', 'review', 'execute']
    const EMPTY_MODEL = { provider: '', model: '' }

    const STRINGS = {
      zh: {
        title: '模型分工',
        lead: '为五类任务分别指定模型，并查看各家用量与余额。',
        workspace: '工作区',
        defaultWorkspace: '默认（所有工作区）',
        currentWorkspace: '当前工作区',
        customWorkspace: '自定义路径',
        workspaceDefault: '默认（所有工作区）',
        workspaceCustom: '自定义路径…',
        workspacePath: '工作区路径',
        enterWorkspace: '请输入工作区路径。',
        viewingDefault: '当前：默认',
        viewingWorkspace: (path, count) => `当前：${path}（覆盖 ${count} 项）`,
        workspaceOverride: '该工作区有覆盖',
        clearWorkspace: '清除本工作区覆盖',
        tasks: '任务分工',
        save: '保存',
        saving: '保存中…',
        saved: '已保存',
        restoreDefaults: '恢复默认',
        loading: '加载中…',
        ready: '就绪',
        notLoaded: '未加载',
        unsavedChanges: '有未保存修改',
        emptyCatalog: '没读到 DSH 的模型列表（已保存的配置仍可用，也可以手动填写）',
        addManual: '手动添加',
        manualPlaceholder: 'provider/model',
        noLongerConfigured: '不在当前列表',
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
        workspace: 'Workspace',
        defaultWorkspace: 'Default (all workspaces)',
        currentWorkspace: 'Current workspace',
        customWorkspace: 'Custom path',
        workspaceDefault: 'Default (all workspaces)',
        workspaceCustom: 'Custom path…',
        workspacePath: 'Workspace path',
        enterWorkspace: 'Enter a workspace path.',
        viewingDefault: 'Current: Default',
        viewingWorkspace: (path, count) =>
          `Current: ${path} (${count} ${count === 1 ? 'override' : 'overrides'})`,
        workspaceOverride: 'This workspace has overrides',
        clearWorkspace: 'Clear workspace overrides',
        tasks: 'Model per task',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved',
        restoreDefaults: 'Restore defaults',
        loading: 'Loading…',
        ready: 'Ready',
        notLoaded: 'Not loaded',
        unsavedChanges: 'Unsaved changes',
        emptyCatalog: 'Could not read the DSH model list. Saved settings still work, and you can enter models by hand.',
        addManual: 'Add by hand',
        manualPlaceholder: 'provider/model',
        noLongerConfigured: 'not in the current list',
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
        padding: '6px 10px',
        borderRadius: 10,
        border: '1px solid rgba(127,127,127,0.28)',
        outline: 'none',
        background: 'transparent',
        color: 'inherit',
        fontSize: 12.5,
        lineHeight: 1.5,
      },
      workspaceControls: {
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '4px 10px',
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

    function getLanguage() {
      try {
        const htmlLang = document.documentElement.getAttribute('lang')
        if (htmlLang) return htmlLang.toLowerCase().startsWith('zh') ? 'zh' : 'en'
      } catch {}
      try {
        return (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en'
      } catch {
        return 'en'
      }
    }

    function readWorkspaceSelection() {
      try {
        const stored = JSON.parse(window.localStorage.getItem(WORKSPACE_KEY))
        const path = typeof stored?.path === 'string' ? stored.path : ''
        const customPath = typeof stored?.customPath === 'string' ? stored.customPath : ''
        if (stored?.mode === 'known' && path.trim()) return { mode: 'known', path, customPath }
        if (stored?.mode === 'custom') return { mode: 'custom', path: '', customPath: customPath || path }

        // 旧版当前工作区由宿主全局变量决定，存储的 path 是手填历史。
        return { mode: 'default', path: '', customPath: customPath || path }
      } catch {
        return { mode: 'default', path: '', customPath: '' }
      }
    }

    function readWorkspaces(data) {
      if (data?.ok === false || !Array.isArray(data?.workspaces)) return []

      const workspaces = new Map()
      for (const item of data.workspaces) {
        const path = item?.path
        if (typeof path !== 'string' || !path.trim() || workspaces.has(path)) continue
        const name = typeof item.name === 'string' && item.name.trim() ? item.name : path
        workspaces.set(path, { path, name })
      }
      return Array.from(workspaces.values())
    }

    function scopedPath(path, workspace) {
      return workspace ? `${path}?workspace=${encodeURIComponent(workspace)}` : path
    }

    async function request(path, options) {
      const response = await fetch(BASE + path, {
        credentials: 'same-origin',
        ...options,
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      if (response.status === 204) return null
      return response.json()
    }

    function errorMessage(error) {
      return error?.message || String(error)
    }

    function completeRouting(routing) {
      return Object.fromEntries(ROUTE_KEYS.map((key) => [
        key,
        {
          provider: routing?.[key]?.provider ?? '',
          model: routing?.[key]?.model ?? '',
        },
      ]))
    }

    function readRouting(data, t) {
      if (!data?.routing || !data.balances) throw new Error(t.invalidResponse)
      return {
        workspace: data.workspace,
        scope: data.scope,
        overrides: Array.isArray(data.overrides) ? data.overrides : [],
        routing: completeRouting(data.routing),
        balances: data.balances,
      }
    }

    function hasOwn(object, key) {
      return Object.prototype.hasOwnProperty.call(object, key)
    }

    function sameModel(left, right) {
      return left.provider === right.provider && left.model === right.model
    }

    function modelValue({ provider, model }) {
      return provider || model ? JSON.stringify([provider, model]) : ''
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

    function ModelRouting() {
      const t = STRINGS[getLanguage()]
      const [selection, setSelection] = useState(readWorkspaceSelection)
      const [workspaces, setWorkspaces] = useState([])
      const [catalog, setCatalog] = useState(null)
      const [catalogError, setCatalogError] = useState('')
      const [stateResult, setStateResult] = useState(null)
      const [manualModels, setManualModels] = useState([])
      const [saving, setSaving] = useState(false)

      const workspace = selection.mode === 'custom' ? selection.customPath.trim() : selection.path
      const initialWorkspace = useRef(workspace)
      const initialStateRequest = useRef(null)
      const knownPaths = new Set(workspaces.map(({ path }) => path))
      const showCustomPath = selection.mode === 'custom' ||
        (selection.mode === 'known' && !knownPaths.has(selection.path))
      const customPath = selection.mode === 'known' ? selection.path : selection.customPath

      let customValue = 'custom'
      while (knownPaths.has(customValue)) customValue += ':'

      useEffect(() => {
        try {
          window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(selection))
        } catch {}
      }, [selection])

      useEffect(() => {
        const controller = new AbortController()
        const options = { cache: 'no-store', signal: controller.signal }
        const stateRequest = request(scopedPath('/state', initialWorkspace.current), options)
        initialStateRequest.current = stateRequest

        Promise.allSettled([
          request('/catalog', options),
          stateRequest,
          request('/workspaces', options),
        ]).then(([catalogResult, , workspaceResult]) => {
          if (controller.signal.aborted) return

          if (catalogResult.status === 'fulfilled') {
            const providers = catalogResult.value?.providers
            setCatalog(Array.isArray(providers) ? providers : [])
          } else {
            setCatalog([])
            setCatalogError(errorMessage(catalogResult.reason))
          }

          // 工作区接口无可用结果时，选择器仍可使用手填路径。
          setWorkspaces(workspaceResult.status === 'fulfilled'
            ? readWorkspaces(workspaceResult.value)
            : [])
        })

        return () => controller.abort()
      }, [])

      useEffect(() => {
        const controller = new AbortController()
        const options = { cache: 'no-store', signal: controller.signal }

        // 首次使用并行加载中的请求，切换范围后读取对应的状态。
        const stateRequest = initialStateRequest.current ?? request(scopedPath('/state', workspace), options)
        initialStateRequest.current = null
        setStateResult(null)

        stateRequest
          .then((data) => {
            if (!controller.signal.aborted) setStateResult({ workspace, data })
          })
          .catch((error) => {
            if (!controller.signal.aborted) setStateResult({ workspace, error: errorMessage(error) })
          })

        return () => controller.abort()
      }, [workspace])

      function addManualModel(selection) {
        setManualModels((previous) => previous.some((model) => sameModel(model, selection))
          ? previous
          : [...previous, selection])
      }

      function renderWorkspaceSelector(config) {
        return h('div', { style: styles.section },
          h('div', { style: styles.row },
            h('span', { style: styles.label }, t.workspace),
            h('div', { style: styles.workspaceControls },
              h('select', {
                style: styles.field,
                'aria-label': t.workspace,
                value: showCustomPath ? customValue : workspace,
                disabled: saving,
                onChange: (event) => {
                  const value = event.target.value
                  setSelection((previous) => {
                    if (value === customValue) return { ...previous, mode: 'custom', path: '' }
                    if (!value) return { ...previous, mode: 'default', path: '' }
                    return { ...previous, mode: 'known', path: value }
                  })
                },
              },
              h('option', { value: '', style: optionStyle() }, t.workspaceDefault),
              ...workspaces.map(({ path, name }) =>
                h('option', { key: path, value: path, title: path, style: optionStyle() }, name),
              ),
              h('option', { value: customValue, style: optionStyle() }, t.workspaceCustom)),
              h('span', { style: { ...styles.muted, overflowWrap: 'anywhere' } },
                workspace
                  ? t.viewingWorkspace(config?.workspace || workspace, config?.overrides.length ?? 0)
                  : t.viewingDefault,
              ),
            ),
          ),
          showCustomPath ? h('label', { style: styles.row },
            h('span', { style: styles.label }, t.workspacePath),
            h('input', {
              type: 'text',
              style: styles.field,
              value: customPath,
              disabled: saving,
              onChange: (event) => {
                const path = event.target.value
                setSelection({ mode: 'custom', path: '', customPath: path })
              },
            }),
          ) : null,
        )
      }

      const scopedState = stateResult?.workspace === workspace ? stateResult : null

      return h('div', { style: styles.wrap },
        h('h2', { style: styles.title }, t.title),
        h('div', { style: styles.muted }, t.lead),
        showCustomPath && !workspace
          ? h(React.Fragment, null,
            renderWorkspaceSelector(),
            h('div', { style: styles.muted, role: 'status' }, t.enterWorkspace),
          )
          : h(WorkspaceRouting, {
            key: workspace,
            workspace,
            renderWorkspaceSelector,
            catalog,
            catalogError,
            state: scopedState?.data,
            stateError: scopedState?.error,
            manualModels,
            addManualModel,
            saving,
            setSaving,
            t,
          }),
      )
    }

    function WorkspaceRouting({
      workspace,
      renderWorkspaceSelector,
      catalog,
      catalogError,
      state,
      stateError,
      manualModels,
      addManualModel,
      saving,
      setSaving,
      t,
    }) {
      const [config, setConfig] = useState(null)
      const [draft, setDraft] = useState(null)
      const [loading, setLoading] = useState(true)
      const [routingError, setRoutingError] = useState('')
      const [saveError, setSaveError] = useState('')
      const [saved, setSaved] = useState(false)
      const [manualText, setManualText] = useState('')
      const saveRequest = useRef(null)

      useEffect(() => {
        const controller = new AbortController()
        const options = { cache: 'no-store', signal: controller.signal }

        // 配置读到后立即渲染，目录和用量可以稍后到达。
        request(scopedPath('/routing', workspace), options)
          .then((data) => {
            if (controller.signal.aborted) return
            const next = readRouting(data, t)
            setConfig(next)
            setDraft({ routing: next.routing, balances: next.balances })
          })
          .catch((error) => {
            if (!controller.signal.aborted) setRoutingError(errorMessage(error))
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false)
          })

        return () => {
          controller.abort()
          saveRequest.current?.abort()
          saveRequest.current = null
        }
      }, [workspace, t])

      useEffect(() => {
        if (!saved) return
        const timer = setTimeout(() => setSaved(false), 2000)
        return () => clearTimeout(timer)
      }, [saved])

      const busy = loading || saving
      const hasWorkspaceOverride = Boolean(workspace && config?.scope === 'workspace')
      const serverBalances = config?.balances ?? {}
      const draftBalances = draft?.balances ?? {}
      const balanceNames = Object.keys(draftBalances)
      const changedRoutes = draft && config
        ? ROUTE_KEYS.filter((key) => !sameModel(draft.routing[key], config.routing[key]))
        : []
      const dirty = Boolean(draft && (
        changedRoutes.length ||
        balanceNames.length !== Object.keys(serverBalances).length ||
        balanceNames.some((name) =>
          !hasOwn(serverBalances, name) || draftBalances[name] !== serverBalances[name],
        )
      ))

      function updateDraft(update) {
        if (busy || saveRequest.current || !draft) return
        setDraft(update)
        setSaved(false)
      }

      async function save(clearWorkspace = false) {
        if (busy || saveRequest.current || !draft || !config) return
        if (clearWorkspace && !hasWorkspaceOverride) return

        let routing = draft.routing
        if (clearWorkspace) {
          routing = completeRouting()
        } else if (workspace) {
          // 保留已有覆盖，只把用户改动的继承项加入本次提交。
          const keys = new Set([...config.overrides, ...changedRoutes])
          routing = Object.fromEntries(ROUTE_KEYS.filter((key) => keys.has(key))
            .map((key) => [key, draft.routing[key]]))
        }

        const body = {
          routing,
          balances: clearWorkspace ? config.balances : draft.balances,
        }
        if (workspace) body.workspace = workspace

        const controller = new AbortController()
        saveRequest.current = controller
        setSaving(true)
        setSaved(false)
        setSaveError('')

        try {
          const result = await request('/routing', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: controller.signal,
          })
          if (controller.signal.aborted) return
          if (result?.ok === false) throw new Error(result.error || t.invalidResponse)

          // 重新读取生效值和覆盖项，清除覆盖后也能立即看到继承值。
          const data = await request(scopedPath('/routing', workspace), {
            cache: 'no-store',
            signal: controller.signal,
          })
          if (controller.signal.aborted) return

          const next = readRouting(data, t)
          setConfig(next)
          setDraft({ routing: next.routing, balances: next.balances })
          setSaved(true)
        } catch (error) {
          if (!controller.signal.aborted) setSaveError(t.saveFailed + errorMessage(error))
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
          listedModels: new Set(provider.models),
          models: new Set(provider.models),
        })
      }

      const catalogEmpty = catalog !== null &&
        !Array.from(groups.values()).some(({ listedModels }) => listedModels.size > 0)

      // 已保存和正在编辑的值都进入下拉框，目录到达后只影响选项的标注。
      for (const selection of [
        ...manualModels,
        ...Object.values(config?.routing ?? {}),
        ...Object.values(draft?.routing ?? {}),
      ]) {
        const { provider, model } = selection
        if (!provider && !model) continue
        if (!groups.has(provider)) {
          groups.set(provider, { label: provider || t.provider, listedModels: new Set(), models: new Set() })
        }
        groups.get(provider).models.add(model)
      }

      const modelsByValue = new Map([['', EMPTY_MODEL]])
      const groupOptions = []
      for (const [provider, { label, listedModels, models }] of groups) {
        if (!models.size) continue
        const options = Array.from(models, (model) => {
          const selection = { provider, model }
          const value = modelValue(selection)
          modelsByValue.set(value, selection)
          const suffix = catalog !== null && !listedModels.has(model)
            ? t.missingModelSuffix(t.noLongerConfigured)
            : ''
          return h('option', { key: value, value, style: optionStyle() }, (model || provider) + suffix)
        })
        groupOptions.push(h('optgroup', { key: provider, label }, ...options))
      }

      const separator = manualText.indexOf('/')
      const manualProvider = separator < 0 ? '' : manualText.slice(0, separator).trim()
      const manualModel = separator < 0 ? '' : manualText.slice(separator + 1).trim()
      const canAddManual = Boolean(manualProvider && manualModel)

      function addManual() {
        if (saving || !canAddManual) return
        addManualModel({ provider: manualProvider, model: manualModel })
        setManualText('')
      }

      function renderRoute(key) {
        const label = t[key + 'Label']
        const current = draft?.routing[key] ?? EMPTY_MODEL
        return h('label', { key, style: styles.row },
          h('span', null,
            h('span', { style: styles.label }, label),
            h('span', { style: { ...styles.hint, display: 'block' } }, t[key + 'Hint']),
          ),
          h('select', {
            style: styles.field,
            'aria-label': label,
            value: modelValue(current),
            disabled: busy || !draft,
            onChange: (event) => {
              const selection = modelsByValue.get(event.target.value)
              if (!selection) return
              updateDraft((previous) => ({
                ...previous,
                routing: { ...previous.routing, [key]: selection },
              }))
            },
          },
          h('option', { value: '', style: optionStyle() }, '—'),
          ...groupOptions),
        )
      }

      const relay = state?.relay?.byProvider ?? {}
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

      const localRows = (state?.local?.days ?? []).slice()
        .sort((left, right) => right.date.localeCompare(left.date))
        .slice(0, 7)
        .map((row) => h('tr', { key: row.date },
          h('td', { style: styles.td }, row.date),
          h('td', { style: styles.td }, fmt(row.input)),
          h('td', { style: styles.td }, fmt(row.output)),
        ))

      const loadErrors = [
        ['/catalog', catalogError],
        ['/routing', routingError],
        ['/state', stateError],
      ].filter(([, message]) => message)

      return h(React.Fragment, null,
        renderWorkspaceSelector(config),
        hasWorkspaceOverride ? h('div', { style: styles.actions },
          h('span', { style: styles.muted }, t.workspaceOverride),
          h('button', {
            type: 'button',
            style: styles.button,
            disabled: busy,
            onClick: () => save(true),
          }, t.clearWorkspace),
        ) : null,
        h('div', { style: styles.badge, role: 'status' },
          loading ? t.loading : draft ? t.ready : t.notLoaded,
        ),

        h('div', { style: styles.section },
          h('div', { style: styles.sectionTitle }, t.tasks),
          ...ROUTE_KEYS.map(renderRoute),
          catalogEmpty ? h('div', { style: { ...styles.muted, marginTop: 10 } }, t.emptyCatalog) : null,
          h('div', { style: styles.actions },
            h('input', {
              type: 'text',
              placeholder: t.manualPlaceholder,
              'aria-label': t.manualPlaceholder,
              style: styles.field,
              value: manualText,
              disabled: saving,
              onChange: (event) => setManualText(event.target.value),
            }),
            h('button', {
              type: 'button',
              style: styles.button,
              disabled: saving || !canAddManual,
              onClick: addManual,
            }, t.addManual),
          ),
        ),

        h('div', { style: styles.actions },
          h('button', {
            type: 'button',
            style: styles.button,
            onClick: () => save(),
            disabled: busy || !draft,
          }, saving ? t.saving : t.save),
          dirty ? h('span', { style: styles.muted }, t.unsavedChanges) : null,
          h('button', {
            type: 'button',
            style: styles.button,
            disabled: busy || !draft || !state?.defaults,
            onClick: () => {
              updateDraft((previous) => ({
                ...previous,
                routing: completeRouting(state.defaults),
              }))
            },
          }, t.restoreDefaults),
          saved ? h('span', { style: styles.muted, role: 'status' }, t.saved) : null,
        ),
        ...loadErrors.map(([path, message]) =>
          h('div', { key: path, style: styles.error, role: 'alert' },
            t.readConfigError + path + ' ' + message,
          ),
        ),
        saveError ? h('div', { style: styles.error, role: 'alert' }, saveError) : null,

        h('div', { style: styles.section },
          h('div', { style: styles.sectionTitle }, t.usageAndBalance),
          table(t.routedUsage, [t.provider, t.calls, t.input, t.output, t.balance], relayRows),
          state && relayUsageNames.length === 0
            ? h('div', { style: styles.muted }, t.noRoutedUsage)
            : null,
          h('div', { style: { marginTop: 12 } },
            h('div', { style: { ...styles.muted, marginBottom: 4 } }, t.localTitle),
            table(t.localTitle, [t.date, t.input, t.output], localRows),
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
