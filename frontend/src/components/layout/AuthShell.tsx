import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Moon, Sun, ShieldCheck, QrCode, ScanText } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface AuthShellProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const highlights = [
  {
    icon: <ShieldCheck className="h-[18px] w-[18px]" />,
    title: 'Every decision stays traceable',
    text: 'Manual reviews and policy-based approvals are recorded in the same immutable request history.',
  },
  {
    icon: <QrCode className="h-[18px] w-[18px]" />,
    title: 'Certificates you can verify',
    text: 'Every issued PDF carries a reference and a QR code that resolves to a public verification record.',
  },
  {
    icon: <ScanText className="h-[18px] w-[18px]" />,
    title: 'Evidence checked automatically',
    text: 'Supporting evidence is extracted and compared before the configured approval policy is applied.',
  },
];

export const AuthShell: React.FC<AuthShellProps> = ({ title, description, children, footer }) => {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  return (
    <div className="app-canvas min-h-screen lg:grid lg:grid-cols-[1.08fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#08080c] p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#0A84FF]/25 blur-[110px]" />
          <div className="absolute -right-24 top-1/3 h-[360px] w-[360px] rounded-full bg-[#AF52DE]/20 blur-[120px]" />
          <div className="absolute -bottom-32 left-1/4 h-[320px] w-[320px] rounded-full bg-[#30B0C7]/15 blur-[100px]" />
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="apple-press flex items-center gap-3 rounded-xl text-left"
            aria-label="IUDWAS home"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-[13px] font-bold text-white backdrop-blur">
              IU
            </span>
            <span>
              <span className="block text-[15px] font-semibold leading-tight">IUDWAS</span>
              <span className="block text-[11px] leading-tight text-white/50">University document service</span>
            </span>
          </button>
        </div>

        <div className="relative max-w-[520px]">
          <p className="eyebrow text-white/50">Official documents, without the paper chase</p>
          <h2 className="mt-4 text-[2.6rem] font-semibold leading-[1.06] tracking-[-0.04em] xl:text-[3.1rem]">
            The shortest path between a request and a decision.
          </h2>
          <p className="mt-5 max-w-[460px] text-[14px] leading-relaxed text-white/60">
            One place for students, departments, and faculty to move official documents through verification, approval, and issue.
          </p>

          <div className="mt-10 space-y-5">
            {highlights.map((item) => (
              <div key={item.title} className="flex gap-3.5">
                <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-white/80">
                  {item.icon}
                </span>
                <div>
                  <p className="text-[13px] font-semibold text-white/90">{item.title}</p>
                  <p className="mt-1 max-w-[380px] text-[12px] leading-relaxed text-white/45">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between text-[11px] text-white/35">
          <span>© {new Date().getFullYear()} IUDWAS</span>
          <span>Role-scoped · Department-bound</span>
        </div>
      </aside>

      <main className="relative flex min-h-screen flex-col px-5 py-6 sm:px-8 lg:px-12 lg:py-10">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="apple-press flex items-center gap-2.5 lg:invisible"
            aria-label="IUDWAS home"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[color:var(--label-primary)] text-[12px] font-bold text-[color:var(--canvas)]">
              IU
            </span>
            <span className="text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--label-primary)]">IUDWAS</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light appearance' : 'Switch to dark appearance'}
            className="apple-press flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--label-secondary)] hover:bg-[color:var(--fill)]"
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px]">
            <header className="mb-8">
              <h1 className="text-title1 text-[color:var(--label-primary)]">{title}</h1>
              {description && (
                <p className="mt-2 text-subhead leading-relaxed text-[color:var(--label-secondary)]">{description}</p>
              )}
            </header>

            {children}
          </div>
        </div>

        {footer && <div className="mx-auto w-full max-w-[400px]">{footer}</div>}
      </main>
    </div>
  );
};
