import { BOOTSTRAP_NAMESPACES, type LocaleNamespace } from './locale-registry'

/** Domains used by the route plus shared controls rendered by its shell. */
export const namespacesForPath = (pathname: string): LocaleNamespace[] => {
  const domains: LocaleNamespace[] = ['desktop']
  if (/^\/(login|register|auth)(\/|$)/.test(pathname)) domains.push('auth')
  else if (/^\/(agent\/share|chats\/widget)(\/|$)/.test(pathname)) {
    // A shared agent runs without the editor: its conversation, plus the few
    // run-form strings that still live with the editor's.
    domains.push('agent', 'flow', 'chat')
  } else if (
    /^\/(agent|agents|agent-templates|chats|workflow|dataflow-result)(\/|$)/.test(
      pathname,
    )
  ) {
    domains.push('agent', 'flow', 'chat', 'mcp')
    // A bare canvas uses the knowledge catalog only inside node forms and
    // the run workbench. Other agent pages have their own consumers.
    if (!/^\/agent\/[^/]+\/?$/.test(pathname)) domains.push('knowledge')
    // One agent's own pages carry no list of agents.
    if (!/^\/agent\//.test(pathname)) domains.push('agents')
    if (/^\/agent\/[^/]+\/runs(\/|$)/.test(pathname)) domains.push('runs')
  } else if (/^\/(knowledge|documents?)(\/|$)/.test(pathname)) {
    domains.push(
      'knowledge',
      'document-create',
      'datasource',
      'chat',
      'settings',
    )
    if (/^\/knowledge\/[^/]+\/settings(\/|$)/.test(pathname))
      domains.push('flow')
  } else if (/^\/search(\/|$)/.test(pathname)) {
    // The search drawer uses searchPage.settings from the search catalog.
    domains.push('search', 'knowledge', 'chat')
  } else if (/^\/settings(\/|$)/.test(pathname)) {
    domains.push(
      'settings',
      'sandbox',
      'appearance',
      'datasource',
      'channel',
      'mcp',
      'knowledge',
    )
    if (/^\/settings\/appearance(\/|$)/.test(pathname)) domains.push('chat')
    // The API reference manages request environments.
    if (/^\/settings\/api\/docs(\/|$)/.test(pathname))
      domains.push('environment')
  } else if (/^\/creative(\/|$)/.test(pathname)) {
    domains.push('creative', 'studio', 'skills')
  } else if (/^\/videos(\/|$)/.test(pathname)) {
    domains.push('studio')
  } else if (/^\/images(\/|$)/.test(pathname)) {
    domains.push('studio', 'flow')
  } else if (/^\/(studio|dialogs?)(\/|$)/.test(pathname)) {
    // `agents`: the Studio list suggests agent templates.
    domains.push(
      'studio',
      'flow',
      'agent',
      'agents',
      'chat',
      'knowledge',
      'settings',
    )
  } else if (/^\/skills(\/|$)/.test(pathname)) domains.push('skills')
  else if (/^\/memory(\/|$)/.test(pathname)) domains.push('memory')
  else if (/^\/explore(\/|$)/.test(pathname))
    domains.push('explore', 'chat', 'agent', 'knowledge')
  else if (/^\/(ai-tools|tools|mcp(?:-[a-z]+)?)(\/|$)/.test(pathname)) {
    domains.push('mcp', 'chat')
    if (/^\/(ai-tools|tools)(\/|$)/.test(pathname)) domains.push('ai-tools')
  } else domains.push('home', 'chat', 'skills')
  if (
    domains.some((domain) =>
      [
        'home',
        'chat',
        'search',
        'agent',
        'knowledge',
        'studio',
        'explore',
      ].includes(domain),
    )
  )
    // Answers cite documents: the citation panel and the preview's errors.
    domains.push('sources', 'reference', 'preview-errors')
  return [...new Set([...BOOTSTRAP_NAMESPACES, ...domains])]
}
