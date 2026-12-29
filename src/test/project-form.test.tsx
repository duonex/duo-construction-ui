import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { Project } from '@/lib/types';

const mockMutate = vi.fn();
const leafletMocks = vi.hoisted(() => ({
  setLatLng: vi.fn(),
  setRadius: vi.fn(),
  setView: vi.fn(),
  panTo: vi.fn(),
  markerInstance: null as null | {
    setLatLng: ReturnType<typeof vi.fn>;
    getLatLng: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn>;
    addTo: ReturnType<typeof vi.fn>;
  },
  circleInstance: null as null | {
    setLatLng: ReturnType<typeof vi.fn>;
    setRadius: ReturnType<typeof vi.fn>;
    addTo: ReturnType<typeof vi.fn>;
  },
  mapClickHandler: null as null | ((e: { latlng: { lat: number; lng: number } }) => void),
  markerDragHandler: null as null | (() => void),
}));

vi.mock('leaflet', () => {
  const mapObj = {
    on: vi.fn((ev: string, cb: (e: { latlng: { lat: number; lng: number } }) => void) => {
      if (ev === 'click') leafletMocks.mapClickHandler = cb;
    }),
    setView: leafletMocks.setView,
    panTo: leafletMocks.panTo,
    getZoom: vi.fn(() => 16),
    remove: vi.fn(),
    removeLayer: vi.fn(),
    invalidateSize: vi.fn(),
  };
  return {
    default: {
      icon: vi.fn(() => ({})),
      map: vi.fn(() => mapObj),
      tileLayer: vi.fn(() => ({ addTo: vi.fn(() => ({})) })),
      marker: vi.fn(() => {
        leafletMocks.markerInstance = {
          setLatLng: leafletMocks.setLatLng,
          getLatLng: vi.fn(() => ({ lat: 9.93, lng: 78.12 })),
          on: vi.fn((ev: string, cb: () => void) => {
            if (ev === 'dragend') leafletMocks.markerDragHandler = cb;
          }),
          addTo: vi.fn(() => leafletMocks.markerInstance!),
        };
        return leafletMocks.markerInstance;
      }),
      circle: vi.fn(() => {
        leafletMocks.circleInstance = {
          setLatLng: vi.fn(),
          setRadius: leafletMocks.setRadius,
          addTo: vi.fn(() => leafletMocks.circleInstance!),
        };
        return leafletMocks.circleInstance;
      }),
    },
  };
});

vi.mock('@/hooks/use-api', () => ({
  useApiQuery: () => ({ data: undefined, isLoading: false, error: null }),
  useAction: () => ({ mutate: mockMutate, isPending: false }),
}));

vi.mock('@/hooks/use-lookups', () => ({
  useMasterOptions: () => ({ options: [{ value: 10, label: 'CL-0010 · Anitha' }] }),
}));

import { ProjectForm } from '@/pages/projects/ProjectForm';

function renderForm(project: Project | null = null) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ProjectForm project={project} onClose={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ProjectForm Attendance Settings & Interactive Map', () => {
  beforeEach(() => {
    mockMutate.mockReset();
    leafletMocks.setLatLng.mockReset();
    leafletMocks.setRadius.mockReset();
    leafletMocks.setView.mockReset();
    leafletMocks.panTo.mockReset();
    leafletMocks.mapClickHandler = null;
    leafletMocks.markerDragHandler = null;
    vi.restoreAllMocks();
  });

  it('renders only LOCATION and SELFIE_AND_LOCATION check-in methods and defaults radius to 200m', () => {
    renderForm(null);

    expect(screen.getByText(/Attendance & Check-in Settings/i)).toBeInTheDocument();
    expect(screen.getByText(/Check-in Site/i)).toBeInTheDocument();

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);
    expect(screen.getByDisplayValue('LOCATION')).toBeInTheDocument();
    expect(screen.getByDisplayValue('SELFIE_AND_LOCATION')).toBeInTheDocument();

    const radiusInput = screen.getByLabelText(/Allowed Attendance Radius/i) as HTMLInputElement;
    expect(radiusInput.value).toBe('200');
  });

  it('supports Nominatim search, marker drag, manual coordinates, current location, and radius updates on create', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [
        { place_id: 1, display_name: 'Sattur, Virudhunagar, Tamil Nadu', lat: '9.3547', lon: '77.9175' },
      ],
    } as Response);

    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: { latitude: 11.0168, longitude: 76.9558, accuracy: 12 } as GeolocationCoordinates,
        timestamp: Date.now(),
      } as GeolocationPosition);
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    renderForm(null);

    // Search for Sattur
    const searchInput = screen.getByPlaceholderText('Search address, city, place or coordinates');
    fireEvent.change(searchInput, { target: { value: 'Sattur' } });
    fireEvent.click(screen.getByRole('button', { name: /^search$/i }));

    const latInput = screen.getByLabelText(/^Latitude$/i) as HTMLInputElement;
    const lngInput = screen.getByLabelText(/^Longitude$/i) as HTMLInputElement;

    await waitFor(() => {
      expect(latInput.value).toBe('9.354700');
      expect(lngInput.value).toBe('77.917500');
    });

    // Drag marker updates lat/lng
    leafletMocks.markerDragHandler?.();
    await waitFor(() => {
      expect(latInput.value).toBe('9.930000');
      expect(lngInput.value).toBe('78.120000');
    });

    // Click map updates lat/lng
    leafletMocks.mapClickHandler?.({ latlng: { lat: 12.9165, lng: 79.1325 } });
    await waitFor(() => {
      expect(latInput.value).toBe('12.916500');
      expect(lngInput.value).toBe('79.132500');
    });

    // Manual coordinate input updates map marker
    fireEvent.change(latInput, { target: { value: '13.0827' } });
    fireEvent.change(lngInput, { target: { value: '80.2707' } });
    await waitFor(() => expect(leafletMocks.setLatLng).toHaveBeenCalledWith([13.0827, 80.2707]));

    // Radius change updates circle immediately
    const radiusInput = screen.getByLabelText(/Allowed Attendance Radius/i) as HTMLInputElement;
    fireEvent.change(radiusInput, { target: { value: '350' } });
    await waitFor(() => expect(leafletMocks.setRadius).toHaveBeenCalledWith(350));

    // Required GPS Accuracy (meters) supports configuring values above 100m (e.g. 400m) independently of radius
    const accuracyInput = screen.getByLabelText(/Required GPS Accuracy \(meters\)/i) as HTMLInputElement;
    fireEvent.change(accuracyInput, { target: { value: '400' } });

    // Use my current location updates coordinates
    fireEvent.click(screen.getByRole('button', { name: /use my current location/i }));
    await waitFor(() => {
      expect(latInput.value).toBe('11.016800');
      expect(lngInput.value).toBe('76.955800');
    });

    // Select LOCATION mode and submit
    fireEvent.change(screen.getByLabelText(/Project name/i), { target: { value: 'New Site' } });
    fireEvent.click(screen.getByDisplayValue('LOCATION'));
    fireEvent.submit(document.getElementById('project-form')!);

    expect(mockMutate).toHaveBeenCalledTimes(1);
    const call = mockMutate.mock.calls[0][0];
    expect(call.method).toBe('post');
    expect(call.path).toBe('/projects');
    expect(call.body.latitude).toBe(11.0168);
    expect(call.body.longitude).toBe(76.9558);
    expect(call.body.attendance_radius_m).toBe(350);
    expect(call.body.attendance_settings.required_gps_accuracy).toBe(400);
    expect(call.body.attendance_settings.check_in_method).toBe('LOCATION');
  });

  it('shows geolocation error without substituting a fallback location when permission is denied', async () => {
    const getCurrentPosition = vi.fn((_s: PositionCallback, error?: PositionErrorCallback) => {
      error?.({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'Denied' } as GeolocationPositionError);
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    renderForm(null);
    fireEvent.click(screen.getByRole('button', { name: /use my current location/i }));

    expect(await screen.findByText(/location permission denied/i)).toBeInTheDocument();
    expect((screen.getByLabelText(/^Latitude$/i) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(/^Longitude$/i) as HTMLInputElement).value).toBe('');
  });

  it('loads saved project coordinates, radius, and attendance settings in Edit mode', () => {
    const existing: Project = {
      id: 5,
      code: 'PRJ-0005',
      name: 'Vellore Bridge',
      description: null,
      project_type: 'Infrastructure',
      status: 'ACTIVE',
      client_id: 10,
      site_name: 'Katpadi',
      site_address: null,
      city: 'Vellore',
      latitude: 12.9698,
      longitude: 79.1559,
      attendance_radius_m: 250,
      attendance_settings: {
        check_in_method: 'LOCATION',
        location_mode: 'TOLERANT',
        required_gps_accuracy: 35,
        grace_period_minutes: 15,
        half_day_hours: 4.5,
        check_in_time: '08:30',
        check_out_time: '17:30',
      },
      total_sqft: null,
      budget: 1000000,
      progress: 10,
      start_date: null,
      expected_end_date: null,
      actual_end_date: null,
      client: null,
    };

    renderForm(existing);

    expect((screen.getByDisplayValue('LOCATION') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/^Latitude$/i) as HTMLInputElement).value).toBe('12.9698');
    expect((screen.getByLabelText(/^Longitude$/i) as HTMLInputElement).value).toBe('79.1559');
    expect((screen.getByLabelText(/Allowed Attendance Radius/i) as HTMLInputElement).value).toBe('250');
    const accuracyInput = screen.getByLabelText(/Required GPS Accuracy \(meters\)/i) as HTMLInputElement;
    expect(accuracyInput.value).toBe('35');
    expect((screen.getByLabelText(/Grace Period/i) as HTMLInputElement).value).toBe('15');
    expect((screen.getByLabelText(/Half-day Hours/i) as HTMLInputElement).value).toBe('4.5');

    fireEvent.change(accuracyInput, { target: { value: '400' } });
    fireEvent.submit(document.getElementById('project-form')!);
    expect(mockMutate).toHaveBeenCalledTimes(1);
    const call = mockMutate.mock.calls[0][0];
    expect(call.method).toBe('put');
    expect(call.path).toBe('/projects/5');
    expect(call.body.attendance_settings.check_in_method).toBe('LOCATION');
    expect(call.body.attendance_settings.location_mode).toBe('TOLERANT');
    expect(call.body.attendance_settings.required_gps_accuracy).toBe(400);
    expect(call.body.attendance_radius_m).toBe(250);
  });
});
