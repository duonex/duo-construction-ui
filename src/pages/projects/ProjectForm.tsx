import { useEffect, useState } from 'react';
import { Camera, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { useAction, useApiQuery } from '@/hooks/use-api';
import { useMasterOptions } from '@/hooks/use-lookups';
import { nullify, toInputDate } from '@/lib/format';
import type { AttendanceCheckInMethod, AttendanceLocationMode, Project, ProjectAttendanceSettings } from '@/lib/types';
import { Button, Input, Modal, SectionTitle, Select, TextArea } from '@/components/erp/ui';
import { ProjectLocationMap } from '@/components/projects/ProjectLocationMap';

export const PROJECT_STATUS_OPTIONS = [
  { value: 'PLANNING', label: 'Planning' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'ON_HOLD', label: 'On hold' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const CHECK_IN_METHODS: {
  value: AttendanceCheckInMethod;
  title: string;
  description: string;
  icon: typeof MapPin;
}[] = [
  {
    value: 'LOCATION',
    title: 'Location Only',
    description: 'Employee check-in using GPS location only. Camera will not open.',
    icon: MapPin,
  },
  {
    value: 'SELFIE_AND_LOCATION',
    title: 'Selfie & Location',
    description: 'Employee must capture a live selfie and be within the allowed GPS radius.',
    icon: Camera,
  },
];

const LOCATION_MODE_OPTIONS = [
  { value: 'STRICT', label: 'Strict (enforce required GPS accuracy)' },
  { value: 'TOLERANT', label: 'Tolerant (allow up to 2x GPS accuracy)' },
];

/** Create / edit a project with attendance settings and interactive site geofence map (Admin). */
export function ProjectForm({
  project,
  onClose,
  onSaved,
}: {
  project: Project | null;
  onClose: () => void;
  onSaved?: (id?: number) => void;
}) {
  const clients = useMasterOptions('CLIENT');
  const act = useAction(['/projects', '/attendance']);

  // Fallback query only if an existing project object was passed without attendance_settings
  const fallbackSettingsQ = useApiQuery<ProjectAttendanceSettings & { latitude?: number | null; longitude?: number | null; attendance_radius_m?: number }>(
    project && !project.attendance_settings ? `/attendance/settings/${project.id}` : null,
  );

  const initialSettings = project?.attendance_settings ?? fallbackSettingsQ.data ?? null;

  const [f, setF] = useState({
    name: project?.name ?? '',
    client_id: project?.client_id?.toString() ?? '',
    project_type: project?.project_type ?? '',
    status: project?.status ?? 'PLANNING',
    site_name: project?.site_name ?? '',
    site_address: project?.site_address ?? '',
    city: project?.city ?? '',
    total_sqft: project?.total_sqft?.toString() ?? '',
    budget: project?.budget?.toString() ?? '',
    start_date: toInputDate(project?.start_date),
    expected_end_date: toInputDate(project?.expected_end_date),
    actual_end_date: toInputDate(project?.actual_end_date),
    description: project?.description ?? '',
  });

  const [latitude, setLatitude] = useState(project?.latitude != null ? String(project.latitude) : '');
  const [longitude, setLongitude] = useState(project?.longitude != null ? String(project.longitude) : '');
  const [attendanceRadiusM, setAttendanceRadiusM] = useState(
    project?.attendance_radius_m != null ? String(project.attendance_radius_m) : '200',
  );

  const [checkInMethod, setCheckInMethod] = useState<AttendanceCheckInMethod>(
    initialSettings?.check_in_method ?? 'SELFIE_AND_LOCATION',
  );
  const [locationMode, setLocationMode] = useState<AttendanceLocationMode>(
    initialSettings?.location_mode ?? 'STRICT',
  );
  const [requiredGpsAccuracy, setRequiredGpsAccuracy] = useState(
    initialSettings?.required_gps_accuracy != null ? String(initialSettings.required_gps_accuracy) : '20',
  );
  const [gracePeriodMinutes, setGracePeriodMinutes] = useState(
    initialSettings?.grace_period_minutes != null ? String(initialSettings.grace_period_minutes) : '10',
  );
  const [halfDayHours, setHalfDayHours] = useState(
    initialSettings?.half_day_hours != null ? String(initialSettings.half_day_hours) : '4',
  );
  const [checkInTime, setCheckInTime] = useState(initialSettings?.check_in_time ?? '');
  const [checkOutTime, setCheckOutTime] = useState(initialSettings?.check_out_time ?? '');

  useEffect(() => {
    const s = project?.attendance_settings ?? fallbackSettingsQ.data;
    if (!s) return;
    setCheckInMethod(s.check_in_method ?? 'SELFIE_AND_LOCATION');
    setLocationMode(s.location_mode ?? 'STRICT');
    if (s.required_gps_accuracy != null) setRequiredGpsAccuracy(String(s.required_gps_accuracy));
    if (s.grace_period_minutes != null) setGracePeriodMinutes(String(s.grace_period_minutes));
    if (s.half_day_hours != null) setHalfDayHours(String(s.half_day_hours));
    setCheckInTime(s.check_in_time ?? '');
    setCheckOutTime(s.check_out_time ?? '');
  }, [project?.attendance_settings, fallbackSettingsQ.data]);

  useEffect(() => {
    const fb = fallbackSettingsQ.data;
    if (!fb) return;
    if (fb.latitude != null) setLatitude((prev) => (prev === '' ? String(fb.latitude) : prev));
    if (fb.longitude != null) setLongitude((prev) => (prev === '' ? String(fb.longitude) : prev));
    if (fb.attendance_radius_m != null && project?.attendance_radius_m == null) {
      setAttendanceRadiusM(String(fb.attendance_radius_m));
    }
  }, [fallbackSettingsQ.data, project?.attendance_radius_m]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();

    const latTrim = latitude.trim();
    const lngTrim = longitude.trim();
    if ((latTrim === '') !== (lngTrim === '')) {
      toast.error('Please enter both latitude and longitude, or leave both empty.');
      return;
    }

    let parsedLat: number | null = null;
    let parsedLng: number | null = null;
    if (latTrim !== '' && lngTrim !== '') {
      parsedLat = Number(latTrim);
      parsedLng = Number(lngTrim);
      if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
        toast.error('Latitude must be between -90 and 90.');
        return;
      }
      if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
        toast.error('Longitude must be between -180 and 180.');
        return;
      }
    }

    const parsedRadius = Number(attendanceRadiusM);
    if (!Number.isInteger(parsedRadius) || parsedRadius < 10 || parsedRadius > 5000) {
      toast.error('Allowed attendance radius must be a whole number between 10 and 5000 meters.');
      return;
    }

    const parsedAccuracy = Number(requiredGpsAccuracy);
    if (!Number.isInteger(parsedAccuracy) || parsedAccuracy < 1 || parsedAccuracy > 5000) {
      toast.error('Required GPS accuracy must be a whole number between 1 and 5000 meters.');
      return;
    }

    const parsedGrace = Number(gracePeriodMinutes);
    if (!Number.isInteger(parsedGrace) || parsedGrace < 0 || parsedGrace > 120) {
      toast.error('Grace period must be a whole number between 0 and 120 minutes.');
      return;
    }

    const parsedHalfDay = Number(halfDayHours);
    if (!Number.isFinite(parsedHalfDay) || parsedHalfDay < 0.01 || parsedHalfDay > 12) {
      toast.error('Half-day hours must be between 0.01 and 12.');
      return;
    }

    if (checkInTime && checkOutTime && checkOutTime <= checkInTime) {
      toast.error('Daily check-out time must be later than check-in time.');
      return;
    }

    const body = {
      ...nullify(f),
      client_id: f.client_id ? Number(f.client_id) : null,
      total_sqft: f.total_sqft === '' ? null : Number(f.total_sqft),
      budget: f.budget === '' ? 0 : Number(f.budget),
      latitude: parsedLat,
      longitude: parsedLng,
      attendance_radius_m: parsedRadius,
      attendance_settings: {
        check_in_method: checkInMethod,
        location_mode: locationMode,
        required_gps_accuracy: parsedAccuracy,
        grace_period_minutes: parsedGrace,
        half_day_hours: parsedHalfDay,
        check_in_time: checkInTime || null,
        check_out_time: checkOutTime || null,
      },
    };

    act.mutate(
      project
        ? { method: 'put', path: `/projects/${project.id}`, body, success: 'Project updated' }
        : { method: 'post', path: '/projects', body, success: 'Project created' },
      { onSuccess: (data) => (onClose(), onSaved?.(data?.id)) },
    );
  };

  return (
    <Modal
      title={project ? 'Edit project' : 'New project'}
      subtitle={project?.code}
      size="xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="project-form" loading={act.isPending}>
            {project ? 'Save changes' : 'Create project'}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={submit} className="space-y-6">
        {/* Project Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Project name" required value={f.name} onChange={set('name')} className="sm:col-span-2" />
          <Select label="Client" value={f.client_id} onChange={set('client_id')} placeholder="— No client —" options={clients.options} />
          <Input label="Project type" placeholder="Residential, Commercial…" value={f.project_type} onChange={set('project_type')} />
          <Select label="Status" value={f.status} onChange={set('status')} options={PROJECT_STATUS_OPTIONS} />
          <Input label="Budget (₹)" type="number" min="0" step="0.01" value={f.budget} onChange={set('budget')} />
          <Input label="Site name" value={f.site_name} onChange={set('site_name')} />
          <Input label="City" value={f.city} onChange={set('city')} />
          <TextArea label="Site address" rows={2} value={f.site_address} onChange={set('site_address')} className="sm:col-span-2" />
          <Input label="Built-up area (sq.ft)" type="number" min="0" step="0.01" value={f.total_sqft} onChange={set('total_sqft')} />
          <Input label="Start date" type="date" value={f.start_date} onChange={set('start_date')} />
          <Input label="Expected completion" type="date" value={f.expected_end_date} onChange={set('expected_end_date')} />
          {project && <Input label="Actual completion" type="date" value={f.actual_end_date} onChange={set('actual_end_date')} />}
          <TextArea label="Description" value={f.description} onChange={set('description')} className="sm:col-span-2" />
        </div>

        {/* Section 1: Attendance & Check-in Settings */}
        <div className="pt-2 border-t border-border space-y-4">
          <SectionTitle>Attendance &amp; Check-in Settings</SectionTitle>

          <div>
            <span className="block text-sm font-medium mb-2 text-foreground">Check-in Method</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Check-in Method">
              {CHECK_IN_METHODS.map((option) => {
                const Icon = option.icon;
                const selected = checkInMethod === option.value;
                return (
                  <label
                    key={option.value}
                    className={`cursor-pointer rounded-xl border p-4 flex items-start gap-3 transition-colors ${
                      selected
                        ? 'border-primary bg-primary/[0.05] ring-2 ring-primary/20'
                        : 'border-border bg-background hover:border-primary/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="check_in_method"
                      value={option.value}
                      checked={selected}
                      onChange={() => setCheckInMethod(option.value)}
                      className="mt-1 accent-primary"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <Icon className={`w-4 h-4 shrink-0 ${selected ? 'text-primary' : 'text-muted-foreground'}`} />
                        <span className="text-sm font-semibold text-foreground">{option.title}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{option.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Location Mode"
              value={locationMode}
              onChange={(e) => setLocationMode(e.target.value as AttendanceLocationMode)}
              options={LOCATION_MODE_OPTIONS}
            />
            <Input
              label="Required GPS Accuracy (meters)"
              type="number"
              min="1"
              max="5000"
              step="1"
              required
              value={requiredGpsAccuracy}
              onChange={(e) => setRequiredGpsAccuracy(e.target.value)}
              hint="Max acceptable device GPS error (1–5000 meters)"
            />
            <Input
              label="Grace Period (minutes)"
              type="number"
              min="0"
              max="120"
              step="1"
              required
              value={gracePeriodMinutes}
              onChange={(e) => setGracePeriodMinutes(e.target.value)}
              hint="Allowed minutes after check-in time"
            />
            <Input
              label="Half-day Hours"
              type="number"
              min="0.01"
              max="12"
              step="0.5"
              required
              value={halfDayHours}
              onChange={(e) => setHalfDayHours(e.target.value)}
              hint="Worked hours below this mark Half Day"
            />
            <Input
              label="Default Check-in Time (optional)"
              type="time"
              value={checkInTime}
              onChange={(e) => setCheckInTime(e.target.value)}
              hint="Project shift start if not set per employee"
            />
            <Input
              label="Default Check-out Time (optional)"
              type="time"
              value={checkOutTime}
              onChange={(e) => setCheckOutTime(e.target.value)}
              hint="Project shift end if not set per employee"
            />
          </div>
        </div>

        {/* Section 2 & 3: Check-in Site (Interactive Map + Radius) */}
        <div className="pt-2 border-t border-border space-y-3">
          <SectionTitle>Check-in Site</SectionTitle>
          <ProjectLocationMap
            latitude={latitude}
            longitude={longitude}
            radiusMeters={attendanceRadiusM}
            onCoordinatesChange={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
            onRadiusChange={setAttendanceRadiusM}
          />
        </div>
      </form>
    </Modal>
  );
}
