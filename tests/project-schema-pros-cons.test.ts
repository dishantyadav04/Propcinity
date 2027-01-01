import { describe, it, expect } from 'vitest'
import { projectSchema } from '@/lib/project-schema'

describe('projectSchema pros and cons validation', () => {
  it('allows empty pros and cons arrays', () => {
    const result = projectSchema.safeParse({
      slug: 'skyline-residences',
      name: 'Skyline Residences',
      pros: [],
      cons: [],
    })

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.pros).toEqual([])
      expect(result.data.cons).toEqual([])
    }
  })

  it('defaults omitted pros and cons to empty arrays', () => {
    const result = projectSchema.safeParse({
      slug: 'skyline-residences',
      name: 'Skyline Residences',
    })

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.pros).toEqual([])
      expect(result.data.cons).toEqual([])
    }
  })
})
