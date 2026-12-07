import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

export function roadFlowDevPreview(): Plugin {
  return {
    name: 'local-road-flow-preview',
    apply: 'serve',
    configureServer(server) {
      const { VITE_ROUTING_LAB_ROAD_FLOW_TEST, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } = server.config.env
      if (VITE_ROUTING_LAB_ROAD_FLOW_TEST !== 'true' || !VITE_SUPABASE_PUBLISHABLE_KEY) return
      const database = new URL(VITE_SUPABASE_URL)
      if (database.hostname !== '127.0.0.1') return
      server.middlewares.use('/__routing_lab/road-flow', async (request, response) => {
        response.setHeader('Cache-Control', 'no-store')
        const authorization = request.headers.authorization
        if (request.method !== 'POST' || !authorization?.startsWith('Bearer ')) {
          response.statusCode = 401
          response.end()
          return
        }
        try {
          const result = await fetch(new URL('/rest/v1/routing_lab_test_shared_road_flow?select=*', database), {
            headers: { apikey: VITE_SUPABASE_PUBLISHABLE_KEY, authorization },
            signal: AbortSignal.timeout(5000),
          })
          if (!result.ok) {
            response.statusCode = result.status
            response.end()
            return
          }
          const guidance = await result.text()
          const replay = fileURLToPath(new URL('./verify-telluride-road-flow.ts', import.meta.url))
          const environment = fileURLToPath(new URL('../../.env', import.meta.url))
          const processHandle = execFile(process.execPath, [`--env-file=${environment}`, replay, '--guidance-stdin'], {
            timeout: 25000,
          }, (error, stdout) => {
            if (error) {
              response.statusCode = 502
              response.end()
              return
            }
            response.setHeader('Content-Type', 'application/json')
            response.end(stdout)
          })
          processHandle.stdin?.on('error', () => {})
          processHandle.stdin?.end(guidance)
        } catch {
          response.statusCode = 502
          response.end()
        }
      })
    },
  }
}
