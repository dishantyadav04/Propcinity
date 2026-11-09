import { describe, expect, it } from 'vitest';
import {
  getTopMismatch,
  getWeightedMatchDetails,
  scoreMatchedUnit,
  TIER_GOOD,
} from '@/lib/match-score';
import type { Project, UnitConfig } from '@/types/project';
import type { UserIntent } from '@/types/user';

function unit(overrides: Partial<UnitConfig> = {}): UnitConfig {
  return {
    id: 'unit-1',
    type: '2BHK',
    area: 900,
    price: 8_000_000,
    priceIsPlus: false,
    pricePerSqFt: 8_889,
    ...overrides,
  };
}

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: 'project-1',
    slug: 'project-1',
    name: 'Test Project',
    builderName: 'Test Builder',
    location: 'Hinjewadi',
    city: 'Pune',
    lat: 18.59,
    lng: 73.73,
    tagline: '',
    description: '',
    reraStatus: 'registered',
    reraId: 'P52100000000',
    possessionDate: '2028-12-31',
    unitConfigs: [unit()],
    pros: [],
    cons: [],
    amenities: [],
    images: [],
    constructionStatus: 'under_construction',
    constructionPercent: 40,
    litigation: false,
    isPublished: true,
    ...overrides,
  };
}

function intent(overrides: Partial<UserIntent> = {}): UserIntent {
  return {
    name: 'Test Buyer',
    phone: '',
    email: '',
    city: 'Pune',
    subLocations: ['Hinjewadi'],
    workLocation: '',
    purpose: 'self-use',
    propertyType: ['apartment'],
    bhkType: ['2BHK'],
    budget: { min: 5_000_000, max: 10_000_000 },
    timeline: '1_to_2_years',
    preferences: [],
    location: 'Hinjewadi',
    rejectedProjects: [],
    savedProjects: [],
    ...overrides,
  };
}

describe('getWeightedMatchDetails', () => {
  it('scores 0 when the project is in a different city', () => {
    const breakdown = getWeightedMatchDetails(project(), intent({ city: 'Mumbai' }));

    expect(breakdown.totalScore).toBe(0);
    expect(Object.values(breakdown.criteria).every(c => c.reason === 'Different city')).toBe(true);
  });

  it('gives the budget criterion a neutral 50 when prices are missing', () => {
    const breakdown = getWeightedMatchDetails(
      project({ unitConfigs: [unit({ price: 0 })] }),
      intent()
    );

    expect(breakdown.criteria.budget.score).toBe(50);
    expect(breakdown.criteria.budget.reason).toBe('Price data unavailable');
  });

  it('applies a lower quality multiplier for unregistered RERA and litigation', () => {
    const registered = getWeightedMatchDetails(project(), intent());
    const unregistered = getWeightedMatchDetails(project({ reraStatus: 'not_registered' }), intent());
    const litigated = getWeightedMatchDetails(project({ litigation: true }), intent());

    expect(registered.qualityMultiplier).toBe(1);
    expect(unregistered.qualityMultiplier).toBe(0.55);
    expect(litigated.qualityMultiplier).toBe(0.7);
    expect(unregistered.totalScore).toBeLessThan(registered.totalScore);
    expect(litigated.totalScore).toBeLessThan(registered.totalScore);
  });
});

describe('scoreMatchedUnit', () => {
  it('scores each unit independently', () => {
    const twoBhk = unit({ id: 'u-2', type: '2BHK', price: 8_000_000 })
    const threeBhk = unit({ id: 'u-3', type: '3BHK', price: 12_000_000 })
    const p = project({ unitConfigs: [twoBhk, threeBhk] })
    const i = intent({ bhkType: ['2BHK'], budget: { min: 5_000_000, max: 10_000_000 } })

    const scoreTwo = scoreMatchedUnit(p, twoBhk, i).percent
    const scoreThree = scoreMatchedUnit(p, threeBhk, i).percent

    expect(scoreTwo).not.toBe(scoreThree)
    expect(scoreTwo).toBeGreaterThan(scoreThree)
  })
})

describe('getWeightedMatchDetails — location and unspecified criteria', () => {
  it('does not match everything when the project has no location', () => {
    const breakdown = getWeightedMatchDetails(
      project({ location: '' }),
      intent({ subLocations: ['Hinjewadi'] })
    )

    expect(breakdown.criteria.location.specified).toBe(true)
    expect(breakdown.criteria.location.score).toBe(30)
  })

  it('renormalizes over specified factors when only a budget is set', () => {
    const breakdown = getWeightedMatchDetails(
      project({ unitConfigs: [unit({ price: 8_000_000 })] }),
      intent({
        subLocations: [],
        propertyType: [],
        bhkType: [],
        timeline: undefined,
        preferences: [],
        budget: { min: 5_000_000, max: 10_000_000 },
      })
    )

    expect(breakdown.criteria.budget.specified).toBe(true)
    expect(breakdown.criteria.budget.score).toBe(100)
    expect(breakdown.criteria.location.specified).toBe(false)
    expect(breakdown.criteria.bhk.specified).toBe(false)
    expect(breakdown.totalScore).toBe(100)
  })

  it('returns a neutral 50 when no preferences are specified', () => {
    const breakdown = getWeightedMatchDetails(
      project(),
      intent({
        subLocations: [],
        propertyType: [],
        bhkType: [],
        timeline: undefined,
        preferences: [],
        budget: { min: 0, max: 0 },
      })
    )

    expect(breakdown.totalScore).toBe(50)
    expect(breakdown.noPreferences).toBe(true)
    expect(Object.values(breakdown.criteria).every(c => !c.specified)).toBe(true)
  })
});

describe('price per sqft criterion', () => {
  it('scores full value when the unit rate is inside the budget-implied target', () => {
    // ₹1Cr budget / 1000 sqft expected for a 2BHK = ₹10,000/sqft target.
    const breakdown = getWeightedMatchDetails(project(), intent())
    expect(breakdown.criteria.pricePerSqft.specified).toBe(true)
    expect(breakdown.criteria.pricePerSqft.score).toBe(100)
  })

  it('penalises a high rate even when the absolute price fits the budget', () => {
    // ₹80L for a 600 sqft unit is ₹13,333/sqft — over the ₹10,000 target.
    const smallUnit = unit({ type: '1BHK', area: 600, price: 8_000_000, pricePerSqFt: 13_333 })
    const breakdown = getWeightedMatchDetails(
      project({ unitConfigs: [smallUnit] }),
      intent({ bhkType: ['2BHK'], budget: { min: 5_000_000, max: 10_000_000 } })
    )
    expect(breakdown.criteria.pricePerSqft.score).toBeLessThan(80)
  })

  it('is unspecified without a budget or BHK preference', () => {
    const noBudget = getWeightedMatchDetails(
      project(),
      intent({ budget: { min: 0, max: 0 } })
    )
    const noBhk = getWeightedMatchDetails(
      project(),
      intent({ bhkType: [] })
    )

    expect(noBudget.criteria.pricePerSqft.specified).toBe(false)
    expect(noBhk.criteria.pricePerSqft.specified).toBe(false)
  })
})

describe('getTopMismatch', () => {
  it('returns null when every criterion is skipped or at least "good"', () => {
    const noPreferences = getWeightedMatchDetails(
      project(),
      intent({
        subLocations: [],
        propertyType: [],
        bhkType: [],
        budget: { min: 0, max: 0 },
        timeline: '1_to_2_years',
        preferences: [],
      })
    );

    expect(
      Object.values(noPreferences.criteria)
        .every(c => c.score >= TIER_GOOD || c.reason.startsWith('No '))
    ).toBe(true);
    expect(getTopMismatch(noPreferences)).toBeNull();
  });

  it('returns the worst real mismatch', () => {
    const breakdown = getWeightedMatchDetails(
      project({ unitConfigs: [unit({ type: '1BHK' })] }),
      intent({ bhkType: ['4BHK'] })
    );

    expect(getTopMismatch(breakdown)).toBe('No matching BHK configuration');
  });
});
