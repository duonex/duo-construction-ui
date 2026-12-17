import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderKanban, Settings, Zap } from 'lucide-react';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command';
import { useAuth } from '@/contexts/AuthContext';
import { navFor, QUICK_ACTIONS } from '@/lib/nav';
import { useApiQuery } from '@/hooks/use-api';
import type { Project } from '@/lib/types';

/** Ctrl+K / ⌘K: jump to any page, quick action or project. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const projects = useApiQuery<Project[]>('/projects', undefined, { enabled: open });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const go = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };
  const groups = navFor(user);
  const actions = user ? QUICK_ACTIONS.filter((a) => a.can(user)) : [];

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search pages, actions, projects…" />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No matches.</CommandEmpty>
        {actions.length > 0 && (
          <CommandGroup heading="Quick actions">
            {actions.map((a) => (
              <CommandItem key={a.label} value={`action ${a.label}`} onSelect={() => go(a.path)}>
                <Zap className="mr-2 text-primary" />
                {a.label}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {groups.map((g, i) => (
          <CommandGroup key={i} heading={g.title ?? 'General'}>
            {g.items.flatMap((item) => {
              if (item.children?.length) {
                return item.children.map((child) => {
                  const ChildIcon = child.icon;
                  return (
                    <CommandItem
                      key={child.path}
                      value={`${item.label} ${child.label} ${g.title ?? ''} ${item.keywords ?? ''} ${child.keywords ?? ''}`}
                      onSelect={() => go(child.path)}
                    >
                      <ChildIcon className="mr-2 text-muted-foreground" />
                      <span>{child.label}</span>
                      <span className="ml-auto text-xs text-muted-foreground">{item.label}</span>
                    </CommandItem>
                  );
                });
              }
              const Icon = item.icon;
              return [
                <CommandItem key={item.path} value={`${item.label} ${g.title ?? ''} ${item.keywords ?? ''}`} onSelect={() => go(item.path)}>
                  <Icon className="mr-2 text-muted-foreground" />
                  {item.label}
                </CommandItem>,
              ];
            })}
          </CommandGroup>
        ))}
        <CommandGroup heading="Account">
          <CommandItem value="settings preferences theme password" onSelect={() => go('/settings')}>
            <Settings className="mr-2 text-muted-foreground" />
            Settings
          </CommandItem>
        </CommandGroup>
        {!!projects.data?.length && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Projects">
              {projects.data.slice(0, 50).map((p) => (
                <CommandItem key={p.id} value={`project ${p.code ?? ''} ${p.name} ${p.site_name ?? ''}`} onSelect={() => go(`/projects/${p.id}`)}>
                  <FolderKanban className="mr-2 text-muted-foreground" />
                  <span className="truncate">{p.name}</span>
                  <span className="ml-auto text-xs text-muted-foreground font-mono">{p.code}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}

