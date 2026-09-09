import { useState, useMemo } from 'react';
import { Plus, Pencil, Trash2, X, Search, Mail, Key, FolderKanban, Wrench } from 'lucide-react';
import { 
  getProjectsRaw, 
  getUsersRaw, 
  addUser, 
  updateUser, 
  deleteUser, 
  getProjectAssignmentsRaw, 
  setProjectAssignments,
  User, 
  Project,
  ProjectAssignment
} from '@/lib/storage';
import { hashPassword } from '@/lib/authUtils';
import { toast } from 'sonner';

export default function EngineersPage() {
  const [users, setUsers] = useState<User[]>(getUsersRaw());
  const [projects] = useState(getProjectsRaw());
  const [assignments, setAssignments] = useState<ProjectAssignment[]>(getProjectAssignmentsRaw());
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEngineer, setEditingEngineer] = useState<User | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const engineers = useMemo(() => {
    return users.filter(u => u.role === 'Site Engineer' && 
      (u.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
       u.email.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [users, searchTerm]);

  const getEngineerProjects = (engineerId: string) => {
    const assignedIds = assignments
      .filter(a => a.engineerId === engineerId)
      .map(a => a.projectId);
    return projects.filter(p => assignedIds.includes(p.id));
  };

  const handleSave = async (engineerData: { 
    name: string; 
    email: string; 
    password?: string; 
    status: 'Active' | 'Inactive';
    assignedProjectIds: string[];
  }) => {
    const isNew = !editingEngineer;
    const engineerId = editingEngineer ? editingEngineer.id : `user-engineer-${Date.now()}`;

    // 1. Create/Update User account details
    if (isNew) {
      const passHashed = await hashPassword(engineerData.password || 'engineer123');
      const newUser: User = {
        id: engineerId,
        name: engineerData.name,
        email: engineerData.email,
        password: passHashed,
        role: 'Site Engineer',
        status: engineerData.status,
        engineerId: engineerId,
      };
      addUser(newUser);
      toast.success('Site Engineer account registered.');
    } else {
      const userUpdates: Partial<User> = {
        name: engineerData.name,
        email: engineerData.email,
        status: engineerData.status,
      };

      if (engineerData.password) {
        userUpdates.password = await hashPassword(engineerData.password);
      }

      updateUser(engineerId, userUpdates);
      toast.success('Site Engineer account settings updated.');
    }

    // 2. Update Project Assignments
    const otherAssignments = assignments.filter(a => a.engineerId !== engineerId);
    const newAssignments = [
      ...otherAssignments,
      ...engineerData.assignedProjectIds.map(projId => ({ projectId: projId, engineerId }))
    ];

    setProjectAssignments(newAssignments);
    setAssignments(newAssignments);
    setUsers(getUsersRaw());
  };

  const handleDelete = (id: string) => {
    const assignedProjs = getEngineerProjects(id);
    if (assignedProjs.length > 0) {
      if (!window.confirm(`Engineer is assigned to ${assignedProjs.length} project(s): ${assignedProjs.map(p=>p.name).join(', ')}. Deleting them will unassign them. Proceed?`)) {
        return;
      }
    } else {
      if (!window.confirm('Are you sure you want to delete this Site Engineer account?')) {
        return;
      }
    }
    
    // Delete user profile
    deleteUser(id);
    
    // Clear assignments
    const remainingAssignments = assignments.filter(a => a.engineerId !== id);
    setProjectAssignments(remainingAssignments);
    
    // Refresh lists
    setUsers(getUsersRaw());
    setAssignments(remainingAssignments);
    toast.success('Site Engineer account deleted.');
  };

  const handleEdit = (engineer: User) => {
    setEditingEngineer(engineer);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Site Engineers</h1>
          <p className="text-muted-foreground">Register engineers, configure passwords, and assign project sites</p>
        </div>
        <button
          onClick={() => {
            setEditingEngineer(null);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Site Engineer
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search engineers by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm"
          />
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {engineers.map((engineer) => {
          const assignedProjs = getEngineerProjects(engineer.id);
          const isActive = engineer.status === 'Active';

          return (
            <div key={engineer.id} className="stats-card flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                    <Wrench className="w-6 h-6 text-primary" />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleEdit(engineer)}
                      className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                      title="Edit Engineer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(engineer.id)}
                      className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                      title="Delete Engineer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <h3 className="font-semibold text-lg text-foreground">{engineer.name}</h3>
                  <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-muted-foreground/60 flex-shrink-0" />
                      <span className="font-mono text-xs truncate">{engineer.email}</span>
                    </div>
                    
                    <div className="border-t border-border/40 pt-2.5 mt-2">
                      <p className="text-xs font-semibold uppercase text-muted-foreground/80 mb-1.5 flex items-center gap-1">
                        <FolderKanban className="w-3.5 h-3.5" />
                        Assigned Projects ({assignedProjs.length})
                      </p>
                      {assignedProjs.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {assignedProjs.map(p => (
                            <span key={p.id} className="text-[11px] bg-muted px-2 py-0.5 rounded-full border border-border/40 text-foreground font-medium">
                              {p.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">No projects assigned</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="mt-6 pt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-mono">ID: {engineer.id}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                  isActive ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-destructive/10 text-destructive border border-destructive/20'
                }`}>
                  {isActive ? 'Active Status' : 'Deactivated'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {engineers.length === 0 && (
        <div className="stats-card text-center py-12">
          <Wrench className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground font-medium text-lg">No site engineers found</p>
          <p className="text-sm text-muted-foreground mt-1">Register an engineer and map them to their assigned construction sites.</p>
        </div>
      )}

      {/* Modal */}
      {isModalOpen && (
        <EngineerModal
          engineer={editingEngineer}
          projects={projects}
          assignedProjectIds={editingEngineer ? assignments.filter(a => a.engineerId === editingEngineer.id).map(a => a.projectId) : []}
          onSave={handleSave}
          onClose={() => {
            setIsModalOpen(false);
            setEditingEngineer(null);
          }}
        />
      )}
    </div>
  );
}

interface EngineerModalProps {
  engineer: User | null;
  projects: Project[];
  assignedProjectIds: string[];
  onSave: (data: { 
    name: string; 
    email: string; 
    password?: string; 
    status: 'Active' | 'Inactive';
    assignedProjectIds: string[];
  }) => void;
  onClose: () => void;
}

function EngineerModal({ engineer, projects, assignedProjectIds, onSave, onClose }: EngineerModalProps) {
  const [formData, setFormData] = useState({
    name: engineer?.name || '',
    email: engineer?.email || '',
    password: '',
    status: engineer?.status || 'Active' as User['status'],
  });

  const [selectedProjects, setSelectedProjects] = useState<string[]>(assignedProjectIds);

  const toggleProject = (projId: string) => {
    setSelectedProjects(prev => 
      prev.includes(projId) ? prev.filter(id => id !== projId) : [...prev, projId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!engineer && !formData.password) {
      toast.error('Password is required for new engineer registrations.');
      return;
    }
    onSave({
      ...formData,
      assignedProjectIds: selectedProjects
    });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-lg font-semibold text-foreground">
            {engineer ? 'Edit Site Engineer Settings' : 'Register Site Engineer'}
          </h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b border-border pb-1">Engineer Account Profile</h3>
            
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Engineer Name</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
                placeholder="e.g. Mike Chen"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
                  placeholder="e.g. mike@cprconstruction.com"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5 text-foreground">
                  Password {engineer && <span className="text-[10px] text-muted-foreground">(Optional to reset)</span>}
                </label>
                <div className="relative">
                  <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="password"
                    required={!engineer}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
                    placeholder={engineer ? "Leave blank to keep" : "••••••••"}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5 text-foreground">Engineer Account Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as User['status'] })}
                  className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
                >
                  <option value="Active">Active / Access Granted</option>
                  <option value="Inactive">Inactive / Suspended</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b border-border pb-1 flex items-center gap-1.5">
              <FolderKanban className="w-4 h-4" />
              Assign Construction Sites
            </h3>
            
            <div className="max-h-[160px] overflow-y-auto space-y-2 border border-border rounded-xl p-3 bg-muted/20">
              {projects.map((project) => {
                const isSelected = selectedProjects.includes(project.id);
                return (
                  <div 
                    key={project.id} 
                    onClick={() => toggleProject(project.id)}
                    className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer border transition-colors ${
                      isSelected 
                        ? 'bg-primary/5 border-primary text-primary' 
                        : 'bg-card border-border hover:bg-muted text-muted-foreground'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-xs text-foreground">{project.name}</p>
                      <p className="text-[10px] text-muted-foreground">{project.location}</p>
                    </div>
                    <input 
                      type="checkbox" 
                      checked={isSelected}
                      onChange={() => {}} // click handled by wrapper div
                      className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5" 
                    />
                  </div>
                );
              })}
              {projects.length === 0 && (
                <p className="text-xs text-muted-foreground italic text-center py-2">No projects found to assign</p>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-border font-medium hover:bg-muted text-foreground text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium hover:bg-primary/90 text-sm transition-colors"
            >
              {engineer ? 'Update Settings' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
