import type { PrismaClient } from '@prisma/client'
import { getRuntimeEnv } from '@/lib/prisma'

type WarungDb = Pick<PrismaClient, 'warung'>

export type DeploymentWarung = {
  id: string
  nama: string
  kode: string
  alamat: string | null
}

export async function getDeploymentWarung(db: WarungDb): Promise<DeploymentWarung | null> {
  const expectedCode = getRuntimeEnv('BRANCH_CODE')
  const warungs = await db.warung.findMany({
    where: expectedCode ? { kode: expectedCode } : undefined,
    take: 2,
    select: { id: true, nama: true, kode: true, alamat: true },
  })

  return warungs.length === 1 ? warungs[0] : null
}
