import { sandboxResource } from './sandbox'
import { sourcesResource } from './sources'
import { resource as previewErrors } from './preview-errors'
import { appearanceResource } from './appearance'
import common from './common'
import { skillsResource } from './skills'
import datasource from './datasource'
import flow from './flow'
import layout from './layout'
import agent from './agent'
import agents from './agents'
import knowledge from './knowledge'
import documentCreate from './document-create'
import home from './home'
import chat from './chat'
import reference from './reference'
import explore from './explore'
import search from './search'
import memory from './memory'
import studio from './studio'
import creative from './creative'
import mcp from './mcp'
import settings from './settings'
import channel from './channel'
import routeErrors from './route-errors'
import { authResource as auth } from './auth'
import { desktopResource as desktop } from './desktop'
import aiTools from './ai-tools'
import environment from './environment'
import runs from './runs'

export default {
  ...sandboxResource,
  ...sourcesResource,
  ...previewErrors,
  ...appearanceResource,
  ...skillsResource,
  ...common,
  ...datasource,
  ...flow,
  ...layout,
  ...agent,
  ...agents,
  ...knowledge,
  ...documentCreate,
  ...home,
  ...chat,
  ...reference,
  ...explore,
  ...search,
  ...memory,
  ...studio,
  ...creative,
  ...mcp,
  ...settings,
  ...channel,
  ...routeErrors,
  ...auth,
  ...desktop,
  ...aiTools,
  ...environment,
  ...runs,
}
