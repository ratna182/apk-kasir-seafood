import { afterEach, describe, it, expect, vi } from 'vitest'
import { getDeploymentWarung } from '../deployment-warung'

function fakeDb(rows: Array<{ id: string; nama: string; kode: string; alamat: string | null }>) {
  return {
    warung: { findMany: vi.fn().mockResolvedValue(rows) },
  } as never
}

const warung = (id: string) => ({ id, nama: 'Cabang', kode: 'VJ08-2', alamat: null })

describe('getDeploymentWarung', () => {
  afterEach(() => {
    delete process.env.BRANCH_CODE
  })

  it('mengembalikan warung ketika database cabang hanya punya satu warung', async () => {
    expect(await getDeploymentWarung(fakeDb([warung('w1')]))).toEqual(warung('w1'))
  })

  it('mengembalikan null ketika database berisi lebih dari satu warung', async () => {
    expect(await getDeploymentWarung(fakeDb([warung('w1'), warung('w2')]))).toBeNull()
  })

  it('mengembalikan null ketika database tidak punya warung', async () => {
    expect(await getDeploymentWarung(fakeDb([]))).toBeNull()
  })

  it('memfilter warung sesuai BRANCH_CODE deployment', async () => {
    process.env.BRANCH_CODE = 'VJ08-2'
    const findMany = vi.fn().mockResolvedValue([warung('w1')])

    expect(await getDeploymentWarung({ warung: { findMany } } as never)).toEqual(warung('w1'))
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { kode: 'VJ08-2' } }))
  })
})
