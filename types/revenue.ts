export type RevenueProjectRow = {
  projectId: string | null
  projectName: string
  deals: number
  grossValue: number
  commission: number
}

export type RevenueSummary = {
  totals: {
    deals: number
    grossValue: number
    commission: number
  }
  projects: RevenueProjectRow[]
}
