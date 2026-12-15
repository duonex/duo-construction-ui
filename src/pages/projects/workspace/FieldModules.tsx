import { useMemo, useState } from 'react';
import { Camera, CheckSquare, Cloud, Eye, EyeOff, FileText, Plus, Sun, Trash2, Upload, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { isAdmin, isClient, SITE_ROLES, hasRole } from '@/lib/access';
import { date, humanize, toInputDate } from '@/lib/format';
import { newWorkspaceId, useWorkspaceList } from '@/lib/project-workspace';
import type {
  GalleryPhoto,
  GalleryTag,
  Project,
  ProjectDocCategory,
  ProjectDocStatus,
  ProjectDocument,
  SiteMediaAttachment,
  SiteUpdate,
  SiteWeather,
} from '@/lib/types';
import {
  Button,
  Card,
  Checkbox,
  Column,
  DataTable,
  Empty,
  FilterBar,
  IconButton,
  Input,
  Metric,
  Modal,
  SearchBox,
  Select,
  StatusBadge,
  TextArea,
} from '@/components/erp/ui';
import { confirmThen } from '@/components/erp/dialogs';

const WEATHER_OPTS: { value: SiteWeather; label: string }[] = [
  { value: 'SUNNY', label: 'Sunny / Clear' },
  { value: 'CLOUDY', label: 'Cloudy' },
  { value: 'RAINY', label: 'Rainy (weather impact)' },
  { value: 'WINDY', label: 'Windy' },
];

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

/* ───────────── 4. Site Updates (DPR) ───────────── */

export function SiteUpdatesModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const client = isClient(user);
  const canPost = isAdmin(user) || hasRole(user, ...SITE_ROLES);
  const { rows, add, remove } = useWorkspaceList(project.id, 'siteUpdates');
  const milestones = useWorkspaceList(project.id, 'milestones').rows;
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-6">
      <Card
        title="Daily progress reports (Site Updates)"
        actions={
          canPost && (
            <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
              Log site update
            </Button>
          )
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Metric label="Total DPR entries" value={rows.length} />
          <Metric label="Latest report" value={rows[0] ? date(rows[0].date) : '—'} />
          <Metric label="Last workforce logged" value={rows[0] ? `${rows[0].workforce_count} workers` : '—'} />
          <Metric
            label="Photos logged"
            value={rows.reduce((sum, u) => sum + u.photos.filter((p) => !client || p.client_visible).length, 0)}
          />
        </div>
      </Card>

      {rows.length === 0 ? (
        <div className="stats-card">
          <Empty
            icon={CheckSquare}
            title="No site updates logged yet"
            hint="Record daily work progress, weather, manpower headcount, hindrances, and photos (photos auto-sync to Gallery)."
            action={
              canPost && (
                <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
                  Add first DPR
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((u) => {
            const visiblePhotos = client ? u.photos.filter((p) => p.client_visible) : u.photos;
            return (
              <Card
                key={u.id}
                title={u.title}
                actions={
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{date(u.date)}</span>
                    {canPost && (
                      <IconButton
                        icon={Trash2}
                        title="Delete update"
                        danger
                        onClick={() => confirmThen(`Delete DPR "${u.title}"?`, () => remove(u.id))}
                      />
                    )}
                  </div>
                }
              >
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground mb-3">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted">
                    {u.weather === 'SUNNY' ? <Sun className="w-3.5 h-3.5" /> : <Cloud className="w-3.5 h-3.5" />}
                    {humanize(u.weather)}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted">
                    <Users className="w-3.5 h-3.5" />
                    {u.workforce_count} on site
                  </span>
                  {u.milestone_title && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 text-primary font-medium">
                      Phase: {u.milestone_title}
                    </span>
                  )}
                  <span className="ml-auto">By {u.created_by_name}</span>
                </div>

                <p className="text-sm text-foreground whitespace-pre-line">{u.work_done}</p>

                {!client && u.hindrances && (
                  <div className="mt-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                    <b>Hindrances / Delays:</b> {u.hindrances}
                  </div>
                )}

                {visiblePhotos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                    {visiblePhotos.map((ph) => (
                      <div key={ph.id} className="rounded-xl overflow-hidden border border-border bg-muted/30">
                        <img src={ph.url} alt={ph.caption} className="w-full h-28 object-cover" />
                        <p className="text-[11px] text-muted-foreground px-2 py-1 truncate">{ph.caption || 'Site photo'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {creating && (
        <SiteUpdateModal
          projectId={project.id}
          authorName={user?.name ?? 'Site Engineer'}
          milestones={milestones.map((m) => ({ value: m.id, label: `${m.phase_code} · ${m.title}` }))}
          onClose={() => setCreating(false)}
          onSave={(item) => {
            add(item);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}

function SiteUpdateModal({
  projectId,
  authorName,
  milestones,
  onClose,
  onSave,
}: {
  projectId: number;
  authorName: string;
  milestones: { value: string; label: string }[];
  onClose: () => void;
  onSave: (item: SiteUpdate) => void;
}) {
  const [d, setD] = useState(toInputDate(new Date()));
  const [title, setTitle] = useState('');
  const [weather, setWeather] = useState<SiteWeather>('SUNNY');
  const [workforce, setWorkforce] = useState('12');
  const [milestoneId, setMilestoneId] = useState('');
  const [workDone, setWorkDone] = useState('');
  const [hindrances, setHindrances] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [clientVisible, setClientVisible] = useState(true);
  const [photos, setPhotos] = useState<SiteMediaAttachment[]>([]);

  const addPhotoUrl = () => {
    if (!photoUrl.trim()) return;
    setPhotos((prev) => [
      ...prev,
      { id: newWorkspaceId('ph'), url: photoUrl.trim(), caption: photoCaption.trim() || 'Site progress', client_visible: clientVisible },
    ]);
    setPhotoUrl('');
    setPhotoCaption('');
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await readImageAsDataUrl(file);
    setPhotos((prev) => [
      ...prev,
      { id: newWorkspaceId('ph'), url, caption: photoCaption.trim() || file.name, client_visible: clientVisible },
    ]);
    e.target.value = '';
  };

  return (
    <Modal
      title="Log Daily Progress Report (DPR)"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!title.trim() || !workDone.trim()}
            onClick={() =>
              onSave({
                id: newWorkspaceId('dpr'),
                project_id: projectId,
                date: d,
                title: title.trim(),
                weather,
                workforce_count: Math.max(0, Number(workforce) || 0),
                work_done: workDone.trim(),
                hindrances: hindrances.trim() || undefined,
                milestone_id: milestoneId || undefined,
                milestone_title: milestones.find((m) => m.value === milestoneId)?.label,
                created_by_name: authorName,
                created_at: new Date().toISOString(),
                photos,
              })
            }
          >
            Publish site update
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input label="Report date" type="date" value={d} onChange={(e) => setD(e.target.value)} />
          <Select label="Weather" value={weather} onChange={(e) => setWeather(e.target.value as SiteWeather)} options={WEATHER_OPTS} />
          <Input label="Workforce count" type="number" min={0} value={workforce} onChange={(e) => setWorkforce(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Update headline" placeholder="e.g. Column casting & shuttering progress" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Select label="Linked milestone (optional)" placeholder="General site work" value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)} options={milestones} />
        </div>
        <TextArea label="Work executed today" placeholder="Describe areas completed, concrete poured, brickwork, MEP progress..." value={workDone} onChange={(e) => setWorkDone(e.target.value)} />
        <TextArea label="Hindrances / material or drawing delays (optional)" value={hindrances} onChange={(e) => setHindrances(e.target.value)} />

        <div className="rounded-xl border border-border p-3 space-y-3 bg-muted/20">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Attach site photos (auto-indexed in Gallery)</p>
            <Checkbox label="Visible to client" checked={clientVisible} onChange={setClientVisible} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Input placeholder="Image URL (https://...)" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} />
            <Input placeholder="Photo caption" value={photoCaption} onChange={(e) => setPhotoCaption(e.target.value)} />
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={addPhotoUrl} disabled={!photoUrl.trim()}>
                Add URL
              </Button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-border bg-card hover:bg-secondary cursor-pointer font-medium">
                <Upload className="w-3.5 h-3.5" />
                Upload
                <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
              </label>
            </div>
          </div>
          {photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {photos.map((ph) => (
                <div key={ph.id} className="relative w-20 h-20 rounded-lg overflow-hidden border border-border">
                  <img src={ph.url} alt={ph.caption} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== ph.id))}
                    className="absolute top-0.5 right-0.5 bg-black/60 text-white rounded px-1 text-[10px]"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* ───────────── 5. Gallery (Auto-Indexed Media Stream) ───────────── */

const GALLERY_TAG_OPTS: { value: GalleryTag; label: string }[] = [
  { value: 'PROGRESS', label: 'Progress' },
  { value: 'INSPECTION', label: 'Inspection' },
  { value: 'SNAG', label: 'Snag' },
  { value: 'SAFETY', label: 'Safety' },
  { value: 'HANDOVER', label: 'Handover' },
];

export function GalleryModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const client = isClient(user);
  const canUpload = isAdmin(user) || hasRole(user, ...SITE_ROLES);

  const standalone = useWorkspaceList(project.id, 'gallery');
  const updates = useWorkspaceList(project.id, 'siteUpdates').rows;
  const snags = useWorkspaceList(project.id, 'snags').rows;

  const [tagFilter, setTagFilter] = useState('');
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState<GalleryPhoto | null>(null);

  const allPhotos = useMemo(() => {
    const fromUpdates: GalleryPhoto[] = updates.flatMap((u) =>
      u.photos.map((ph) => ({
        id: `dpr-${ph.id}`,
        project_id: project.id,
        url: ph.url,
        caption: ph.caption || u.title,
        tag: 'PROGRESS' as GalleryTag,
        milestone_title: u.milestone_title,
        date: u.date,
        client_visible: ph.client_visible,
        uploaded_by: u.created_by_name,
        source: 'SITE_UPDATE' as const,
      })),
    );
    const fromSnags: GalleryPhoto[] = snags
      .filter((s) => s.photo_url)
      .map((s) => ({
        id: `snag-${s.id}`,
        project_id: project.id,
        url: s.photo_url!,
        caption: `${s.code} · ${s.title} (${s.location})`,
        tag: 'SNAG' as GalleryTag,
        date: s.due_date,
        client_visible: false,
        uploaded_by: s.assigned_to,
        source: 'QA_QC' as const,
      }));

    return [...standalone.rows, ...fromUpdates, ...fromSnags]
      .filter((p) => !client || p.client_visible)
      .filter((p) => !tagFilter || p.tag === tagFilter)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [standalone.rows, updates, snags, project.id, client, tagFilter]);

  return (
    <div className="space-y-6">
      <Card
        title="Project photo gallery"
        actions={
          canUpload && (
            <Button size="sm" icon={Plus} onClick={() => setAdding(true)}>
              Add photo
            </Button>
          )
        }
      >
        <p className="text-xs text-muted-foreground">
          Automatically aggregates photos attached in <b>Site Updates</b> and <b>QA/QC</b> alongside direct gallery uploads—zero duplicate uploads.
        </p>
      </Card>

      <FilterBar>
        <Select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} placeholder="All photo tags" options={GALLERY_TAG_OPTS} />
      </FilterBar>

      {allPhotos.length === 0 ? (
        <div className="stats-card">
          <Empty
            icon={Camera}
            title="No site photos yet"
            hint="Upload progress photos directly or attach them to daily Site Updates."
            action={
              canUpload && (
                <Button size="sm" icon={Plus} onClick={() => setAdding(true)}>
                  Upload photo
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {allPhotos.map((ph) => (
            <div key={ph.id} className="stats-card !p-0 overflow-hidden flex flex-col">
              <button type="button" onClick={() => setPreview(ph)} className="relative group block text-left">
                <img src={ph.url} alt={ph.caption} className="w-full h-44 object-cover group-hover:scale-[1.02] transition-transform" />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/65 text-white">
                  {humanize(ph.tag)}
                </span>
                {!client && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/65 text-white inline-flex items-center gap-1">
                    {ph.client_visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    {ph.client_visible ? 'Client' : 'Internal'}
                  </span>
                )}
              </button>
              <div className="p-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{ph.caption}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {date(ph.date)} · {ph.source === 'SITE_UPDATE' ? 'From DPR' : ph.source === 'QA_QC' ? 'From QA/QC' : 'Direct'}
                  </p>
                </div>
                {canUpload && ph.source === 'GALLERY' && (
                  <IconButton
                    icon={Trash2}
                    title="Remove photo"
                    danger
                    onClick={() => confirmThen('Remove this photo from gallery?', () => standalone.remove(ph.id))}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {adding && (
        <GalleryUploadModal
          projectId={project.id}
          uploader={user?.name ?? 'Site Engineer'}
          onClose={() => setAdding(false)}
          onSave={(item) => {
            standalone.add(item);
            setAdding(false);
          }}
        />
      )}

      {preview && (
        <Modal title={preview.caption} subtitle={`${date(preview.date)} · ${humanize(preview.tag)} · Uploaded by ${preview.uploaded_by}`} size="lg" onClose={() => setPreview(null)}>
          <img src={preview.url} alt={preview.caption} className="w-full max-h-[65vh] object-contain rounded-xl bg-muted/40" />
        </Modal>
      )}
    </div>
  );
}

function GalleryUploadModal({
  projectId,
  uploader,
  onClose,
  onSave,
}: {
  projectId: number;
  uploader: string;
  onClose: () => void;
  onSave: (item: GalleryPhoto) => void;
}) {
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [tag, setTag] = useState<GalleryTag>('PROGRESS');
  const [photoDate, setPhotoDate] = useState(toInputDate(new Date()));
  const [clientVisible, setClientVisible] = useState(true);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readImageAsDataUrl(file);
    setUrl(dataUrl);
    if (!caption) setCaption(file.name.replace(/\.[^.]+$/, ''));
  };

  return (
    <Modal
      title="Add photo to Gallery"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!url.trim() || !caption.trim()}
            onClick={() =>
              onSave({
                id: newWorkspaceId('gal'),
                project_id: projectId,
                url: url.trim(),
                caption: caption.trim(),
                tag,
                date: photoDate,
                client_visible: clientVisible,
                uploaded_by: uploader,
                source: 'GALLERY',
              })
            }
          >
            Save photo
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Input className="flex-1" label="Image URL" placeholder="https://... or upload file" value={url} onChange={(e) => setUrl(e.target.value)} />
          <label className="mt-6 inline-flex items-center gap-1.5 px-3 py-2.5 text-xs rounded-xl border border-border bg-card hover:bg-secondary cursor-pointer font-medium">
            <Upload className="w-4 h-4" />
            Choose file
            <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
          </label>
        </div>
        <Input label="Caption" placeholder="e.g. West elevation plastering completed" value={caption} onChange={(e) => setCaption(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Category tag" value={tag} onChange={(e) => setTag(e.target.value as GalleryTag)} options={GALLERY_TAG_OPTS} />
          <Input label="Photo date" type="date" value={photoDate} onChange={(e) => setPhotoDate(e.target.value)} />
        </div>
        <Checkbox label="Visible in Client portal" checked={clientVisible} onChange={setClientVisible} />
      </div>
    </Modal>
  );
}

/* ───────────── 6. Documents & RFIs ───────────── */

const DOC_CAT_OPTS: { value: ProjectDocCategory; label: string }[] = [
  { value: 'DRAWING', label: 'Drawing' },
  { value: 'CONTRACT', label: 'Contract / Agreement' },
  { value: 'BOQ', label: 'BOQ / Specification' },
  { value: 'PERMIT', label: 'Permit / NOC' },
  { value: 'RFI', label: 'RFI (Request for Info)' },
  { value: 'SUBMITTAL', label: 'Material Submittal' },
  { value: 'HANDOVER', label: 'Handover / Warranty' },
];

const DOC_STATUS_OPTS: { value: ProjectDocStatus; label: string }[] = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'FOR_REVIEW', label: 'For review' },
  { value: 'IFC', label: 'Issued for Construction (IFC)' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'SUPERSEDED', label: 'Superseded' },
];

export function DocumentsModule({ project }: { project: Project }) {
  const { user } = useAuth();
  const canEdit = isAdmin(user) || hasRole(user, ...SITE_ROLES, 'ACCOUNTANT');
  const { rows, add, update, remove } = useWorkspaceList(project.id, 'documents');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectDocument | null>(null);

  const filtered = rows.filter((d) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || `${d.code} ${d.title} ${d.discipline ?? ''}`.toLowerCase().includes(q);
    const matchCat = !category || d.category === category;
    return matchQ && matchCat;
  });

  const cols: Column<ProjectDocument>[] = [
    {
      header: 'Document / Drawing',
      cell: (d) => (
        <div>
          <p className="font-medium text-foreground">{d.title}</p>
          <p className="text-[11px] font-mono text-muted-foreground">
            {d.code} · {d.revision} {d.discipline ? `· ${d.discipline}` : ''}
          </p>
        </div>
      ),
    },
    { header: 'Type', cell: (d) => humanize(d.category) },
    { header: 'Updated', cell: (d) => date(d.updated_at) },
    { header: 'Status', cell: (d) => <StatusBadge status={d.status} /> },
    {
      header: '',
      className: 'text-right w-28',
      cell: (d) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {d.file_url && (
            <a href={d.file_url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline px-2 py-1">
              Open
            </a>
          )}
          {canEdit && (
            <IconButton
              icon={Trash2}
              title="Delete document"
              danger
              onClick={() => confirmThen(`Delete document "${d.title}"?`, () => remove(d.id))}
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card
        title="Documents, drawings & RFIs"
        actions={
          canEdit && (
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              Add document / RFI
            </Button>
          )
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Metric label="Total controlled files" value={rows.length} />
          <Metric label="IFC Drawings" value={rows.filter((d) => d.category === 'DRAWING' && d.status === 'IFC').length} tone="success" />
          <Metric label="Open RFIs / Reviews" value={rows.filter((d) => d.status === 'FOR_REVIEW').length} tone="warning" />
          <Metric label="Superseded revisions" value={rows.filter((d) => d.status === 'SUPERSEDED').length} />
        </div>
      </Card>

      <FilterBar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search code, drawing title, discipline…" />
        <Select value={category} onChange={(e) => setCategory(e.target.value)} placeholder="All document types" options={DOC_CAT_OPTS} />
      </FilterBar>

      <DataTable
        columns={cols}
        rows={filtered}
        onRowClick={
          canEdit
            ? (d) => {
                setEditing(d);
                setModalOpen(true);
              }
            : undefined
        }
        empty={
          <Empty
            icon={FileText}
            title="No project documents yet"
            hint="Track architectural/structural drawing revisions (IFC), contracts, permits, RFIs, and handover manuals."
          />
        }
      />

      {modalOpen && (
        <DocumentModal
          projectId={project.id}
          initial={editing}
          nextIndex={rows.length + 1}
          uploader={user?.name ?? 'Admin'}
          onClose={() => setModalOpen(false)}
          onSave={(doc) => {
            if (editing) update(editing.id, doc);
            else add(doc);
            setModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function DocumentModal({
  projectId,
  initial,
  nextIndex,
  uploader,
  onClose,
  onSave,
}: {
  projectId: number;
  initial: ProjectDocument | null;
  nextIndex: number;
  uploader: string;
  onClose: () => void;
  onSave: (doc: ProjectDocument) => void;
}) {
  const [category, setCategory] = useState<ProjectDocCategory>(initial?.category ?? 'DRAWING');
  const [code, setCode] = useState(initial?.code ?? `DOC-${String(nextIndex).padStart(3, '0')}`);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [revision, setRevision] = useState(initial?.revision ?? 'R0');
  const [status, setStatus] = useState<ProjectDocStatus>(initial?.status ?? 'IFC');
  const [discipline, setDiscipline] = useState(initial?.discipline ?? '');
  const [fileUrl, setFileUrl] = useState(initial?.file_url ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');

  return (
    <Modal
      title={initial ? 'Update document / revision' : 'Register document / RFI'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!title.trim()}
            onClick={() =>
              onSave({
                id: initial?.id ?? newWorkspaceId('doc'),
                project_id: projectId,
                code: code.trim() || `DOC-${nextIndex}`,
                title: title.trim(),
                category,
                revision: revision.trim() || 'R0',
                status,
                discipline: discipline.trim() || undefined,
                file_url: fileUrl.trim() || undefined,
                uploaded_by: uploader,
                updated_at: new Date().toISOString(),
                notes: notes.trim() || undefined,
              })
            }
          >
            Save document
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Select label="Document type" value={category} onChange={(e) => setCategory(e.target.value as ProjectDocCategory)} options={DOC_CAT_OPTS} />
          <Input label="Document code" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <Input label="Title" placeholder="e.g. First Floor Slab Reinforcement Drawing" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="grid grid-cols-3 gap-3">
          <Input label="Revision" placeholder="R0 / R1" value={revision} onChange={(e) => setRevision(e.target.value)} />
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as ProjectDocStatus)} options={DOC_STATUS_OPTS} />
          <Input label="Discipline" placeholder="Structural / MEP" value={discipline} onChange={(e) => setDiscipline(e.target.value)} />
        </div>
        <Input label="File link / URL (Drive, PDF, CAD)" placeholder="https://..." value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} />
        <TextArea label="Revision notes / RFI question" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}
