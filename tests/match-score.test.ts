import { describe, expect, it } from 'vitest';
import {
  getTopMismatch,
  getWeightedMatchDetails,
  getWeightedMatchPercent,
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
  it('reports the same Match % as the project-level scorer', () => {
    const fixtures = [
      { project: project(), intent: intent() },
      {
        project: project({ location: 'Wakad', reraStatus: 'pending' }),
        intent: intent({ subLocations: ['Baner'], budget: { min: 3_000_000, max: 7_000_000 } }),
      },
      {
        project: project({ unitConfigs: [unit({ type: '3BHK', price: 12_000_000 })] }),
        intent: intent({ bhkType: ['3BHK'], budget: { min: 8_000_000, max: 12_000_000 } }),
      },
    ];

    for (const fixture of fixtures) {
      expect(scoreMatchedUnit(fixture.project, fixture.project.unitConfigs[0], fixture.intent).percent)
        .toBe(getWeightedMatchPercent(fixture.project, fixture.intent));
    }
  });
});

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
