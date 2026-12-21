// School context: loads the schools the current user can access and tracks
// the selected school. All school-scoped screens (students, guardians, staff,
// enrollments, classes, academic years) require a selected school because the
// backend mandates a school_id query parameter on those list endpoints.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api } from './api';
import { useAuth } from './auth';
import type { SchoolResponse } from '../types';

const SELECTED_SCHOOL_KEY = 'meritmatrix.selectedSchoolId';

export interface SchoolOption { id: string; name: string; }

interface SchoolContextValue {
  schools: SchoolResponse[];
  loading: boolean;
  error: string | null;
  selectedSchool: SchoolResponse | null;
  selectSchool: (schoolId: string) => void;
  searchSchools: (query: string) => Promise<SchoolOption[]>;
  refresh: () => Promise<void>;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);

export function SchoolProvider({ children }: { children: ReactNode }) {
  const { user, hasRole } = useAuth();
  const isSuperAdmin = hasRole('SUPER_ADMIN');
  const [schools, setSchools] = useState<SchoolResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSchoolDetails, setSelectedSchoolDetails] = useState<SchoolResponse | null>(null);
  const selectionRequestRef = useRef(0);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(
    () => localStorage.getItem(SELECTED_SCHOOL_KEY),
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.get<SchoolResponse[]>('/api/v1/schools', { limit: 200 });
      setSchools(list);
    } catch (err) {
      setSchools([]);
      setError(err instanceof Error ? err.message : 'Failed to load schools');
    } finally {
      setLoading(false);
    }
  }, []);

  // Guardian users select only from linked schools inside the guardian portal.
  // The global school list is reserved for staff/admin users.
  useEffect(() => {
    const isGuardian = (user?.roles ?? []).some((role) => ['GUARDIAN', 'PARENT'].includes(role.name));
    if (user && !isGuardian) {
      void refresh();
    } else {
      setSchools([]);
      if (!user) {
        setSelectedSchoolId(null);
        localStorage.removeItem(SELECTED_SCHOOL_KEY);
      }
    }
  }, [user, refresh]);

  // A non-super-admin with exactly one accessible school should enter it
  // automatically. Only platform admins (or users assigned to multiple
  // schools) need to make an explicit selection.
  useEffect(() => {
    if (!user || isSuperAdmin || loading || schools.length !== 1) return;
    const onlySchool = schools[0];
    if (selectedSchoolId !== onlySchool.id) {
      setSelectedSchoolId(onlySchool.id);
      localStorage.setItem(SELECTED_SCHOOL_KEY, onlySchool.id);
    }
  }, [user, isSuperAdmin, loading, schools, selectedSchoolId]);

  // Persist selection; drop it if the user loses access to that school.
  useEffect(() => {
    if (!loading && selectedSchoolId && schools.length > 0) {
      if (!schools.some((s) => s.id === selectedSchoolId) && selectedSchoolDetails?.id !== selectedSchoolId) {
        setSelectedSchoolId(null);
        localStorage.removeItem(SELECTED_SCHOOL_KEY);
      }
    }
  }, [loading, schools, selectedSchoolId, selectedSchoolDetails, isSuperAdmin]);

  const searchSchools = useCallback(async (query: string): Promise<SchoolOption[]> => {
    const result = await api.get<{ items: SchoolOption[] }>('/api/v1/schools/search', {
      q: query,
      limit: 20,
      offset: 0,
    });
    return result.items;
  }, []);

  const selectSchool = useCallback((schoolId: string) => {
    const nextSchoolId = schoolId.trim();
    const requestId = ++selectionRequestRef.current;
    if (!nextSchoolId) {
      setSelectedSchoolId(null);
      setSelectedSchoolDetails(null);
      localStorage.removeItem(SELECTED_SCHOOL_KEY);
      return;
    }
    setSelectedSchoolId(nextSchoolId);
    localStorage.setItem(SELECTED_SCHOOL_KEY, nextSchoolId);
    const cached = schools.find((school) => school.id === nextSchoolId);
    if (cached) {
      setSelectedSchoolDetails(cached);
      return;
    }
    setSelectedSchoolDetails(null);
    void api.get<SchoolResponse>(`/api/v1/schools/${nextSchoolId}`)
      .then((school) => {
        if (selectionRequestRef.current === requestId) setSelectedSchoolDetails(school);
      })
      .catch(() => {
        if (selectionRequestRef.current === requestId) {
          setSelectedSchoolId(null);
          localStorage.removeItem(SELECTED_SCHOOL_KEY);
        }
      });
  }, [schools]);

  const selectedSchool = useMemo(
    () => selectedSchoolDetails?.id === selectedSchoolId
      ? selectedSchoolDetails
      : schools.find((s) => s.id === selectedSchoolId) ?? null,
    [schools, selectedSchoolId, selectedSchoolDetails],
  );

  const value = useMemo(
    () => ({ schools, loading, error, selectedSchool, selectSchool, searchSchools, refresh }),
    [schools, loading, error, selectedSchool, selectSchool, searchSchools, refresh],
  );

  return <SchoolContext.Provider value={value}>{children}</SchoolContext.Provider>;
}

export function useSchool(): SchoolContextValue {
  const ctx = useContext(SchoolContext);
  if (!ctx) throw new Error('useSchool must be used within SchoolProvider');
  return ctx;
}