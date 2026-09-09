import { useState, useMemo } from 'react';
import { Plus, Pencil, Trash2, X, Search, Phone, User as UserIcon, Building2, Mail, ShieldAlert, Key } from 'lucide-react';
import { 
  Client, 
  getClientsRaw, 
  addClient, 
  updateClient, 
  deleteClient, 
  getProjectsRaw, 
  getUsersRaw, 
  addUser, 
  updateUser, 
  deleteUser,
  User
} from '@/lib/storage';
import { hashPassword } from '@/lib/authUtils';
import { toast } from 'sonner';

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>(getClientsRaw());
  const [projects] = useState(getProjectsRaw());
  const [users, setUsers] = useState<User[]>(getUsersRaw());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const filteredClients = useMemo(() => {
    return clients.filter(client =>
      client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      client.phone.includes(searchTerm)
    );
  }, [clients, searchTerm]);

  const getClientProjectsCount = (clientId: string) => {
    return projects.filter(p => p.clientId === clientId).length;
  };

  const getClientUser = (clientId: string) => {
    return users.find(u => u.clientId === clientId && u.role === 'Client');
  };

  const handleSave = async (clientData: { 
    name: string; 
    phone: string; 
    email: string; 
    password?: string; 
    status: 'Active' | 'Inactive' 
  }) => {
    const isNew = !editingClient;
    const clientId = editingClient ? editingClient.id : `client-${Date.now()}`;
    const clientPayload: Client = {
      id: clientId,
      name: clientData.name,
      phone: clientData.phone,
    };

    // Save Client Profile
    if (isNew) {
      addClient(clientPayload);
    } else {
      updateClient(clientId, clientPayload);
    }

    // Save/Update Associated User Login Credentials
    const existingUser = users.find(u => u.clientId === clientId && u.role === 'Client');
    if (existingUser) {
      const userUpdates: Partial<User> = {
        name: `${clientData.name} Owner`,
        email: clientData.email,
        status: clientData.status,
      };

      if (clientData.password) {
        userUpdates.password = await hashPassword(clientData.password);
      }

      updateUser(existingUser.id, userUpdates);
      toast.success('Client profile and credentials updated.');
    } else {
      // Create new login user
      if (!clientData.password) {
        toast.error('Password is required for new login accounts.');
        return;
      }
      const passHashed = await hashPassword(clientData.password);
      const newUser: User = {
        id: `user-client-${Date.now()}`,
        name: `${clientData.name} Owner`,
        email: clientData.email,
        password: passHashed,
        role: 'Client',
        status: clientData.status,
        clientId: clientId,
      };
      addUser(newUser);
      toast.success('Client profile and credentials created.');
    }

    // Refresh states
    setClients(getClientsRaw());
    setUsers(getUsersRaw());
    setIsModalOpen(false);
    setEditingClient(null);
  };

  const handleDelete = (id: string) => {
    const assignedProjects = projects.filter(p => p.clientId === id);
    if (assignedProjects.length > 0) {
      toast.error(`Cannot delete client. They are assigned to ${assignedProjects.length} active project(s).`);
      return;
    }
    
    if (window.confirm('Are you sure you want to delete this client company and their login credentials?')) {
      // Delete client
      deleteClient(id);
      
      // Delete client user account
      const associatedUser = users.find(u => u.clientId === id && u.role === 'Client');
      if (associatedUser) {
        deleteUser(associatedUser.id);
      }

      setClients(getClientsRaw());
      setUsers(getUsersRaw());
      toast.success('Client and login account deleted.');
    }
  };

  const handleEdit = (client: Client) => {
    setEditingClient(client);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Client Management</h1>
          <p className="text-muted-foreground">Manage client companies, login credentials, and account statuses</p>
        </div>
        <button
          onClick={() => {
            setEditingClient(null);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Client Company
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search clients by company name or phone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm"
          />
        </div>
      </div>

      {/* Clients Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredClients.map((client) => {
          const projectCount = getClientProjectsCount(client.id);
          const clientUser = getClientUser(client.id);
          const isActive = clientUser?.status === 'Active';

          return (
            <div key={client.id} className="stats-card flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                    <UserIcon className="w-6 h-6 text-primary" />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleEdit(client)}
                      className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                      title="Edit Client"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(client.id)}
                      className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                      title="Delete Client"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <h3 className="font-semibold text-lg text-foreground">{client.name}</h3>
                  <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-muted-foreground/60 flex-shrink-0" />
                      <span>{client.phone}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-muted-foreground/60 flex-shrink-0" />
                      <span>{projectCount} Project{projectCount !== 1 ? 's' : ''}</span>
                    </div>
                    <div className="flex items-center gap-2 border-t border-border/40 pt-2 mt-2">
                      <Mail className="w-4 h-4 text-muted-foreground/60 flex-shrink-0" />
                      <span className="truncate font-mono text-xs">{clientUser?.email || 'No user login created'}</span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="mt-6 pt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-mono">ID: {client.id}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                  isActive ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-destructive/10 text-destructive border border-destructive/20'
                }`}>
                  {isActive ? 'Active Login' : 'Deactivated'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {filteredClients.length === 0 && (
        <div className="stats-card text-center py-12">
          <UserIcon className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground font-medium text-lg">No clients found</p>
          <p className="text-sm text-muted-foreground mt-1">Add a client company to start managing their portal access.</p>
        </div>
      )}

      {/* Modal */}
      {isModalOpen && (
        <ClientModal
          client={editingClient}
          clientUser={editingClient ? getClientUser(editingClient.id) : undefined}
          onSave={handleSave}
          onClose={() => {
            setIsModalOpen(false);
            setEditingClient(null);
          }}
        />
      )}
    </div>
  );
}

interface ClientModalProps {
  client: Client | null;
  clientUser?: User;
  onSave: (data: { 
    name: string; 
    phone: string; 
    email: string; 
    password?: string; 
    status: 'Active' | 'Inactive' 
  }) => void;
  onClose: () => void;
}

function ClientModal({ client, clientUser, onSave, onClose }: ClientModalProps) {
  const [formData, setFormData] = useState({
    name: client?.name || '',
    phone: client?.phone || '',
    email: clientUser?.email || '',
    password: '',
    status: clientUser?.status || 'Active' as User['status'],
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.email) {
      toast.error('Email is required.');
      return;
    }
    if (!client && !formData.password) {
      toast.error('Password is required for new client registrations.');
      return;
    }
    onSave(formData);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-lg font-semibold text-foreground">
            {client ? 'Edit Client Company & Portal' : 'Add Client Company & Portal'}
          </h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b border-border pb-1">Client Company Profile</h3>
            
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Client / Company Name</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
                placeholder="e.g. Elite Realty Corp"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Phone Number</label>
              <input
                type="tel"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
                placeholder="e.g. 555-0199"
              />
            </div>
          </div>

          <div className="space-y-4 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary border-b border-border pb-1">User Account Credentials</h3>
            
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Login Email / Username</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
                  placeholder="e.g. contact@eliterealty.com"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5 text-foreground">
                  Password {client && <span className="text-[10px] text-muted-foreground">(Optional to reset)</span>}
                </label>
                <div className="relative">
                  <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="password"
                    required={!client}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
                    placeholder={client ? "Leave blank to keep" : "••••••••"}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5 text-foreground">Portal Account Status</label>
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

          <div className="flex gap-3 pt-4">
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
              {client ? 'Update Settings' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
