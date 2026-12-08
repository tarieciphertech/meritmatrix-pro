import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useSchool } from '../lib/school-context';
import { Button, Card, EmptyState, ErrorBanner, PageHeader, Select, Spinner } from '../components/ui';

type AuditEvent = {
  id: string;
  school_id: string | null;
  actor_user_id: string | null;
  actor_name: string;
  actor_identifier: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string | null;
};

const PAGE_SIZE = 50;
const ACTIONS = [
  'attendance.register_saved', 'assessment.created', 'assessment.updated',
  'assessment.results_published', 'assessment.results_unpublished', 'assessment.marks_saved',
  'assessment.marks_submitted_for_review', 'assessment.marks_returned_to_draft',
  'grading_scale.replaced', 'fees.charge_created', 'fees.payment_recorded',
  'student.created', 'student.updated', 'student.archived',
  'staff.created', 'staff.updated', 'staff.archived', 'staff.account_provisioned',
  'enrollment.created', 'enrollment.updated', 'enrollment.completed',
  'enrollment.withdrawn', 'enrollment.cancelled',
  'teaching_assignment.created', 'teaching_assignment.updated', 'teaching_assignment.deactivated',
  'school.created', 'school.configuration_updated', 'school.deactivated',
  'school.admin_account_created',
];

const ACTION_LABELS: Record<string, string> = {
  'attendance.register_saved': 'Attendance register saved',
  'assessment.created': 'Assessment created',
  'assessment.updated': 'Assessment updated',
  'assessment.results_published': 'Results published',
  'assessment.results_unpublished': 'Results publication withdrawn',
  'assessment.marks_saved': 'Learner marks saved',
  'assessment.marks_submitted_for_review': 'Marks submitted for review',
  'assessment.marks_returned_to_draft': 'Marks returned for editing',
  'grading_scale.replaced': 'Grading scale updated',
  'fees.charge_created': 'New fee added',
  'fees.payment_recorded': 'Payment recorded',
  'student.created': 'New student registered',
  'student.updated': 'Student information updated',
  'student.archived': 'Student record archived',
  'staff.created': 'Staff member added',
  'staff.updated': 'Staff information updated',
  'staff.archived': 'Staff record archived',
  'staff.account_provisioned': 'Staff login account created',
  'enrollment.created': 'Student enrolled',
  'enrollment.updated': 'Enrollment updated',
  'enrollment.completed': 'Enrollment completed',
  'enrollment.withdrawn': 'Enrollment withdrawn',
  'enrollment.cancelled': 'Enrollment cancelled',
  'teaching_assignment.created': 'Teaching responsibility assigned',
  'teaching_assignment.updated': 'Teaching assignment updated',
  'teaching_assignment.deactivated': 'Teaching assignment ended',
  'school.created': 'School created',
  'school.configuration_updated': 'School details updated',
  'school.deactivated': 'School deactivated',
  'school.admin_account_created': 'School administrator account created',
};

const FIELD_LABELS: Record<string, string> = {
  attendance_date: 'Attendance date',
  session: 'Session',
  entries_count: 'Learners on register',
  saved_count: 'Attendance entries saved',
  cleared_count: 'Entries cleared',
  status_counts: 'Attendance summary',
  staff_number: 'Staff number',
  position: 'Position',
  role: 'Access role',
  email: 'Email address',
  login_email: 'Login email',
  must_change_password: 'Password change required',
  start_date: 'Start date',
  end_date: 'End date',
  weekday: 'Day of week',
  changed_fields: 'Information updated',
  amount: 'Amount',
  payment_method: 'Payment method',
  reference: 'Reference',
  status: 'Status',
  title: 'Title',
  name: 'Name',
};

const HIDDEN_DETAIL_KEYS = new Set([
  'staff_id', 'class_subject_id', 'login_user_id', 'user_id',
  'student_id', 'guardian_id', 'school_id', 'actor_user_id',
]);

const ENTITY_LABELS: Record<string, string> = {
  school: 'School details',
  school_admin: 'School administrator',
  attendance_register: 'Attendance register',
  assessment: 'Assessment',
  grading_scale: 'Grading scale',
  fee_charge: 'School fee',
  fee_payment: 'Fee payment',
  student: 'Student record',
  staff: 'Staff record',
  enrollment: 'Student enrollment',
  teaching_assignment: 'Teaching assignment',
  timetable_entry: 'Timetable entry',
};

function readable(value: string) {
  return value.replaceAll('_', ' ').replaceAll('.', ' · ').replace(/\\b\\w/g, letter => letter.toUpperCase());
}

function actionLabel(action: string) {
  return ACTION_LABELS[action] ?? readable(action);
}

function entityLabel(entity: string) {
  return ENTITY_LABELS[entity] ?? readable(entity);
}

function fieldLabel(key: string) {
  return FIELD_LABELS[key] ?? readable(key);
}

function displayValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Not set';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    if (key === 'status_counts') {
      return Object.entries(value as Record<string, unknown>)
        .map(([status, count]) => `${readable(status)}: ${count}`).join(' · ');
    }
    return Object.entries(value as Record<string, unknown>)
      .map(([label, count]) => `${readable(label)}: ${String(count)}`).join(' · ');
  }
  if ((key.endsWith('_date') || key === 'start_date' || key === 'end_date') && typeof value === 'string') {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toLocaleDateString();
  }
  if (key === 'session') return readable(String(value));
  if (key === 'weekday' && typeof value === 'number') {
    return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][value] ?? String(value);
  }
  return String(value);
}

function visibleDetails(details: Record<string, unknown>) {
  return Object.entries(details ?? {}).filter(([key, value]) =>
    !HIDDEN_DETAIL_KEYS.has(key) && !key.endsWith('_id') &&
    key !== 'changed_fields' && value !== null && value !== undefined && value !== ''
  );
}

function eventSummary(event: AuditEvent): string {
  const details = event.details ?? {};
  switch (event.action) {
    case 'attendance.register_saved': {
      const saved = details.saved_count ?? details.entries_count;
      const date = details.attendance_date ? displayValue('attendance_date', details.attendance_date) : '';
      return `Attendance for ${date || 'the selected date'} was saved${saved !== undefined ? ` for ${saved} learner(s)` : ''}.`;
    }
    case 'staff.account_provisioned':
      return `A login account was set up for this staff member${details.role ? ` with the ${readable(String(details.role))} role` : ''}.`;
    case 'teaching_assignment.created':
      return 'A staff member was assigned to teach a class and subject.';
    case 'teaching_assignment.deactivated':
      return 'A teaching assignment was brought to an end.';
    case 'school.configuration_updated':
      return 'The school profile or configuration was changed.';
    case 'school.admin_account_created':
      return 'A new school administrator login was created.';
    default: {
      const subject = entityLabel(event.entity_type).toLowerCase();
      if (event.action.endsWith('.created')) return `A new ${subject} was added.`;
      if (event.action.endsWith('.updated')) return `Information for ${subject} was changed.`;
      if (event.action.endsWith('.archived')) return `A ${subject} was archived.`;
      if (event.action.endsWith('.withdrawn')) return `A ${subject} was withdrawn.`;
      if (event.action.endsWith('.cancelled')) return `A ${subject} was cancelled.`;
      if (event.action.endsWith('.completed')) return `A ${subject} was marked as completed.`;
      return `${actionLabel(event.action)}.`;
    }
  }
}

function formatTimestamp(value: string | null) {
  if (!value) return 'Date not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date not recorded' : date.toLocaleString();
}

export default function AuditLogsPage() {
  const { selectedSchool } = useSchool();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const activeSchoolIdRef = useRef<string | null>(selectedSchool?.id ?? null);
  activeSchoolIdRef.current = selectedSchool?.id ?? null;

  useEffect(() => {
    requestIdRef.current += 1;
    setEvents([]);
    setError(null);
    setOffset(0);
    setLoading(false);
  }, [selectedSchool?.id]);

  const loadEvents = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    if (!selectedSchool) { setEvents([]); setLoading(false); return; }
    const requestSchoolId = selectedSchool.id;
    setLoading(true);
    setError(null);
    try {
      const rows = await api.get<AuditEvent[]>('/api/v1/audit-logs', {
        school_id: requestSchoolId,
        limit: PAGE_SIZE,
        offset,
        ...(action ? { action } : {}),
        ...(entityType ? { entity_type: entityType } : {}),
      });
      if (requestIdRef.current !== requestId || activeSchoolIdRef.current !== requestSchoolId) return;
      setEvents(rows);
    } catch (err) {
      if (requestIdRef.current !== requestId || activeSchoolIdRef.current !== requestSchoolId) return;
      setEvents([]);
      setError(err instanceof Error ? err.message : 'Could not load audit history.');
    } finally {
      if (requestIdRef.current === requestId && activeSchoolIdRef.current === requestSchoolId) setLoading(false);
    }
  }, [selectedSchool, action, entityType, offset]);

  useEffect(() => { void loadEvents(); }, [loadEvents]);

  function changeAction(value: string) { setAction(value); setOffset(0); }
  function changeEntityType(value: string) { setEntityType(value); setOffset(0); }

  if (!selectedSchool) return <div><PageHeader title="Audit History" subtitle="Review important school activity in clear, everyday language." /><Card className="p-6">Choose a school from the selector above.</Card></div>;

  return <div className="space-y-5">
    <PageHeader
      title="Audit History"
      subtitle={`A clear record of changes and important activity at ${selectedSchool.name}.`}
      actions={<Button variant="secondary" onClick={() => void loadEvents()} disabled={loading}>Refresh activity</Button>}
    />
    {error && <ErrorBanner message={error} onRetry={() => void loadEvents()} />}
    <Card className="p-4">
      <div className="mb-3">
        <p className="font-semibold text-slate-900">Find an activity</p>
        <p className="text-sm text-slate-500">Narrow the list by the type of action or the school record involved.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">Activity
          <Select className="mt-1" value={action} onChange={e => changeAction(e.target.value)}>
            <option value="">All activity</option>
            {ACTIONS.map(item => <option key={item} value={item}>{actionLabel(item)}</option>)}
          </Select>
        </label>
        <label className="text-sm font-medium text-slate-700">Area
          <Select className="mt-1" value={entityType} onChange={e => changeEntityType(e.target.value)}>
            <option value="">All areas</option>
            {['school', 'school_admin', 'attendance_register', 'assessment', 'grading_scale', 'fee_charge', 'fee_payment', 'student', 'staff', 'enrollment', 'teaching_assignment', 'timetable_entry'].map(item => <option key={item} value={item}>{entityLabel(item)}</option>)}
          </Select>
        </label>
      </div>
    </Card>

    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">Activity timeline</h2>
          <p className="text-sm text-slate-500">Most recent activity appears first.</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{events.length} {events.length === 1 ? 'event' : 'events'} on this page</span>
      </div>

      {loading ? <Card className="p-6"><Spinner label="Loading school activity…" /></Card> :
        events.length === 0 ? <Card className="p-6"><EmptyState title="No activity found" hint="Try changing the filters, or check again after someone makes a change in the school system." /></Card> :
          events.map(event => {
            const changedFields = Array.isArray(event.details?.changed_fields) ? event.details.changed_fields : [];
            const details = visibleDetails(event.details ?? {});
            return <Card key={event.id} className="p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{entityLabel(event.entity_type)}</span>
                    <span className="text-xs text-slate-500">{formatTimestamp(event.created_at)}</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{actionLabel(event.action)}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{eventSummary(event)}</p>
                  <p className="mt-3 text-sm text-slate-700">
                    <span className="font-medium">{event.actor_name || 'Unknown user'}</span>
                    {event.actor_identifier && <span className="text-slate-500"> · {event.actor_identifier}</span>}
                  </p>
                </div>
              </div>

              {changedFields.length > 0 && <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Information updated</p>
                <div className="flex flex-wrap gap-2">
                  {changedFields.map((field, index) => <span key={String(field) + index} className="rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">{readable(String(field))}</span>)}
                </div>
              </div>}

              {details.length > 0 && <div className="mt-4 grid gap-x-6 gap-y-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                {details.map(([key, value]) => <div key={key} className="min-w-0">
                  <p className="text-xs text-slate-500">{fieldLabel(key)}</p>
                  <p className="mt-0.5 break-words text-sm font-medium text-slate-800">{displayValue(key, value)}</p>
                </div>)}
              </div>}

              <details className="mt-4 border-t border-slate-100 pt-3">
                <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-800">View record reference and technical details</summary>
                <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3">
                  <p className="break-all text-xs text-slate-600">Record reference: {event.entity_id ?? 'Not available'}</p>
                  <p className="break-all text-xs text-slate-600">Activity reference: {event.id}</p>
                  {Object.keys(event.details ?? {}).length > 0 && <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs text-slate-600">{JSON.stringify(event.details, null, 2)}</pre>}
                </div>
              </details>
            </Card>;
          })}
    </div>

    <Card className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-slate-500">Showing up to {PAGE_SIZE} activities per page. Older records remain available using Next.</p>
      <div className="flex gap-2 sm:justify-end">
        <Button variant="secondary" disabled={loading || offset === 0} onClick={() => setOffset(value => Math.max(0, value - PAGE_SIZE))}>Previous</Button>
        <Button variant="secondary" disabled={loading || events.length < PAGE_SIZE} onClick={() => setOffset(value => value + PAGE_SIZE)}>Next</Button>
      </div>
    </Card>
  </div>;
}
