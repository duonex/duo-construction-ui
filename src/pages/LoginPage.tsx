import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Building2, Key, User, Lock, Eye, EyeOff, AlertCircle, ShieldCheck, Layers, Activity, ChevronRight, Warehouse } from 'lucide-react';
import { toast } from 'sonner';

const demoCredentials = [
  {
    role: 'Admin',
    email: 'admin',
    password: 'admin123',
    description: 'Full system management access',
    colorClass: 'border-orange-500/20 hover:border-orange-500/80 hover:bg-orange-500/5 hover:shadow-orange-500/10',
    glowClass: 'bg-orange-500/10',
    badgeClass: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    icon: ShieldCheck,
  },
  {
    role: 'Site Engineer',
    email: 'engineer',
    password: 'engineer123',
    description: 'Site tasks, material & tool requests',
    colorClass: 'border-emerald-500/20 hover:border-emerald-500/80 hover:bg-emerald-500/5 hover:shadow-emerald-500/10',
    glowClass: 'bg-emerald-500/10',
    badgeClass: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    icon: Activity,
  },
  {
    role: 'Store Keeper',
    email: 'store',
    password: 'store123',
    description: 'Stock, issues, tool release & rentals',
    colorClass: 'border-sky-500/20 hover:border-sky-500/80 hover:bg-sky-500/5 hover:shadow-sky-500/10',
    glowClass: 'bg-sky-500/10',
    badgeClass: 'bg-sky-500/20 text-sky-400 border-sky-500/30',
    icon: Warehouse,
  },
  {
    role: 'Client',
    email: 'client',
    password: 'client123',
    description: 'Own projects, quotations & extra works',
    colorClass: 'border-purple-500/20 hover:border-purple-500/80 hover:bg-purple-500/5 hover:shadow-purple-500/10',
    glowClass: 'bg-purple-500/10',
    badgeClass: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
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
    <div className="min-h-screen relative flex items-center justify-center p-4 lg:p-8 overflow-hidden bg-[#0a0d16]" style={{
      backgroundImage: `
        radial-gradient(circle at 10% 20%, rgba(24, 95, 53, 0.12) 0%, transparent 40%),
        radial-gradient(circle at 90% 80%, rgba(217, 91, 60, 0.08) 0%, transparent 50%),
        linear-gradient(rgba(255, 255, 255, 0.005) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.005) 1px, transparent 1px)
      `,
      backgroundSize: '100% 100%, 100% 100%, 24px 24px, 24px 24px'
    }}>
      {/* Background Animated Glows */}
      <div className="absolute top-1/4 left-1/4 w-[350px] h-[350px] rounded-full bg-primary/10 blur-[130px] pointer-events-none animate-pulse" />
      <div className="absolute bottom-1/3 right-1/4 w-[400px] h-[400px] rounded-full bg-blue-500/5 blur-[150px] pointer-events-none" style={{ animationDelay: '2s' }} />

      <div className="flex flex-col lg:flex-row w-full max-w-5xl bg-[#111625]/60 backdrop-blur-xl rounded-3xl border border-white/5 overflow-hidden shadow-[0_25px_60px_-15px_rgba(0,0,0,0.6)] relative z-10">
        
        {/* Left Info Panel (Visual Showcase & Credentials) */}
        <div className="w-full lg:w-1/2 p-8 lg:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/5 relative overflow-hidden text-white bg-gradient-to-b from-white/[0.02] to-transparent">
          {/* Subtle Blueprint Mesh */}
          <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
            backgroundImage: `radial-gradient(circle, rgba(24, 95, 53, 0.2) 1px, transparent 1px)`,
            backgroundSize: '12px 12px'
          }} />

          <div className="relative z-10">
            {/* Brand Logo & Name */}
            <div className="flex items-center gap-3.5 mb-8">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-tr from-primary to-orange-400 text-white shadow-lg shadow-primary/20">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-1.5">
                  CPR Construction
                </h1>
                <p className="text-[10px] text-primary font-bold tracking-wider uppercase">Enterprise ERP Hub</p>
              </div>
            </div>

            {/* Wireframe Construction Animation & Dashboard Snapshot */}
           

            <p className="text-xs text-muted-foreground leading-relaxed px-1">
              Secure administrative access console for project coordination, resource allocation, real-time telemetry, and field engineering reporting.
            </p>
          </div>
          
          {/* Demo Credentials Section */}
          <div className="mt-8 relative z-10">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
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
                    className={`w-full flex items-center justify-between p-3 rounded-xl border bg-white/[0.01] transition-all duration-300 group ${demo.colorClass}`}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${demo.glowClass} text-white group-hover:text-primary`}>
                        <IconComponent className="w-4 h-4 text-inherit" />
                      </div>
                      <div className="text-left overflow-hidden">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-white group-hover:text-primary transition-colors">{demo.role}</span>
                          <span className="text-[9px] text-muted-foreground/80 truncate font-mono max-w-[150px]">({demo.password})</span>
                        </div>
                        <span className="text-[10px] text-muted-foreground/60 block truncate">{demo.email}</span>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground bg-white/[0.03] border border-white/5 py-1 px-2.5 rounded-lg group-hover:bg-primary group-hover:text-white group-hover:border-primary/20 transition-all font-medium flex-shrink-0">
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
        <div className="w-full lg:w-1/2 p-8 lg:p-12 flex flex-col justify-center bg-black/15">
          <div className="max-w-sm w-full mx-auto">
            <h2 className="text-2xl font-bold tracking-tight text-white">Sign In</h2>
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
                  <User className="absolute left-3.5 w-4 h-4 text-muted-foreground/50 group-focus-within:text-primary transition-colors" />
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
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-white/10 bg-[#151a28]/60 text-white text-sm focus:outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary/40 focus:bg-[#151a28]/90 transition-all placeholder:text-muted-foreground/30"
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
                    className="text-[10px] font-semibold text-primary hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3.5 w-4 h-4 text-muted-foreground/50 group-focus-within:text-primary transition-colors" />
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
                    className="w-full pl-11 pr-11 py-3 rounded-xl border border-white/10 bg-[#151a28]/60 text-white text-sm focus:outline-none focus:border-primary/80 focus:ring-1 focus:ring-primary/40 focus:bg-[#151a28]/90 transition-all placeholder:text-muted-foreground/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 text-muted-foreground/50 hover:text-white p-1 transition-colors"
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
                    className="w-4 h-4 rounded border-white/10 bg-[#151a28]/60 text-primary accent-primary cursor-pointer focus:ring-0 focus:ring-offset-0"
                  />
                  <span className="text-[11px] font-medium text-muted-foreground hover:text-white transition-colors">Remember this workstation</span>
                </label>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-primary to-orange-600 text-white font-semibold hover:from-primary hover:to-orange-500 transition-all duration-300 flex items-center justify-center gap-2 shadow-lg shadow-primary/20 hover:shadow-primary/40 disabled:opacity-50 disabled:cursor-not-allowed mt-4 transform active:scale-[0.98]"
              >
                {isLoading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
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
