import { describe, it, expect } from 'vitest'
import { prisma, resolveDatabaseUrl } from '../prisma'

describe('Prisma Client', () => {
  it('should be defined', () => {
    expect(prisma).toBeDefined()
  })

  it('should have expected models', () => {
    expect(prisma.warung).toBeDefined()
    expect(prisma.user).toBeDefined()
    expect(prisma.menu).toBeDefined()
    expect(prisma.transaksi).toBeDefined()
    expect(prisma.transaksiItem).toBeDefined()
    expect(prisma.kasirSesi).toBeDefined()
  })
})

describe('resolveDatabaseUrl', () => {
  const workerUrl = 'postgresql://user:pass@worker-host:5432/cabang'
  const nodeUrl = 'postgresql://user:pass@local-host:5432/dev'

  it('memakai DATABASE_URL Worker dan mengabaikan nilai process.env', () => {
    const result = resolveDatabaseUrl({ workerUrl, nodeUrl, isProduction: true })
    expect(result).toContain('worker-host')
    expect(result).not.toContain('local-host')
  })

  it('menolak production ketika DATABASE_URL Worker tidak ada', () => {
    expect(() => resolveDatabaseUrl({ nodeUrl, isProduction: true })).toThrow(/DATABASE_URL/)
  })

  it('memakai DATABASE_URL lokal di luar production', () => {
    expect(resolveDatabaseUrl({ nodeUrl, isProduction: false })).toContain('local-host')
  })

  it('menambahkan sslmode=require dan pgbouncer untuk port 6543', () => {
    const result = resolveDatabaseUrl({
      workerUrl: 'postgresql://user:pass@pooler-host:6543/cabang',
      isProduction: true,
    })
    expect(result).toContain('sslmode=require')
    expect(result).toContain('uselibpqcompat=true')
    expect(result).toContain('pgbouncer=true')
  })
})
