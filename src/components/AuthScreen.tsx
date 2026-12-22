import React, { useEffect, useState } from 'react';
import { Download, Headphones } from 'lucide-react';
import { apiRequest, setAuthTokens } from '../lib/api';
import type { Department, User } from '../types/helpdesk';
import { AlertBanner } from './ui/Badges';

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
}

const SAMPLE_ACCOUNTS = [
  { role: 'Manager', email: 'gnane@ithelpdesk.edu', pass: 'Admin@123' },
  { role: 'Technician', email: 'arjun@ithelpdesk.edu', pass: 'Tech@123' },
  { role: 'Employee', email: 'karn@ithelpdesk.edu', pass: 'Emp@123' },
];

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    apiRequest<{ departments: Department[] }>('/api/departments/public')
      .then((res) => {
        setDepartments(res.departments);
        if (res.departments.length > 0 && !departmentId) {
          setDepartmentId(String(res.departments[0].id));
        }
      })
      .catch(() => {});
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; csrfToken: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      setAuthTokens(res.token, res.csrfToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (regPassword !== confirmPassword) {
      setError('Password confirmation does not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; csrfToken: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: {
          full_name: fullName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          confirm_password: confirmPassword,
          department_id: Number(departmentId),
          phone: phone.trim(),
          job_title: jobTitle.trim(),
        },
      });
      setAuthTokens(res.token, res.csrfToken);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  function fillSample(accountEmail: string, accountPass: string) {
    setMode('login');
    setEmail(accountEmail);
    setPassword(accountPass);
    setError(null);
  }

  return (
    <div className="min-h-screen bg-[#F3F6F8] flex flex-col">
      {/* Simple Navy Top Header Band */}
      <header className="bg-[#193B5A] text-white border-b border-[#132F48]">
        <div className="max-w-5xl mx-auto px-5 h-[60px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-[30px] h-[30px] rounded-[4px] bg-[#319B91] flex items-center justify-center shrink-0">
              <Headphones size={16} className="text-white" />
            </div>
            <span className="text-[14.5px] font-semibold tracking-tight whitespace-nowrap">
              IT Helpdesk &amp; Ticket Resolution System
            </span>
          </div>
          <div className="flex items-center gap-4 text-[13px]">
            <a
              href="/api/xampp-package/download"
              className="hidden sm:inline-flex items-center gap-1.5 text-[#C8D9E6] hover:text-white transition-colors whitespace-nowrap"
            >
              <Download size={14} /> Download PHP / MySQL Zip
            </a>
            <button
              type="button"
              onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}
              className="text-white font-medium hover:underline cursor-pointer whitespace-nowrap"
            >
              {mode === 'login' ? 'Register' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Centered Clean Corporate Card */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className={`w-full ${mode === 'login' ? 'max-w-[430px]' : 'max-w-[500px]'}`}>
          <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_2px_6px_rgba(25,59,90,0.06)] p-6 sm:p-7">
            <h1 className="text-[18px] font-semibold text-[#193B5A]">
              {mode === 'login' ? 'Sign in to your account' : 'Employee Registration'}
            </h1>
            <p className="mt-1 text-[13px] text-[#718096]">
              {mode === 'login'
                ? 'Use your registered work email and password to continue.'
                : 'Create an account to submit IT support requests and track resolutions.'}
            </p>

            {error && (
              <div className="mt-4">
                <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />
              </div>
            )}

            {mode === 'login' ? (
              <>
                <form onSubmit={handleLogin} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                      Email Address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@ithelpdesk.edu"
                      className="w-full px-3 py-2 text-[13.5px] bg-white border border-[#CBD5DC] rounded-[4px] text-[#263238] placeholder:text-[#94A3B8] focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                      Password
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3 py-2 text-[13.5px] bg-white border border-[#CBD5DC] rounded-[4px] text-[#263238] placeholder:text-[#94A3B8] focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2 px-4 bg-[#193B5A] hover:bg-[#132F48] disabled:opacity-60 text-white text-[13.5px] font-medium rounded-[4px] transition-colors cursor-pointer"
                  >
                    {loading ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>

                <p className="mt-4 text-center text-[13px] text-[#718096]">
                  New employee?{' '}
                  <button
                    type="button"
                    onClick={() => { setMode('register'); setError(null); }}
                    className="text-[#286B83] font-medium hover:underline cursor-pointer"
                  >
                    Create an account
                  </button>
                </p>

                <div className="mt-6 pt-4 border-t border-[#EAEFF3]">
                  <p className="text-[12px] font-medium text-[#718096] mb-2">Sample Accounts (click to fill)</p>
                  <div className="border border-[#DCE3E8] rounded-[4px] divide-y divide-[#EAEFF3] overflow-hidden">
                    {SAMPLE_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => fillSample(acc.email, acc.pass)}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-[12px] bg-[#FAFBFD] hover:bg-[#EDF4F7] transition-colors cursor-pointer"
                      >
                        <span className="truncate text-[#263238]">
                          <strong className="font-semibold">{acc.role}</strong> · <span className="font-mono">{acc.email}</span>
                        </span>
                        <span className="font-mono text-[#286B83] shrink-0">{acc.pass}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
                  <div>
                    <label htmlFor="reg-name" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                      Full Name *
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Kavya Menon"
                      className="w-full px-3 py-2 text-[13.5px] border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                      Work Email *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="kavya.menon@ithelpdesk.edu"
                      className="w-full px-3 py-2 text-[13.5px] border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-dept" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                        Department *
                      </label>
                      <select
                        id="reg-dept"
                        required
                        value={departmentId}
                        onChange={(e) => setDepartmentId(e.target.value)}
                        className="w-full px-3 py-2 text-[13.5px] border border-[#CBD5DC] rounded-[4px] bg-white focus:border-[#286B83] focus:outline-none"
                      >
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="reg-phone" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                        Phone Number
                      </label>
                      <input
                        id="reg-phone"
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98400 00000"
                        className="w-full px-3 py-2 text-[13.5px] border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-title" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                      Job Title
                    </label>
                    <input
                      id="reg-title"
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="e.g. Junior Data Analyst"
                      className="w-full px-3 py-2 text-[13.5px] border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-password" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                        Password *
                      </label>
                      <input
                        id="reg-password"
                        type="password"
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full px-3 py-2 text-[13.5px] border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-confirm" className="block text-[12.5px] font-medium text-[#263238] mb-1">
                        Confirm Password *
                      </label>
                      <input
                        id="reg-confirm"
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full px-3 py-2 text-[13.5px] border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2 px-4 bg-[#193B5A] hover:bg-[#132F48] disabled:opacity-60 text-white text-[13.5px] font-medium rounded-[4px] transition-colors cursor-pointer"
                  >
                    {loading ? 'Creating account...' : 'Create Account'}
                  </button>
                </form>

                <p className="mt-4 text-center text-[13px] text-[#718096]">
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setError(null); }}
                    className="text-[#286B83] font-medium hover:underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              </>
            )}
          </div>

          <p className="mt-4 text-center text-[11.5px] text-[#718096]">
            Internal IT Support Portal · B.Tech CSE–Data Science Academic Project
          </p>
        </div>
      </div>
    </div>
  );
}
