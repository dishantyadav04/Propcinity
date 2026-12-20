'use client';

import { useState, useEffect } from "react";
import { Project, ManualNearbyLocation } from "@/types/project";
import { City, Locality } from "@/types/location";
import AmenityLibraryManager from "./AmenityLibraryManager";
import NearbyLocationsForm from "./NearbyLocationsForm";
import ImageUpload from "./ImageUpload";
import UnitConfigForm from "./UnitConfigForm";
import AdminMapPreview from "./AdminMapPreview";
import { Save, Plus, X, Loader2, Trash2, ChevronDown, History } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { adminFetch } from '@/lib/admin-fetch';
import { slugify } from '@/lib/utils';
import { fromLocalInput, toLocalInput } from '@/lib/lead-format';
import { isPublishScheduled, resolvePublishedFlag } from '@/lib/project-publish';
import ProjectFormSectionNav, { type FormSection } from './ProjectFormSectionNav';
import type { Builder } from '@/types/builder';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';
import Button from '@/components/ui/Button';

const FORM_SECTIONS: FormSection[] = [
  { id: 'basic-info', label: 'Basic Info' },
  { id: 'media', label: 'Media' },
  { id: 'unit-layout', label: 'Units & Layout' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'rera', label: 'RERA' },
  { id: 'legal', label: 'Legal' },
  { id: 'pros-cons', label: 'Pros & Cons' },
  { id: 'amenities-nearby', label: 'Amenities & Nearby' },
];

interface ProjectFormProps {
  initialData?: Project;
}

type LocalProjectDraft = {
  savedAt: string;
  project: Partial<Project>;
  selectedBuilderId: string;
  locationSearch: string;
  landParcelInput: string;
  latInput: string;
  lngInput: string;
  selectedCityId: string;
};

function readLocalDraft(key: string): LocalProjectDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalProjectDraft>;
    if (!parsed || typeof parsed !== 'object' || !parsed.project) return null;
    if (typeof parsed.project !== 'object' || Array.isArray(parsed.project)) return null;
    return {
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      project: parsed.project,
      selectedBuilderId: parsed.selectedBuilderId ?? '',
      locationSearch: parsed.locationSearch ?? '',
      landParcelInput: parsed.landParcelInput ?? '',
      latInput: parsed.latInput ?? '',
      lngInput: parsed.lngInput ?? '',
      selectedCityId: parsed.selectedCityId ?? '',
    };
  } catch {
    return null;
  }
}

export default function ProjectForm({ initialData }: ProjectFormProps) {
  const router = useRouter();
  const confirm = useConfirm();
  const draftKey = `project-draft:${initialData?.id ?? 'new'}`;
  const [isDirty, setIsDirty] = useState(false);
  const [storedDraft, setStoredDraft] = useState<LocalProjectDraft | null>(null);
  const [autosavedAt, setAutosavedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [builders, setBuilders] = useState<Builder[]>([]);
  const [selectedBuilderId, setSelectedBuilderId] = useState((initialData as unknown as { builder_id?: string })?.builder_id || '');
  const [builderSearch, setBuilderSearch] = useState('');
  const [builderDropdownOpen, setBuilderDropdownOpen] = useState(false);

  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);

  // ── Dynamic cities & localities ──────────────────────────────────────────
  const [cities, setCities] = useState<City[]>([]);
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [addCityOpen, setAddCityOpen] = useState(false);
  const [newCityName, setNewCityName] = useState('');
  const [newCityState, setNewCityState] = useState('');
  const [savingCity, setSavingCity] = useState(false);
  const [deletingCityId, setDeletingCityId] = useState<string | null>(null);
  const [addLocalityOpen, setAddLocalityOpen] = useState(false);
  const [newLocalityName, setNewLocalityName] = useState('');
  const [savingLocality, setSavingLocality] = useState(false);
  const [deletingLocalityId, setDeletingLocalityId] = useState<string | null>(null);
  // Track the city id that corresponds to the current project.city string
  const [selectedCityId, setSelectedCityId] = useState<string>('');

  const renderFieldError = (fieldName: string) => {
    if (errors[fieldName]?.length) {
      return (
        <p data-field-error={fieldName} className="text-xs text-red-500 mt-1 font-semibold">
          {errors[fieldName].join(', ')}
        </p>
      );
    }
    return null;
  };

  const filteredBuilders = builders.filter(b =>
    b.name.toLowerCase().includes(builderSearch.toLowerCase())
  );

  const selectedBuilderName = builders.find(b => b.id === selectedBuilderId)?.name || '';

  const [locationSearch, setLocationSearch] = useState(initialData?.location || '');
  const [locationDropdownOpen, setLocationDropdownOpen] = useState(false);

  // filteredLocalities now uses the dynamic localities list
  const filteredLocalities = locationSearch.length >= 1
    ? localities
        .filter(l => l.name.toLowerCase().includes(locationSearch.toLowerCase()))
        .slice(0, 8)
    : localities.slice(0, 8);

  const [project, setProject] = useState<Partial<Project>>(initialData || {
    name: '',
    slug: '',
    builderName: '',
    location: '',
    city: '',  // will be set dynamically once cities are fetched
    description: '',
    tagline: '',
    images: [],
    pros: [],
    cons: [],
    amenities: [],
    unitConfigs: [],
    lat: 18.5204,
    lng: 73.8567,
    reraId: '',
    reraExpiry: '',
    reraLink: '',
    reraStatus: 'not_registered',
    possessionDate: '',
    reraPossessionDate: '',
    landParcelAcres: undefined,
    totalTowers: undefined,
    floorsPerTower: '',
    isPublished: true,
    litigation: false,
    litigationDetails: '',
    commencementCertificate: false,
    occupancyCertificate: false,
    legalNotes: '',
    brochureUrl: '',
    videos: [],
    paymentPlans: [],
    bankApprovals: [],
    internalAmenities: [],
    externalAmenities: [],
    nearbyLocations: [],
    reraRegistrations: [],
    masterPlanImages: [],
    floorPlanImages: [],
    constructionStatus: 'under_construction',
    constructionPercent: undefined
  });

  const [landParcelInput, setLandParcelInput] = useState<string>(
    initialData?.landParcelAcres != null ? String(initialData.landParcelAcres) : ''
  );
  const [latInput, setLatInput] = useState(project.lat != null ? String(project.lat) : '');
  const [lngInput, setLngInput] = useState(project.lng != null ? String(project.lng) : '');

  useEffect(() => {
    if (initialData?.lat != null) setLatInput(String(initialData.lat));
    if (initialData?.lng != null) setLngInput(String(initialData.lng));
    if (initialData?.landParcelAcres != null) setLandParcelInput(String(initialData.landParcelAcres));
  }, [initialData?.lat, initialData?.lng, initialData?.landParcelAcres]);

  useEffect(() => {
    setStoredDraft(readLocalDraft(draftKey));
  }, [draftKey]);

  // Autosave edits locally so a refresh, crash, or accidental tab close does
  // not lose a long project form. Only runs after the user changes something.
  useEffect(() => {
    if (!isDirty) return;
    const timer = setTimeout(() => {
      const draft: LocalProjectDraft = {
        savedAt: new Date().toISOString(),
        project,
        selectedBuilderId,
        locationSearch,
        landParcelInput,
        latInput,
        lngInput,
        selectedCityId,
      };
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(draft));
        setAutosavedAt(draft.savedAt);
        setStoredDraft(null);
      } catch {
        // Quota exceeded or storage blocked: keep editing, just skip autosave.
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [
    project,
    selectedBuilderId,
    locationSearch,
    landParcelInput,
    latInput,
    lngInput,
    selectedCityId,
    isDirty,
    draftKey,
  ]);

  useEffect(() => {
    if (!isDirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [isDirty]);

  // Fetch builders on mount
  useEffect(() => {
    adminFetch('/api/admin/builders')
      .then(r => r.json())
      .then(d => setBuilders(d.builders || []))
      .catch(console.error);
  }, []);

  // Fetch cities on mount
  useEffect(() => {
    setCitiesLoading(true);
    adminFetch('/api/admin/cities')
      .then(r => r.json())
      .then(d => {
        const fetchedCities: City[] = d.cities || [];
        setCities(fetchedCities);
        // Resolve the city id from the existing project.city string (for edit mode)
        const currentCityName = initialData?.city || '';
        const matched = fetchedCities.find(
          c => c.name.toLowerCase() === currentCityName.toLowerCase()
        );
        if (matched) {
          setSelectedCityId(matched.id);
        } else if (fetchedCities.length > 0 && !currentCityName) {
          // Default to first city for new projects
          setSelectedCityId(fetchedCities[0].id);
          setProject(prev => ({ ...prev, city: fetchedCities[0].name }));
        }
      })
      .catch(console.error)
      .finally(() => setCitiesLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch localities whenever selectedCityId changes
  useEffect(() => {
    if (!selectedCityId) {
      setLocalities([]);
      return;
    }
    adminFetch(`/api/admin/localities?city_id=${selectedCityId}`)
      .then(r => r.json())
      .then(d => setLocalities(d.localities || []))
      .catch(console.error);
  }, [selectedCityId]);

  const deleteCity = async (id: string, name: string) => {
    const ok = await confirm({
      title: `Delete "${name}"?`,
      description: 'This also deletes all of its localities and cannot be undone.',
      confirmLabel: 'Delete city',
      tone: 'danger',
    });
    if (!ok) return;
    setDeletingCityId(id);
    try {
      const res = await adminFetch(`/api/admin/cities?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed to delete city');
      setCities(prev => prev.filter(c => c.id !== id));
      if (selectedCityId === id) {
        setSelectedCityId('');
        setLocalities([]);
        setLocationSearch('');
        setProject(prev => ({ ...prev, city: '', location: '' }));
      }
      toast.success('City deleted');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete city');
    } finally {
      setDeletingCityId(null);
    }
  };

  const addLocality = async () => {
    if (!newLocalityName.trim() || !selectedCityId) return;
    setSavingLocality(true);
    try {
      const res = await adminFetch('/api/admin/localities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city_id: selectedCityId, name: newLocalityName.trim() }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed to add locality');
      const { locality } = await res.json();
      setLocalities(prev => [...prev, locality].sort((a, b) => a.name.localeCompare(b.name)));
      setLocationSearch(locality.name);
      setProject(prev => ({ ...prev, location: locality.name }));
      setNewLocalityName('');
      setAddLocalityOpen(false);
      toast.success('Locality added');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to add locality');
    } finally {
      setSavingLocality(false);
    }
  };

  const deleteLocality = async (id: string, name: string) => {
    const ok = await confirm({
      title: `Delete "${name}"?`,
      description: 'The locality is removed from the library. Existing project text is unchanged.',
      confirmLabel: 'Delete locality',
      tone: 'danger',
    });
    if (!ok) return;
    setDeletingLocalityId(id);
    try {
      const res = await adminFetch(`/api/admin/localities?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed to delete locality');
      setLocalities(prev => prev.filter(l => l.id !== id));
      if (project.location === name) {
        setLocationSearch('');
        setProject(prev => ({ ...prev, location: '' }));
      }
      toast.success('Locality deleted');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete locality');
    } finally {
      setDeletingLocalityId(null);
    }
  };

  const [newPro, setNewPro] = useState("");
  const [newCon, setNewCon] = useState("");

  const parseIntInput = (val: string): number | undefined => {
    const n = parseInt(val.replace(/^0+/, ''), 10)
    return isNaN(n) ? undefined : n
  }

  const parseFloatInput = (val: string): number | undefined => {
    const n = parseFloat(val)
    return isNaN(n) ? undefined : n
  }

  const saveProject = async (publish: boolean) => {
    if (publish) {
      setIsLoading(true);
    } else {
      setIsSavingDraft(true);
    }
    setErrors({});
    setFormErrors([]);

    try {
      const scheduled = isPublishScheduled(project.publishAt);
      const body: Record<string, unknown> = {
        ...project,
        builder_id: selectedBuilderId || null,
        builder_name: project.builderName,
        tagline: project.tagline,
        possession_date: project.possessionDate,
        rera_possession_date: project.reraPossessionDate,
        land_parcel_acres: project.landParcelAcres,
        total_towers: project.totalTowers,
        floors_per_tower: project.floorsPerTower,
        construction_status: project.constructionStatus,
        construction_percent: project.constructionPercent ?? 0,
        // "Save draft" on an existing project must not change its live/offline state.
        ...(initialData && !publish
          ? {}
          : { is_published: resolvePublishedFlag({ publish, publishAt: project.publishAt }) }),
        // A schedule only applies when the admin actually hit Publish.
        publish_at: publish ? (project.publishAt || null) : null,
        maintenance_per_sqft: project.maintenancePerSqft ?? null,
        rera_id: project.reraId,
        rera_expiry: project.reraExpiry,
        rera_link: project.reraLink,
        rera_status: project.reraStatus,
        litigation: project.litigation,
        litigation_details: project.litigationDetails,
        commencement_certificate: project.commencementCertificate,
        occupancy_certificate: project.occupancyCertificate,
        legal_notes: project.legalNotes,
        brochure_url: project.brochureUrl,
        videos: project.videos,
        payment_plans: project.paymentPlans,
        bank_approvals: project.bankApprovals,
        nearby_locations: project.nearbyLocations || [],
        internal_amenities: project.internalAmenities || [],
        external_amenities: project.externalAmenities || [],
        rera_registrations: project.reraRegistrations || [],
        master_plan_images: project.masterPlanImages || [],
        floor_plan_images: project.floorPlanImages || [],
        unitConfigs: (project.unitConfigs || []).map(u => {
          const area = u.area ?? 0;
          const price = u.price ?? 0;
          const pricePerSqft = area > 0 ? Math.round(price / area) : 0;
          return {
            id: u.id,
            type: u.type,
            area: u.area,
            price: u.price,
            price_is_plus: u.priceIsPlus ?? false,
            price_per_sqft: pricePerSqft,
            floor_plan: u.floorPlan?.startsWith('http') ? u.floorPlan : undefined,
            facing: u.facing || [],
            images: u.images || [],
            highlights: u.highlights || [],
            parking: u.parking,
            min_downpayment: u.minDownpayment,
          };
        }),
        builderName: undefined,
        possessionDate: undefined,
        reraPossessionDate: undefined,
        landParcelAcres: undefined,
        totalTowers: undefined,
        floorsPerTower: undefined,
        constructionStatus: undefined,
        constructionPercent: undefined,
        reraId: undefined,
        reraExpiry: undefined,
        reraLink: undefined,
        reraStatus: undefined,
        litigationDetails: undefined,
        commencementCertificate: undefined,
        occupancyCertificate: undefined,
        legalNotes: undefined,
        brochureUrl: undefined,
        paymentPlans: undefined,
        bankApprovals: undefined,
        nearbyLocations: undefined,
        internalAmenities: undefined,
        externalAmenities: undefined,
        reraRegistrations: undefined,
        masterPlanImages: undefined,
        floorPlanImages: undefined,
        isPublished: undefined,
        publishAt: undefined,
        maintenancePerSqft: undefined,
      };

      const response = await adminFetch(initialData ? `/api/admin/projects?id=${initialData.id}` : '/api/admin/projects', {
        method: initialData ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        if (err.fieldErrors) {
          setErrors(err.fieldErrors);
          if (err.fieldErrors.litigation_details && !project.litigation) {
            setProject(prev => ({ ...prev, litigation: true }));
          }
          setTimeout(() => {
            const firstErrorEl = document.querySelector('[data-field-error]');
            if (firstErrorEl) {
              firstErrorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 100);
          throw new Error("Fix the highlighted fields below");
        }
        if (err.formErrors) {
          setFormErrors(err.formErrors);
        }
        throw new Error(err.error || "Failed to save project");
      }

      toast.success(
        publish && scheduled
          ? `Scheduled to publish ${new Date(project.publishAt as string).toLocaleString('en-IN')}`
          : publish
            ? (initialData ? "Project updated" : "Project published")
            : "Draft saved"
      );
      setIsDirty(false);
      setStoredDraft(null);
      setAutosavedAt(null);
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // Ignore storage failures after a successful server save.
      }
      router.push('/admin/projects');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to save project. Check your inputs and try again.");
    } finally {
      setIsLoading(false);
      setIsSavingDraft(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveProject(true);
  };

  const handleSaveDraft = () => {
    saveProject(false);
  };

  const restoreLocalDraft = () => {
    if (!storedDraft) return;
    setProject(storedDraft.project);
    setSelectedBuilderId(storedDraft.selectedBuilderId);
    setLocationSearch(storedDraft.locationSearch);
    setLandParcelInput(storedDraft.landParcelInput);
    setLatInput(storedDraft.latInput);
    setLngInput(storedDraft.lngInput);
    setSelectedCityId(storedDraft.selectedCityId);
    setStoredDraft(null);
    setIsDirty(true);
    toast.success('Unsaved draft restored');
  };

  const discardLocalDraft = () => {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // Ignore storage failures.
    }
    setStoredDraft(null);
    setAutosavedAt(null);
    toast.success('Local draft discarded');
  };

  return (
    <form
      onSubmit={handleSubmit}
      onChange={() => setIsDirty(true)}
      className="space-y-8 max-w-6xl"
    >
      {storedDraft && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--warning)]/40 bg-[var(--warning-light)] p-4 sm:flex-row sm:items-center"
        >
          <History className="h-5 w-5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[var(--text-primary)]">Unsaved draft found on this device</p>
            <p className="text-xs text-[var(--text-muted)]">
              Saved {new Date(storedDraft.savedAt).toLocaleString('en-IN')}. Restore it or discard it before editing.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={restoreLocalDraft}>Restore draft</Button>
            <Button size="sm" variant="ghost" onClick={discardLocalDraft}>Discard</Button>
          </div>
        </div>
      )}

      <p className="min-h-4 text-xs text-[var(--text-muted)]" aria-live="polite">
        {autosavedAt
          ? `Draft autosaved locally at ${new Date(autosavedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.`
          : isDirty
            ? 'Saving a local draft…'
            : ''}
      </p>

      <ProjectFormSectionNav sections={FORM_SECTIONS} />
      {/* Basic Info */}
      <div id="basic-info" className="grid grid-cols-1 gap-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 md:grid-cols-2">
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">General information</h3>
          <div className="space-y-2">
            <label htmlFor="project-name" className="text-xs font-semibold text-[var(--text-secondary)]">Project name</label>
            <input
              id="project-name"
              type="text"
              value={project.name}
              onChange={(e) =>
                setProject({
                  ...project,
                  name: e.target.value,
                  // Auto-generate the slug ONLY for brand-new projects. Editing an existing
                  // project must never change its URL (it would break indexed links).
                  ...(initialData?.slug
                    ? {}
                    : { slug: slugify(e.target.value).replace(/_/g, '-').replace(/^-+|-+$/g, '') }),
                })
              }
              className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors.name ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
              placeholder="e.g. Godrej Woodsville"
              required
            />
            {renderFieldError('name')}
            {renderFieldError('slug')}
          </div>

          <div className="space-y-2">
            <label htmlFor="project-builder-search" className="text-xs font-semibold text-[var(--text-secondary)]">
              Builder <span className="text-[var(--danger)]">*</span>
            </label>
            <div className="relative">
              <input
                id="project-builder-search"
                type="text"
                value={builderDropdownOpen ? builderSearch : selectedBuilderName}
                onChange={e => {
                  setBuilderSearch(e.target.value);
                  setBuilderDropdownOpen(true);
                }}
                onFocus={() => {
                  setBuilderSearch('');
                  setBuilderDropdownOpen(true);
                }}
                onBlur={() => setTimeout(() => setBuilderDropdownOpen(false), 150)}
                placeholder="Search or select a builder..."
                className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 pr-8 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors.builder_name || errors.builder_id ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
              />
              {renderFieldError('builder_name')}
              {renderFieldError('builder_id')}
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </span>
              {builderDropdownOpen && (
                <div className="absolute z-50 mt-1 max-h-52 w-full overflow-y-auto rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]">
                  <div
                    onMouseDown={() => {
                      setSelectedBuilderId('');
                      setProject(prev => ({ ...prev, builderName: '' }));
                      setBuilderDropdownOpen(false);
                      setBuilderSearch('');
                    }}
                    className="cursor-pointer px-3 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-raised)]"
                  >
                    Clear selection
                  </div>
                  {filteredBuilders.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-[var(--text-muted)]">No builders found</div>
                  ) : (
                    filteredBuilders.map(b => (
                      <div
                        key={b.id}
                        onMouseDown={() => {
                          setSelectedBuilderId(b.id);
                          setProject(prev => ({ ...prev, builderName: b.name }));
                          setBuilderDropdownOpen(false);
                          setBuilderSearch('');
                        }}
                        className={`cursor-pointer px-3 py-2 text-sm transition-colors duration-150 hover:bg-[var(--surface-raised)] ${
                          selectedBuilderId === b.id
                            ? 'bg-[var(--surface-raised)] font-bold text-[var(--primary-strong)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {b.name}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* City dropdown */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="project-city" className="text-xs font-semibold text-[var(--text-secondary)]">City</label>
              <button
                type="button"
                onClick={() => setAddCityOpen(v => !v)}
                className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
              >
                {addCityOpen ? 'Close' : 'Manage cities'}
              </button>
            </div>
            <div className="relative">
              {citiesLoading ? (
                <div className="flex h-10 items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-4 text-sm text-[var(--text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> Loading cities...
                </div>
              ) : (
                <select
                  id="project-city"
                  value={selectedCityId}
                  onChange={e => {
                    const cityId = e.target.value;
                    if (cityId === '__add_new__') {
                      setAddCityOpen(true);
                      return;
                    }
                    const city = cities.find(c => c.id === cityId);
                    setSelectedCityId(cityId);
                    setProject(prev => ({ ...prev, city: city?.name || '', location: '' }));
                    setLocationSearch('');
                  }}
                  className={`w-full appearance-none rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none ${
                    errors.city ? 'border-[var(--danger)]' : 'border-[var(--border)]'
                  }`}
                >
                  <option value="">Select a city</option>
                  {cities.map(c => (
                    <option key={c.id} value={c.id}>{c.name}{c.state ? `, ${c.state}` : ''}</option>
                  ))}
                  {cities.length === 0 && (
                    <option value="" disabled>No cities yet. Add one below</option>
                  )}
                  <option value="__add_new__">+ Add a new city...</option>
                </select>
              )}
              {renderFieldError('city')}
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)]">
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>

            {addCityOpen && (
              <div className="space-y-3 rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] p-3">
                {cities.length > 0 && (
                  <div className="max-h-40 space-y-1 overflow-y-auto">
                    {cities.map(c => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 rounded-[var(--radius-xs)] px-2 py-1.5 text-sm hover:bg-[var(--surface-raised)]"
                      >
                        <span>{c.name}{c.state ? `, ${c.state}` : ''}</span>
                        <button
                          type="button"
                          onClick={() => deleteCity(c.id, c.name)}
                          disabled={deletingCityId === c.id}
                          title={`Delete ${c.name}`}
                          className="p-1 text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--danger)] disabled:opacity-40"
                        >
                          {deletingCityId === c.id
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                            : <Trash2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-xs font-semibold text-[var(--text-secondary)]">Add new city</p>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[120px] flex-1 space-y-1">
                    <label htmlFor="pf-new-city-name" className="text-xs font-semibold text-[var(--text-secondary)]">City name *</label>
                    <input
                      id="pf-new-city-name"
                      type="text"
                      value={newCityName}
                      onChange={e => setNewCityName(e.target.value)}
                      placeholder="e.g. Nagpur"
                      className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                    />
                  </div>
                  <div className="min-w-[100px] flex-1 space-y-1">
                    <label htmlFor="pf-new-city-state" className="text-xs font-semibold text-[var(--text-secondary)]">State</label>
                    <input
                      id="pf-new-city-state"
                      type="text"
                      value={newCityState}
                      onChange={e => setNewCityState(e.target.value)}
                      placeholder="e.g. Maharashtra"
                      className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!newCityName.trim() || savingCity}
                    onClick={async () => {
                      setSavingCity(true);
                      try {
                        const res = await adminFetch('/api/admin/cities', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ name: newCityName.trim(), state: newCityState.trim() }),
                        });
                        if (!res.ok) throw new Error((await res.json()).error || 'Failed to add city');
                        const { city } = await res.json();
                        setCities(prev => [...prev, city].sort((a, b) => a.name.localeCompare(b.name)));
                        setSelectedCityId(city.id);
                        setProject(prev => ({ ...prev, city: city.name, location: '' }));
                        setNewCityName('');
                        setNewCityState('');
                        toast.success('City added');
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : 'Failed to add city');
                      } finally {
                        setSavingCity(false);
                      }
                    }}
                    className="flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-40"
                  >
                    {savingCity ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Plus className="h-4 w-4" />}
                    Save city
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAddCityOpen(false); setNewCityName(''); setNewCityState(''); }}
                    className="px-3 py-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Location / locality autocomplete (city-scoped) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="project-location" className="text-xs font-semibold text-[var(--text-secondary)]">Location</label>
              {selectedCityId && (
                <button
                  type="button"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => setAddLocalityOpen(v => !v)}
                  className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  {addLocalityOpen ? 'Close' : '+ Add locality'}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="project-location"
                type="text"
                value={locationSearch}
                onChange={e => {
                  setLocationSearch(e.target.value);
                  setProject(prev => ({ ...prev, location: e.target.value }));
                  setLocationDropdownOpen(true);
                }}
                onFocus={() => setLocationDropdownOpen(true)}
                onBlur={() => setTimeout(() => setLocationDropdownOpen(false), 150)}
                className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 pr-8 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors.location ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
                placeholder={selectedCityId ? 'Search area / locality...' : 'Select a city first'}
                disabled={!selectedCityId}
                autoComplete="off"
              />
              {renderFieldError('location')}
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)]">
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </span>
              {locationDropdownOpen && filteredLocalities.length > 0 && (
                <div className="absolute z-50 mt-1 max-h-52 w-full overflow-y-auto rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]">
                  {filteredLocalities.map(locality => (
                    <div
                      key={locality.id}
                      className={`group flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm transition-colors duration-150 hover:bg-[var(--surface-raised)] ${
                        project.location === locality.name
                          ? 'bg-[var(--surface-raised)] font-bold text-[var(--primary-strong)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                      onMouseDown={() => {
                        setLocationSearch(locality.name);
                        setProject(prev => ({ ...prev, location: locality.name }));
                        setLocationDropdownOpen(false);
                      }}
                    >
                      <span className="flex-1">{locality.name}</span>
                      <button
                        type="button"
                        onMouseDown={e => { e.preventDefault(); e.stopPropagation(); deleteLocality(locality.id, locality.name); }}
                        disabled={deletingLocalityId === locality.id}
                        title={`Delete ${locality.name}`}
                        className="p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--danger)] group-hover:opacity-100 disabled:opacity-40"
                      >
                        {deletingLocalityId === locality.id
                          ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                          : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {addLocalityOpen && selectedCityId && (
              <div className="flex flex-wrap items-end gap-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] p-3">
                <div className="min-w-[160px] flex-1 space-y-1">
                  <label htmlFor="pf-new-locality-name" className="text-xs font-semibold text-[var(--text-secondary)]">Locality name *</label>
                  <input
                    id="pf-new-locality-name"
                    type="text"
                    value={newLocalityName}
                    onChange={e => setNewLocalityName(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addLocality();
                      }
                    }}
                    placeholder="e.g. Wakad"
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={!newLocalityName.trim() || savingLocality}
                  onClick={addLocality}
                  className="flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-40"
                >
                  {savingLocality ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Plus className="h-4 w-4" />}
                  Save locality
                </button>
                <button
                  type="button"
                  onClick={() => { setAddLocalityOpen(false); setNewLocalityName(''); }}
                  className="px-3 py-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Geography</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="project-lat" className="text-xs font-semibold text-[var(--text-secondary)]">Latitude</label>
              <input
                id="project-lat"
                type="text"
                inputMode="decimal"
                value={latInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (/^-?\d*\.?\d*$/.test(raw)) {
                    setLatInput(raw);
                    setProject({ ...project, lat: parseFloatInput(raw) ?? 18.5204 });
                  }
                }}
                className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 font-mono text-sm ${errors.lat ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
              />
              {renderFieldError('lat')}
            </div>
            <div className="space-y-2">
              <label htmlFor="project-lng" className="text-xs font-semibold text-[var(--text-secondary)]">Longitude</label>
              <input
                id="project-lng"
                type="text"
                inputMode="decimal"
                value={lngInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (/^-?\d*\.?\d*$/.test(raw)) {
                    setLngInput(raw);
                    setProject({ ...project, lng: parseFloatInput(raw) ?? 73.8567 });
                  }
                }}
                className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 font-mono text-sm ${errors.lng ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
              />
              {renderFieldError('lng')}
            </div>
          </div>
          <AdminMapPreview lat={project.lat || 18.5204} lng={project.lng || 73.8567} />
        </div>
      </div>

      {/* Project Specs & Dates */}
      <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Project specs &amp; dates</h3>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="project-tagline" className="text-xs font-semibold text-[var(--text-secondary)]">Tagline</label>
            <input
              id="project-tagline"
              type="text"
              value={project.tagline || ''}
              onChange={(e) => setProject({...project, tagline: e.target.value})}
              className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${errors.tagline ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
              placeholder="e.g. Experience luxury living"
            />
            {renderFieldError('tagline')}
          </div>
          <div className="space-y-2">
            <label htmlFor="project-possession" className="text-xs font-semibold text-[var(--text-secondary)]">Target possession</label>
            {/*
              Mobile date input fixes:
              - text-base (16px) prevents iOS Safari auto-zoom (triggered when font-size < 16px)
              - h-11 gives a consistent tap-target height matching neighbouring text inputs
              - appearance-none + min-w-0 prevents WebKit from squeezing the input
              - md:text-sm restores the smaller size on desktop where zoom is not an issue
            */}
            <input
              id="project-possession"
              type="date"
              value={project.possessionDate || ''}
              onChange={(e) => setProject({...project, possessionDate: e.target.value})}
              className={`date-input-mobile h-11 w-full min-w-0 appearance-none rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-base md:text-sm ${errors.possession_date ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
            />
            {renderFieldError('possession_date')}
          </div>
          <div className="space-y-2">
            <label htmlFor="project-rera-possession" className="text-xs font-semibold text-[var(--text-secondary)]">RERA possession date</label>
            <input
              id="project-rera-possession"
              type="date"
              value={project.reraPossessionDate || ''}
              onChange={(e) => setProject({...project, reraPossessionDate: e.target.value})}
              className={`date-input-mobile h-11 w-full min-w-0 appearance-none rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-base md:text-sm ${errors.rera_possession_date ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
            />
            {renderFieldError('rera_possession_date')}
          </div>
          <div className="space-y-2">
            <label htmlFor="project-publish-at" className="text-xs font-semibold text-[var(--text-secondary)]">Scheduled publish</label>
            <input
              id="project-publish-at"
              type="datetime-local"
              value={toLocalInput(project.publishAt)}
              onChange={(e) => setProject({...project, publishAt: fromLocalInput(e.target.value) })}
              className="h-11 w-full min-w-0 appearance-none rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base md:text-sm"
            />
            <p className="text-xs text-[var(--text-muted)]">
              Optional. Keeps the project hidden until this date, then the daily job publishes it.
            </p>
          </div>
          <div className="space-y-2">
            <label htmlFor="project-maintenance" className="text-xs font-semibold text-[var(--text-secondary)]">Maintenance (₹/sq ft/month)</label>
            <input
              id="project-maintenance"
              type="number"
              min={0}
              step="0.01"
              value={project.maintenancePerSqft ?? ''}
              onChange={(e) => setProject({...project, maintenancePerSqft: e.target.value === '' ? undefined : Number(e.target.value) })}
              className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 font-mono text-sm"
              placeholder="e.g. 4.5"
            />
            <p className="text-xs text-[var(--text-muted)]">
              Used by the cost-of-ownership panel. Leave blank to show an estimate.
            </p>
          </div>
          <div className="space-y-2">
            <label htmlFor="project-land-parcel" className="text-xs font-semibold text-[var(--text-secondary)]">Land parcel (acres)</label>
            <input
              id="project-land-parcel"
              type="text"
              inputMode="decimal"
              value={landParcelInput}
              onChange={(e) => {
                const raw = e.target.value;
                if (/^\d*\.?\d*$/.test(raw)) {
                  setLandParcelInput(raw);
                  setProject({ ...project, landParcelAcres: parseFloatInput(raw) });
                }
              }}
              className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 font-mono text-sm ${errors.land_parcel_acres ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
            />
            {renderFieldError('land_parcel_acres')}
          </div>
          <div className="space-y-2">
            <label htmlFor="project-total-towers" className="text-xs font-semibold text-[var(--text-secondary)]">Total towers</label>
            <input
              id="project-total-towers"
              type="text"
              inputMode="numeric"
              value={project.totalTowers ?? ''}
              onChange={(e) => setProject({...project, totalTowers: parseIntInput(e.target.value)})}
              className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 font-mono text-sm ${errors.total_towers ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
            />
            {renderFieldError('total_towers')}
          </div>
          <div className="space-y-2">
            <label htmlFor="project-floors" className="text-xs font-semibold text-[var(--text-secondary)]">Floors per tower</label>
            <input
              id="project-floors"
              type="text"
              value={project.floorsPerTower || ''}
              onChange={(e) => setProject({...project, floorsPerTower: e.target.value})}
              className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${errors.floors_per_tower ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
              placeholder="e.g. G+33"
            />
            {renderFieldError('floors_per_tower')}
          </div>
          <div className="space-y-2">
            <label htmlFor="project-construction-status" className="text-xs font-semibold text-[var(--text-secondary)]">Construction status</label>
            <select
              id="project-construction-status"
              value={project.constructionStatus || 'under_construction'}
              onChange={(e) => setProject({ ...project, constructionStatus: e.target.value as Project['constructionStatus'] })}
              className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${errors.construction_status ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
            >
              <option value="pre_launch">Pre-Launch</option>
              <option value="new_launch">New Launch</option>
              <option value="under_construction">Under Construction</option>
              <option value="ready_to_move">Ready to Move</option>
            </select>
            {renderFieldError('construction_status')}
          </div>
          <div className="space-y-2">
            <label htmlFor="project-construction-pct" className="text-xs font-semibold text-[var(--text-secondary)]">Construction %</label>
            <input
              id="project-construction-pct"
              type="text"
              inputMode="numeric"
              value={project.constructionPercent ?? ''}
              onChange={(e) => setProject({...project, constructionPercent: parseIntInput(e.target.value) ?? 0})}
              className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 font-mono text-sm ${errors.construction_percent ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
            />
            {renderFieldError('construction_percent')}
          </div>
        </div>
      </div>

      {/* Images */}
      <div id="media" className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Project gallery</h3>
        <ImageUpload
          value={project.images}
          onUpload={(url) => setProject({...project, images: [...(project.images || []), url]})}
          onRemove={(url) => setProject({...project, images: project.images?.filter(i => i !== url)})}
          label="Project Gallery"
        />
        {renderFieldError('images')}
      </div>

      {/* Master Plan Images */}
      <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">
          Master plan images
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          Upload layout/site plan images. These appear in the Master Plan section.
        </p>
        <ImageUpload
          onUpload={(url) => setProject(prev => ({...prev, masterPlanImages: [...(prev.masterPlanImages || []), url]}))}
          onRemove={(url) => setProject(prev => ({...prev, masterPlanImages: (prev.masterPlanImages || []).filter(i => i !== url)}))}
          value={project.masterPlanImages || []}
          label="Master Plan Image"
        />
        {renderFieldError('master_plan_images')}
      </div>

      {/* Floor Plan Images */}
      <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">
          Floor plan images
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          Upload general floor plan images. These appear in the Floor Plans section alongside per-unit plans.
        </p>
        <ImageUpload
          onUpload={(url) => setProject(prev => ({...prev, floorPlanImages: [...(prev.floorPlanImages || []), url]}))}
          onRemove={(url) => setProject(prev => ({...prev, floorPlanImages: (prev.floorPlanImages || []).filter(i => i !== url)}))}
          value={project.floorPlanImages || []}
          label="Floor Plan Image"
        />
        {renderFieldError('floor_plan_images')}
      </div>

      {/* Media & Documents */}
      <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Media &amp; documents</h3>
        <div className="space-y-2">
          <label htmlFor="project-brochure-url" className="text-xs font-semibold text-[var(--text-secondary)]">Brochure URL</label>
          <input
            id="project-brochure-url"
            type="url"
            value={project.brochureUrl || ''}
            onChange={(e) => setProject({...project, brochureUrl: e.target.value})}
            className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${errors.brochure_url ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
            placeholder="https://..."
          />
          {renderFieldError('brochure_url')}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-[var(--text-secondary)]">Videos (YouTube)</h4>
            <button
              type="button"
              onClick={() => setProject({
                ...project,
                videos: [...(project.videos || []), { label: '', youtubeUrl: '' }]
              })}
              className="flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary-strong)] hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add video
            </button>
          </div>
          {(project.videos || []).map((video, idx) => (
            <div key={idx} className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[var(--text-secondary)]">Video #{idx + 1}</span>
                <button
                  type="button"
                  aria-label={`Remove video ${idx + 1}`}
                  onClick={() => setProject({
                    ...project,
                    videos: (project.videos || []).filter((_, i) => i !== idx)
                  })}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor={`video-label-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">Label</label>
                  <input id={`video-label-${idx}`} type="text" value={video.label}
                    onChange={e => setProject({
                      ...project,
                      videos: (project.videos || []).map((v, i) => i === idx ? { ...v, label: e.target.value } : v)
                    })}
                    placeholder="e.g. 3.5BHK Sample Flat"
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`videos.${idx}.label`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`videos.${idx}.label`)}
                </div>
                <div className="space-y-1">
                  <label htmlFor={`video-url-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">YouTube URL</label>
                  <input id={`video-url-${idx}`} type="url" value={video.youtubeUrl}
                    onChange={e => setProject({
                      ...project,
                      videos: (project.videos || []).map((v, i) => i === idx ? { ...v, youtubeUrl: e.target.value } : v)
                    })}
                    placeholder="https://youtube.com/watch?v=..."
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`videos.${idx}.youtubeUrl`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`videos.${idx}.youtubeUrl`)}
                </div>
              </div>
            </div>
          ))}
          {(project.videos || []).length === 0 && (
            <p className="text-xs italic text-[var(--text-muted)]">No videos added yet.</p>
          )}
        </div>
      </div>

      {/* Inventory */}
      <div id="unit-layout" className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <UnitConfigForm
          units={project.unitConfigs || []}
          onChange={(units) => setProject({...project, unitConfigs: units})}
          errors={errors}
        />
        {renderFieldError('unitConfigs')}
      </div>

      {/* Payment Plans & Bank Approvals */}
      <div id="pricing" className="space-y-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Payment plans</h3>
            <button
              type="button"
              onClick={() => setProject({
                ...project,
                paymentPlans: [...(project.paymentPlans || []), { name: '', description: '' }]
              })}
              className="flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary-strong)] hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add plan
            </button>
          </div>
          {(project.paymentPlans || []).map((plan, idx) => (
            <div key={idx} className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[var(--text-secondary)]">Plan #{idx + 1}</span>
                <button
                  type="button"
                  aria-label={`Remove plan ${idx + 1}`}
                  onClick={() => setProject({
                    ...project,
                    paymentPlans: (project.paymentPlans || []).filter((_, i) => i !== idx)
                  })}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor={`plan-name-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">Plan name</label>
                  <input id={`plan-name-${idx}`} type="text" value={plan.name}
                    onChange={e => setProject({
                      ...project,
                      paymentPlans: (project.paymentPlans || []).map((p, i) => i === idx ? { ...p, name: e.target.value } : p)
                    })}
                    placeholder="e.g. CLP, Flexi Plan"
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`payment_plans.${idx}.name`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`payment_plans.${idx}.name`)}
                </div>
                <div className="space-y-1">
                  <label htmlFor={`plan-desc-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">Description</label>
                  <input id={`plan-desc-${idx}`} type="text" value={plan.description}
                    onChange={e => setProject({
                      ...project,
                      paymentPlans: (project.paymentPlans || []).map((p, i) => i === idx ? { ...p, description: e.target.value } : p)
                    })}
                    placeholder="e.g. 10-80-10 plan"
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`payment_plans.${idx}.description`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`payment_plans.${idx}.description`)}
                </div>
              </div>
            </div>
          ))}
          {(project.paymentPlans || []).length === 0 && (
            <p className="text-xs italic text-[var(--text-muted)]">No payment plans added yet.</p>
          )}
        </div>

        <div className="space-y-3 border-t border-[var(--border)] pt-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Bank approvals</h3>
            <button
              type="button"
              onClick={() => setProject({
                ...project,
                bankApprovals: [...(project.bankApprovals || []), { bankName: '', logoUrl: '' }]
              })}
              className="flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary-strong)] hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add bank
            </button>
          </div>
          {(project.bankApprovals || []).map((bank, idx) => (
            <div key={idx} className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[var(--text-secondary)]">Bank #{idx + 1}</span>
                <button
                  type="button"
                  aria-label={`Remove bank ${idx + 1}`}
                  onClick={() => setProject({
                    ...project,
                    bankApprovals: (project.bankApprovals || []).filter((_, i) => i !== idx)
                  })}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor={`bank-name-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">Bank name</label>
                  <input id={`bank-name-${idx}`} type="text" value={bank.bankName}
                    onChange={e => setProject({
                      ...project,
                      bankApprovals: (project.bankApprovals || []).map((b, i) => i === idx ? { ...b, bankName: e.target.value } : b)
                    })}
                    placeholder="e.g. SBI, HDFC"
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`bank_approvals.${idx}.bankName`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`bank_approvals.${idx}.bankName`)}
                </div>
                <div className="space-y-1">
                  <label htmlFor={`bank-logo-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">Logo URL (optional)</label>
                  <input id={`bank-logo-${idx}`} type="url" value={bank.logoUrl || ''}
                    onChange={e => setProject({
                      ...project,
                      bankApprovals: (project.bankApprovals || []).map((b, i) => i === idx ? { ...b, logoUrl: e.target.value } : b)
                    })}
                    placeholder="https://..."
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`bank_approvals.${idx}.logoUrl`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`bank_approvals.${idx}.logoUrl`)}
                </div>
              </div>
            </div>
          ))}
          {(project.bankApprovals || []).length === 0 && (
            <p className="text-xs italic text-[var(--text-muted)]">No bank approvals added yet.</p>
          )}
        </div>
      </div>

      {/* RERA Status */}
      <div id="rera" className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">RERA status</h3>
        <div className="max-w-xs">
          <select
            aria-label="RERA registration status"
            value={project.reraStatus || 'not_registered'}
            onChange={(e) => setProject({ ...project, reraStatus: e.target.value as Project['reraStatus'] })}
            className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${errors.rera_status ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
          >
            <option value="registered">Registered</option>
            <option value="expired">Expired</option>
            <option value="pending">Pending</option>
            <option value="not_registered">Not Registered</option>
          </select>
          {renderFieldError('rera_status')}
        </div>
      </div>

      {/* RERA Registrations */}
      <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">
          RERA registrations
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          Add one or multiple RERA registration numbers. Each gets its own QR code on the property page.
        </p>

        <div className="space-y-3">
          {(project.reraRegistrations || []).map((reg, idx) => (
            <div key={reg.id} className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[var(--text-secondary)]">Registration #{idx + 1}</span>
                <button
                  type="button"
                  aria-label={`Remove RERA registration ${idx + 1}`}
                  onClick={() => setProject({
                    ...project,
                    reraRegistrations: (project.reraRegistrations || []).filter(r => r.id !== reg.id)
                  })}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label htmlFor={`rera-id-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">RERA number *</label>
                  <input id={`rera-id-${idx}`} type="text" value={reg.reraId}
                    onChange={e => setProject({
                      ...project,
                      reraRegistrations: (project.reraRegistrations || []).map(r =>
                        r.id === reg.id ? { ...r, reraId: e.target.value } : r
                      )
                    })}
                    placeholder="e.g. P52100047931"
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 font-mono text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`rera_registrations.${idx}.reraId`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`rera_registrations.${idx}.reraId`)}
                </div>
                <div className="space-y-1">
                  <label htmlFor={`rera-link-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">RERA portal link</label>
                  <input id={`rera-link-${idx}`} type="url" value={reg.reraLink || ''}
                    onChange={e => setProject({
                      ...project,
                      reraRegistrations: (project.reraRegistrations || []).map(r =>
                        r.id === reg.id ? { ...r, reraLink: e.target.value } : r
                      )
                    })}
                    placeholder="https://maharera.mahaonline.gov.in/..."
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`rera_registrations.${idx}.reraLink`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`rera_registrations.${idx}.reraLink`)}
                </div>
                <div className="space-y-1">
                  <label htmlFor={`rera-desc-${idx}`} className="text-xs font-semibold text-[var(--text-secondary)]">Description (optional)</label>
                  <input id={`rera-desc-${idx}`} type="text" value={reg.description || ''}
                    onChange={e => setProject({
                      ...project,
                      reraRegistrations: (project.reraRegistrations || []).map(r =>
                        r.id === reg.id ? { ...r, description: e.target.value } : r
                      )
                    })}
                    placeholder="e.g. Tower 1-2"
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${errors[`rera_registrations.${idx}.description`] ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                  {renderFieldError(`rera_registrations.${idx}.description`)}
                </div>
              </div>
            </div>
          ))}
        </div>

        <button type="button"
          onClick={() => setProject({
            ...project,
            reraRegistrations: [
              ...(project.reraRegistrations || []),
              { id: crypto.randomUUID(), reraId: '', reraLink: '', description: '' }
            ]
          })}
          className="flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-4 py-2 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary-strong)] hover:text-white">
          <Plus className="h-3.5 w-3.5" /> Add RERA registration
        </button>
      </div>

      {/* Legal & Compliance */}
      <div id="legal" className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Legal &amp; compliance</h3>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={project.litigation || false}
                onChange={(e) => setProject({...project, litigation: e.target.checked})}
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary-strong)]"
              />
              <span className="text-sm font-medium text-[var(--text-primary)]">Litigation</span>
            </label>
            {project.litigation && (
              <div className="space-y-1 pl-7">
                <label htmlFor="project-litigation-details" className="text-xs font-semibold text-[var(--text-secondary)]">Litigation details</label>
                <textarea
                  id="project-litigation-details"
                  value={project.litigationDetails || ''}
                  onChange={(e) => setProject({...project, litigationDetails: e.target.value})}
                  className={`min-h-[80px] w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${errors.litigation_details ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
                  placeholder="Describe any ongoing litigation..."
                />
                {renderFieldError('litigation_details')}
              </div>
            )}
          </div>
          <div className="space-y-4">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={project.commencementCertificate || false}
                onChange={(e) => setProject({...project, commencementCertificate: e.target.checked})}
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary-strong)]"
              />
              <span className="text-sm font-medium text-[var(--text-primary)]">Commencement certificate</span>
            </label>
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={project.occupancyCertificate || false}
                onChange={(e) => setProject({...project, occupancyCertificate: e.target.checked})}
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary-strong)]"
              />
              <span className="text-sm font-medium text-[var(--text-primary)]">Occupancy certificate</span>
            </label>
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="project-legal-notes" className="text-xs font-semibold text-[var(--text-secondary)]">Legal notes</label>
          <textarea
            id="project-legal-notes"
            value={project.legalNotes || ''}
            onChange={(e) => setProject({...project, legalNotes: e.target.value})}
            className={`min-h-[80px] w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${errors.legal_notes ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
            placeholder="Any additional legal notes..."
          />
          {renderFieldError('legal_notes')}
        </div>
      </div>

      {/* Pros & Cons */}
      <div id="pros-cons" className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
          <h3 className="text-sm font-bold text-[var(--success)]">Pros</h3>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Add a project pro"
              value={newPro}
              onChange={(e) => setNewPro(e.target.value)}
              className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              placeholder="Add a pro..."
            />
            <button
              type="button"
              aria-label="Add pro"
              onClick={() => { if(newPro) { setProject({...project, pros: [...(project.pros || []), newPro]}); setNewPro(""); } }}
              className="rounded-[var(--radius-xs)] bg-[var(--success-light)] p-2 text-[var(--success)] transition-colors duration-150 hover:opacity-80"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            {project.pros?.map((pro, i) => (
              <div key={i} className="flex items-center justify-between rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-2 text-xs">
                <span>{pro}</span>
                <button type="button" aria-label={`Remove pro ${pro}`} onClick={() => setProject({...project, pros: project.pros?.filter((_, idx) => idx !== i)})} className="text-[var(--danger)]">
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {renderFieldError('pros')}
          </div>
        </div>

        <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
          <h3 className="text-sm font-bold text-[var(--danger)]">Cons</h3>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Add a project con"
              value={newCon}
              onChange={(e) => setNewCon(e.target.value)}
              className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              placeholder="Add a con..."
            />
            <button
              type="button"
              aria-label="Add con"
              onClick={() => { if(newCon) { setProject({...project, cons: [...(project.cons || []), newCon]}); setNewCon(""); } }}
              className="rounded-[var(--radius-xs)] bg-[var(--danger-light)] p-2 text-[var(--danger)] transition-colors duration-150 hover:opacity-80"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            {project.cons?.map((con, i) => (
              <div key={i} className="flex items-center justify-between rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-2 text-xs">
                <span>{con}</span>
                <button type="button" aria-label={`Remove con ${con}`} onClick={() => setProject({...project, cons: project.cons?.filter((_, idx) => idx !== i)})} className="text-[var(--danger)]">
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {renderFieldError('cons')}
          </div>
        </div>
      </div>


      {/* Amenities */}
      <div id="amenities-nearby" className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Amenities</h3>
        <AmenityLibraryManager
          selectedInternal={project.internalAmenities || []}
          selectedExternal={project.externalAmenities || []}
          onChangeInternal={(items) => setProject({ ...project, internalAmenities: items })}
          onChangeExternal={(items) => setProject({ ...project, externalAmenities: items })}
        />
      </div>

      {/* Nearby Locations */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <NearbyLocationsForm
          value={(project.nearbyLocations as ManualNearbyLocation[]) || []}
          onChange={(locs) => setProject({ ...project, nearbyLocations: locs })}
          errors={errors}
        />
        {renderFieldError('nearby_locations')}
      </div>

      <div className="flex justify-end gap-3 pb-20 pt-4 md:pb-4">
        <button
          type="button"
          onClick={handleSaveDraft}
          disabled={isLoading || isSavingDraft}
          className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] disabled:opacity-50"
        >
          {isSavingDraft ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Save className="h-4 w-4" />}
          <span>Save draft</span>
        </button>
        <button
          type="submit"
          disabled={isLoading || isSavingDraft}
          className="flex items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-8 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Save className="h-4 w-4" />}
          <span>{initialData ? 'Update project' : 'Publish project'}</span>
        </button>
      </div>
    </form>
  );
}
