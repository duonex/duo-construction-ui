import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Key,
  Lock,
  MapPin,
  PackageCheck,
  ShieldCheck,
  User,
} from 'lucide-react';
import { toast } from 'sonner';

const REMEMBER_USER_KEY = 'crm_remembered_username';

const capabilities = [
  {
    title: 'GPS & Selfie Attendance',
    meta: 'Geofenced Site Check-In · Shifts · Muster Roll',
    icon: MapPin,
    accent: 'from-cyan-400/25 to-sky-500/10 text-cyan-300 border-cyan-400/25',
  },
  {
    title: 'BOQ & Client Billing',
    meta: 'Quotations · Extra Works · Tax Invoices',
    icon: FileSpreadsheet,
    accent: 'from-sky-400/25 to-blue-500/10 text-sky-300 border-sky-400/25',
  },
  {
    title: 'Materials & Tool Control',
    meta: 'Site Requests · Stock Ledger · Tool Rentals',
    icon: PackageCheck,
    accent: 'from-emerald-400/20 to-teal-500/10 text-emerald-300 border-emerald-400/25',
  },
  {
    title: '5-Role Access Governance',
    meta: 'Admin · HR · Site Engineer · Employee · Finance',
    icon: ShieldCheck,
    accent: 'from-indigo-400/25 to-blue-500/10 text-indigo-200 border-indigo-400/25',
  },
] as const;

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_USER_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberWorkstation, setRememberWorkstation] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter your username or email and password.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    const result = await login(trimmedEmail, password);
    setIsLoading(false);

    if (!result.success) {
      setErrorMsg(result.error || 'Login failed. Please check your credentials.');
      toast.error(result.error || 'Invalid credentials');
      return;
    }

    try {
      if (rememberWorkstation) {
        localStorage.setItem(REMEMBER_USER_KEY, trimmedEmail);
      } else {
        localStorage.removeItem(REMEMBER_USER_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
    toast.success('Successfully logged in!');
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-card overflow-x-hidden">
      {/* Left Full-Height Architectural Showcase Canvas */}
      <div
        className="relative lg:col-span-7 flex flex-col justify-between p-7 sm:p-10 xl:p-14 text-white overflow-hidden"
        style={{
          background:
            'linear-gradient(145deg, hsl(var(--sidebar-deep)) 0%, hsl(var(--sidebar-background)) 55%, hsl(var(--info) / 0.92) 165%)',
        }}
      >
        {/* Architectural CAD Grid */}
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.14]"
          style={{
            backgroundImage: `
              linear-gradient(to right, hsl(var(--sidebar-ring) / 0.5) 1px, transparent 1px),
              linear-gradient(to bottom, hsl(var(--sidebar-ring) / 0.5) 1px, transparent 1px)
            `,
            backgroundSize: '44px 44px',
          }}
        />

        {/* Ambient Radial Lights */}
        <div
          className="absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full blur-[140px] pointer-events-none"
          style={{ backgroundColor: 'hsl(var(--info) / 0.28)' }}
        />
        <div
          className="absolute -bottom-36 -right-24 w-[460px] h-[460px] rounded-full blur-[150px] pointer-events-none"
          style={{ backgroundColor: 'hsl(var(--sidebar-ring) / 0.22)' }}
        />

        {/* Subtle Architectural Skyline Linework (Desktop Decorative Backdrop) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 320"
          className="hidden sm:block absolute bottom-0 right-0 w-[85%] max-w-[760px] opacity-[0.14] pointer-events-none select-none"
          fill="none"
        >
          <path
            d="M40 320V210H130V320M160 320V145H275V320M310 320V80H455V320M485 320V165H605V320M635 320V120H760V320"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M382 80V26M382 36L520 62M382 36L325 56M520 62V104"
            stroke="hsl(var(--sidebar-ring))"
            strokeWidth="1.6"
          />
          <path
            d="M190 190H245M190 225H245M190 260H245M345 125H420M345 165H420M345 205H420M345 245H420M665 160H730M665 200H730M665 240H730"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />
        </svg>

        {/* Top Brand Row */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white p-1.5 shadow-lg shadow-black/25 ring-1 ring-white/25 overflow-hidden shrink-0">
              <img src="/logo.png" alt="Construction CRM" className="w-full h-full object-contain" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">Construction CRM</h1>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sidebar-ring">
                Enterprise Construction ERP
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-white/10 border border-white/15 text-white/90 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Workspace Portal
          </span>
        </div>

        {/* Center Hero + Bento Capabilities */}
        <div className="relative z-10 my-10 lg:my-auto py-4 space-y-8 max-w-2xl">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-semibold tracking-wide text-sidebar-ring">
              <Building2 className="w-3.5 h-3.5" />
              SITE OPERATIONS · WORKFORCE · FINANCE
            </div>

            <h2 className="text-3xl sm:text-4xl xl:text-[42px] font-bold tracking-tight leading-[1.14] text-white">
              Build smarter.
              <span className="block text-sidebar-ring">Control every site in one place.</span>
            </h2>

            <p className="text-sm sm:text-base text-sidebar-foreground/80 leading-relaxed max-w-xl">
              Streamline field attendance, project execution, BOQ estimates, material movement, payroll runs, and client billing across your organization.
            </p>
          </div>

          {/* Glassmorphic Bento Capability Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {capabilities.map((cap) => {
              const IconComponent = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="group p-4 rounded-2xl border border-white/12 bg-white/[0.06] backdrop-blur-md hover:bg-white/[0.1] hover:border-sidebar-ring/45 transition-all duration-300"
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br border flex items-center justify-center shrink-0 ${cap.accent}`}
                    >
                      <IconComponent className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white group-hover:text-sidebar-ring transition-colors">
                        {cap.title}
                      </h3>
                      <p className="text-xs text-sidebar-foreground/75 mt-1 leading-relaxed">
                        {cap.meta}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Module Pipeline Bar */}
        <div className="relative z-10 pt-5 border-t border-white/12 flex flex-wrap items-center justify-between gap-3 text-xs text-sidebar-foreground/75">
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <span className="px-2.5 py-1 rounded-md bg-white/[0.07] border border-white/10 text-white/90">Projects</span>
            <span className="text-sidebar-ring">→</span>
            <span className="px-2.5 py-1 rounded-md bg-white/[0.07] border border-white/10 text-white/90">Site Ops</span>
            <span className="text-sidebar-ring">→</span>
            <span className="px-2.5 py-1 rounded-md bg-white/[0.07] border border-white/10 text-white/90">Attendance</span>
            <span className="text-sidebar-ring">→</span>
            <span className="px-2.5 py-1 rounded-md bg-white/[0.07] border border-white/10 text-white/90">Payroll &amp; Billing</span>
          </div>
          <span className="text-[11px] text-sidebar-foreground/65">Construction CRM Console</span>
        </div>
      </div>

      {/* Right Full-Height Sign-In Panel */}
      <div className="relative lg:col-span-5 flex flex-col justify-between p-7 sm:p-12 xl:p-16 bg-card">
        {/* Top Ambient Accent Bar (Mobile / Visual Polish) */}
        <div className="hidden lg:flex items-center justify-end text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary/70 text-secondary-foreground font-medium">
            <Lock className="w-3.5 h-3.5 text-primary" />
            Encrypted Sign In
          </span>
        </div>

        {/* Centered Auth Container */}
        <div className="w-full max-w-md mx-auto my-auto py-8">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-primary/10 text-primary mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-info" />
              Construction CRM Access
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">Welcome back</h2>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
              Sign in with your assigned username or email and password to open your workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {errorMsg && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-destructive/10 border border-destructive/25 text-destructive text-xs font-medium">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-destructive" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Username / Email Input */}
            <div className="space-y-2 group">
              <label
                className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground group-focus-within:text-primary transition-colors"
                htmlFor="email-input"
              >
                Username or Email
              </label>
              <div className="relative flex items-center">
                <User className="absolute left-4 w-4 h-4 text-muted-foreground/70 group-focus-within:text-primary transition-colors" />
                <input
                  id="email-input"
                  type="text"
                  autoFocus
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="Enter username or email"
                  className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-input bg-background/70 text-foreground text-sm focus:outline-none focus:border-primary focus:ring-4 focus:ring-info/15 focus:bg-card transition-all placeholder:text-muted-foreground/55"
                />
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-2 group">
              <div className="flex justify-between items-center">
                <label
                  className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground group-focus-within:text-primary transition-colors"
                  htmlFor="password-input"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    toast.info('Please ask your administrator to reset your password.');
                  }}
                  className="text-xs font-semibold text-info hover:text-primary hover:underline transition-colors"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative flex items-center">
                <Lock className="absolute left-4 w-4 h-4 text-muted-foreground/70 group-focus-within:text-primary transition-colors" />
                <input
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="Enter your password"
                  className="w-full pl-11 pr-12 py-3.5 rounded-xl border border-input bg-background/70 text-foreground text-sm focus:outline-none focus:border-primary focus:ring-4 focus:ring-info/15 focus:bg-card transition-all placeholder:text-muted-foreground/55"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 text-muted-foreground/70 hover:text-primary p-1.5 rounded-lg hover:bg-muted/60 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember Workstation */}
            <div className="flex items-center justify-between pt-0.5 select-none">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberWorkstation}
                  onChange={(e) => setRememberWorkstation(e.target.checked)}
                  className="w-4 h-4 rounded border-border bg-background text-primary accent-primary cursor-pointer focus:ring-0 focus:ring-offset-0"
                />
                <span className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
                  Remember username on this device
                </span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="group w-full py-3.5 px-5 rounded-xl text-primary-foreground font-semibold text-sm transition-all duration-300 flex items-center justify-center gap-2.5 disabled:opacity-50 disabled:cursor-not-allowed mt-2 transform active:scale-[0.99] hover:opacity-95"
              style={{
                background: 'linear-gradient(90deg, hsl(var(--primary)) 0%, hsl(var(--info)) 100%)',
                boxShadow: '0 14px 30px -8px hsl(var(--primary) / 0.4)',
              }}
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                  <span className="tracking-wide">Signing In...</span>
                </>
              ) : (
                <>
                  <Key className="w-4 h-4" />
                  <span className="tracking-wide">Sign In to Workspace</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Bottom Workspace Notice */}
        <div className="pt-6 border-t border-border/70 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>Authorized Employee &amp; Client Portal</span>
          <span className="font-semibold text-primary">Construction CRM</span>
        </div>
      </div>
    </div>
  );
}
