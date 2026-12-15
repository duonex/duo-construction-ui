import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Key, User, Lock, Eye, EyeOff, AlertCircle, ShieldCheck, Layers, Activity, ChevronRight, Warehouse } from 'lucide-react';
import { toast } from 'sonner';

const demoCredentials = [
  {
    role: 'Admin',
    email: 'admin',
    password: 'admin123',
    description: 'Full system management access',
    colorClass: 'border-sidebar-ring/30 hover:border-sidebar-ring hover:bg-sidebar-primary/25',
    glowClass: 'bg-sidebar-ring/20 text-sidebar-ring',
    icon: ShieldCheck,
  },
  {
    role: 'Site Engineer',
    email: 'engineer',
    password: 'engineer123',
    description: 'Site tasks, material & tool requests',
    colorClass: 'border-sidebar-primary/35 hover:border-sidebar-ring/80 hover:bg-sidebar-primary/25',
    glowClass: 'bg-sidebar-primary/30 text-sidebar-ring',
    icon: Activity,
  },
  {
    role: 'Store Keeper',
    email: 'store',
    password: 'store123',
    description: 'Stock, issues, tool release & rentals',
    colorClass: 'border-white/15 hover:border-sidebar-ring/75 hover:bg-white/10',
    glowClass: 'bg-white/10 text-sidebar-ring',
    icon: Warehouse,
  },
  {
    role: 'Client',
    email: 'client',
    password: 'client123',
    description: 'Own projects, quotations & extra works',
    colorClass: 'border-white/15 hover:border-sidebar-primary hover:bg-white/10',
    glowClass: 'bg-white/10 text-white',
    icon: Layers,
  },
] as const;

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg('Please enter your username or email and password.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    const result = await login(email, password);
    setIsLoading(false);

    if (!result.success) {
      setErrorMsg(result.error || 'Login failed. Please check your credentials.');
      toast.error(result.error || 'Invalid credentials');
    } else {
      toast.success('Successfully logged in!');
    }
  };

  const handleAutofill = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setErrorMsg(null);
    toast.info('Demo credentials autofilled.');
  };

  return (
    <div
      className="min-h-screen relative flex items-center justify-center p-4 lg:p-8 overflow-hidden bg-background"
      style={{
        backgroundImage: `
          radial-gradient(circle at 10% 15%, hsl(var(--brand-blue) / 0.1) 0%, transparent 42%),
          radial-gradient(circle at 90% 85%, hsl(var(--brand-cyan) / 0.1) 0%, transparent 45%),
          linear-gradient(hsl(var(--primary) / 0.035) 1px, transparent 1px),
          linear-gradient(90deg, hsl(var(--primary) / 0.035) 1px, transparent 1px)
        `,
        backgroundSize: '100% 100%, 100% 100%, 28px 28px, 28px 28px',
      }}
    >
      {/* Background Ambient Glows */}
      <div className="absolute top-1/4 left-1/5 w-[360px] h-[360px] rounded-full bg-info/10 blur-[130px] pointer-events-none" />
      <div
        className="absolute bottom-1/4 right-1/5 w-[380px] h-[380px] rounded-full blur-[140px] pointer-events-none"
        style={{ backgroundColor: 'hsl(var(--brand-cyan) / 0.1)' }}
      />

      <div
        className="flex flex-col lg:flex-row w-full max-w-5xl bg-card rounded-3xl border border-border overflow-hidden relative z-10"
        style={{ boxShadow: '0 24px 60px -15px hsl(var(--primary) / 0.18)' }}
      >
        {/* Left Info Panel (Primary Brand Panel & Demo Credentials) */}
        <div
          className="w-full lg:w-1/2 p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden text-white"
          style={{
            background: 'linear-gradient(135deg, hsl(var(--sidebar-background)) 0%, hsl(var(--sidebar-deep)) 100%)',
          }}
        >
          {/* Subtle Blueprint Dot Mesh */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: `radial-gradient(circle, hsl(var(--sidebar-ring) / 0.35) 1px, transparent 1px)`,
              backgroundSize: '14px 14px',
            }}
          />
          <div
            className="absolute -bottom-24 -right-24 w-64 h-64 rounded-full blur-3xl pointer-events-none"
            style={{ backgroundColor: 'hsl(var(--sidebar-ring) / 0.15)' }}
          />

          <div className="relative z-10">
            {/* Brand Logo & Name */}
            <div className="flex items-center gap-3.5 mb-8">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white p-1.5 shadow-lg shadow-black/20 ring-1 ring-sidebar-ring/40 overflow-hidden shrink-0">
                <img src="/logo.png" alt="CPR Construction" className="w-full h-full object-contain" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-1.5">
                  CPR Construction
                </h1>
                <p className="text-[10px] text-sidebar-ring font-bold tracking-wider uppercase">Enterprise ERP Hub</p>
              </div>
            </div>

            <p className="text-xs text-sidebar-foreground/80 leading-relaxed px-1">
              Secure administrative access console for project coordination, resource allocation, real-time telemetry, and field engineering reporting.
            </p>
          </div>

          {/* Demo Credentials Section */}
          <div className="mt-8 relative z-10">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-sidebar-foreground/75 mb-3 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-sidebar-ring" />
              Demo logins (seeded with SEED_DEMO=true)
            </h3>
            <div className="space-y-2.5">
              {demoCredentials.map((demo) => {
                const IconComponent = demo.icon;
                return (
                  <button
                    key={demo.role}
                    type="button"
                    onClick={() => handleAutofill(demo.email, demo.password)}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border bg-white/[0.04] transition-all duration-300 group ${demo.colorClass}`}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${demo.glowClass}`}>
                        <IconComponent className="w-4 h-4 text-inherit" />
                      </div>
                      <div className="text-left overflow-hidden">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-white group-hover:text-sidebar-ring transition-colors">{demo.role}</span>
                          <span className="text-[9px] text-sidebar-foreground/70 truncate font-mono max-w-[150px]">({demo.password})</span>
                        </div>
                        <span className="text-[10px] text-sidebar-foreground/65 block truncate">{demo.email}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-[10px] text-white/85 bg-white/10 border border-white/15 py-1 px-2.5 rounded-lg group-hover:bg-sidebar-primary group-hover:text-sidebar-primary-foreground group-hover:border-sidebar-ring/50 transition-all font-medium flex-shrink-0">
                      <span>Fill</span>
                      <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Form Panel (Sign In Form) */}
        <div className="w-full lg:w-1/2 p-8 lg:p-12 flex flex-col justify-center bg-card">
          <div className="max-w-sm w-full mx-auto">
            <h2 className="text-2xl font-bold tracking-tight text-primary">Sign In</h2>
            <p className="text-xs text-muted-foreground mt-1.5 mb-8">Enter your credentials to enter the workspace.</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs animate-shake">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-destructive" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Email Input */}
              <div className="space-y-1.5 group">
                <label className="text-xs font-semibold text-muted-foreground group-focus-within:text-primary transition-colors" htmlFor="email-input">
                  Username or Email
                </label>
                <div className="relative flex items-center">
                  <User className="absolute left-3.5 w-4 h-4 text-muted-foreground/60 group-focus-within:text-primary transition-colors" />
                  <input
                    id="email-input"
                    type="text"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="username or name@company.com"
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-info/20 focus:bg-card transition-all placeholder:text-muted-foreground/50"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div className="space-y-1.5 group">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-muted-foreground group-focus-within:text-primary transition-colors" htmlFor="password-input">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      toast.info('Please ask your administrator to reset your password.');
                    }}
                    className="text-[10px] font-semibold text-info hover:text-primary hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3.5 w-4 h-4 text-muted-foreground/60 group-focus-within:text-primary transition-colors" />
                  <input
                    id="password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="••••••••"
                    className="w-full pl-11 pr-11 py-3 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-info/20 focus:bg-card transition-all placeholder:text-muted-foreground/50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 text-muted-foreground/60 hover:text-primary p-1 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Remember Me Toggle */}
              <div className="flex items-center justify-between py-1 select-none">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    defaultChecked
                    className="w-4 h-4 rounded border-border bg-background text-primary accent-primary cursor-pointer focus:ring-0 focus:ring-offset-0"
                  />
                  <span className="text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors">Remember this workstation</span>
                </label>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-xl text-primary-foreground font-semibold transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-4 transform active:scale-[0.98] hover:opacity-95"
                style={{
                  background: 'linear-gradient(90deg, hsl(var(--primary)) 0%, hsl(var(--info)) 100%)',
                  boxShadow: '0 10px 25px -5px hsl(var(--primary) / 0.35)',
                }}
              >
                {isLoading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                    <span className="tracking-wide">Authenticating...</span>
                  </>
                ) : (
                  <>
                    <Key className="w-4 h-4" />
                    <span className="tracking-wide">Sign In</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
