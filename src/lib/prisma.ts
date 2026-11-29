import { cache } from 'react'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

type GlobalPrisma = typeof globalThis & {
  __prisma?: PrismaClient
}

type CloudflareContext = {
  env?: Record<string, unknown>
  ctx?: object
}

function getCloudflareContextSafe(): CloudflareContext | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getCloudflareContext } = require('@opennextjs/cloudflare') as {
      getCloudflareContext: (opts?: { async?: boolean }) => CloudflareContext
    }
    return getCloudflareContext({ async: false })
  } catch {
    return undefined
  }
}

function normalizeConnectionString(raw: string): string {
  try {
    const url = new URL(raw)
    if (!url.searchParams.has('sslmode')) {
      url.searchParams.set('sslmode', 'require')
    }
    if (url.searchParams.get('sslmode') === 'require' && !url.searchParams.has('uselibpqcompat')) {
      url.searchParams.set('uselibpqcompat', 'true')
    }
    if (url.port === '6543' && !url.searchParams.has('pgbouncer')) {
      url.searchParams.set('pgbouncer', 'true')
    }
    return url.toString()
  } catch {
    return raw
  }
}

export function getRuntimeEnv(name: string): string | undefined {
  const fromWorker = getCloudflareContextSafe()?.env?.[name]
  if (typeof fromWorker === 'string' && fromWorker.trim()) return fromWorker.trim()

  if (process.env.NODE_ENV === 'production') return undefined

  const fromNode = process.env[name]
  return typeof fromNode === 'string' && fromNode.trim() ? fromNode.trim() : undefined
}

const SCHEMA_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

export function resolveDatabaseSchema(raw?: string | null): string {
  const value = raw?.trim()
  return value && SCHEMA_PATTERN.test(value) ? value : 'public'
}

function getDatabaseSchema(): string {
  return resolveDatabaseSchema(getRuntimeEnv('DB_SCHEMA'))
}

export function resolveDatabaseUrl(params: {
  workerUrl?: unknown
  nodeUrl?: string
  isProduction: boolean
}): string | undefined {
  const workerUrl = typeof params.workerUrl === 'string' ? params.workerUrl.trim() : ''
  if (workerUrl) return normalizeConnectionString(workerUrl)

  if (params.isProduction) {
    throw new Error('DATABASE_URL wajib diset sebagai secret Worker untuk cabang ini.')
  }

  const nodeUrl = params.nodeUrl?.trim()
  return nodeUrl ? normalizeConnectionString(nodeUrl) : undefined
}

function getConnectionString(): string | undefined {
  const cf = getCloudflareContextSafe()
  const hyperdrive = cf?.env?.HYPERDRIVE as { connectionString?: string } | undefined
  if (typeof hyperdrive?.connectionString === 'string' && hyperdrive.connectionString) {
    return hyperdrive.connectionString
  }

  return resolveDatabaseUrl({
    workerUrl: cf?.env?.DATABASE_URL,
    nodeUrl: process.env.DATABASE_URL,
    isProduction: process.env.NODE_ENV === 'production',
  })
}

function createPrismaClient(): PrismaClient {
  const connectionString = getConnectionString()
  if (!connectionString) {
    return new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    })
  }

  const schema = getDatabaseSchema()
  const pool = new Pool({
    connectionString,
    max: 5,
    maxUses: 1,
    allowExitOnIdle: true,
    options: `-c search_path=${schema}`,
  })

  const adapter = new PrismaPg(pool, { schema })
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  })
}

const getRequestPrisma = cache(createPrismaClient)

function getPrismaClient(): PrismaClient {
  if (getCloudflareContextSafe()) return getRequestPrisma()

  const globalForPrisma = globalThis as GlobalPrisma
  globalForPrisma.__prisma ??= createPrismaClient()
  return globalForPrisma.__prisma
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient()
    const value = Reflect.get(client, prop)
    if (typeof value === 'function') {
      return value.bind(client)
    }
    return value
  },
})
