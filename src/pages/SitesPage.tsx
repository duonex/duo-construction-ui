import { getSites, getProjects } from '@/lib/storage';
import { MapPin, Building2 } from 'lucide-react';

export default function SitesPage() {
  const sites = getSites();
  const projects = getProjects();

  const getProjectForSite = (siteId: string) => {
    return projects.find(p => p.siteId === siteId);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Sites</h1>
        <p className="text-muted-foreground">View all construction sites</p>
      </div>

      {/* Sites Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {sites.map((site) => {
          const project = getProjectForSite(site.id);
          return (
            <div key={site.id} className="stats-card">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <MapPin className="w-6 h-6 text-primary" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-foreground">{site.name}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{site.address}</p>
                </div>
              </div>
              
              {project && (
                <div className="mt-4 pt-4 border-t border-border">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Building2 className="w-4 h-4" />
                    <span>{project.name}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="progress-bar flex-1">
                      <div
                        className="progress-bar-fill"
                        style={{ width: `${project.progress}%` }}
                      />
                    </div>
                    <span className="text-sm font-medium text-primary">{project.progress}%</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {sites.length === 0 && (
        <div className="stats-card text-center py-12">
          <MapPin className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No sites found</p>
        </div>
      )}
    </div>
  );
}
