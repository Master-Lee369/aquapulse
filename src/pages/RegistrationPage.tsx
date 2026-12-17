import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AquaPulseLogo } from '../components/AquaPulseLogo';
import { RefractiveBackdrop } from '../components/RefractiveBackdrop';
import { registerCompanyAndAdmin } from '../services/authApi';
import type { Company, UserProfile } from '../types/aquapulse';
import { GSTIN_REGEX } from '../utils/gst';

interface RegistrationPageProps {
  onRegistered: (profile: UserProfile, company: Company) => void;
}

export const RegistrationPage: React.FC<RegistrationPageProps> = ({
  onRegistered,
}) => {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [companyName, setCompanyName] = useState('Sahyadri Waters Pvt. Ltd.');
  const [gstin, setGstin] = useState('27AABCS1429B1Z5');
  const [city, setCity] = useState('Pune');
  const [stateName, setStateName] = useState('Maharashtra');
  const [bisLicense, setBisLicense] = useState('CM/L-7800145210');
  const [fssaiLicense, setFssaiLicense] = useState('11523036000412');
  const [plantCode, setPlantCode] = useState('SAH-PUNE-01');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const formattedGstin = gstin.trim().toUpperCase();
    if (!GSTIN_REGEX.test(formattedGstin)) {
      setErrorMsg('Enter a valid 15-character Indian GSTIN (e.g., 27AABCS1429B1Z5).');
      return;
    }

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerCompanyAndAdmin({
        displayName,
        email,
        password,
        companyName,
        gstin: formattedGstin,
        state: stateName,
        city,
        bisLicense,
        fssaiLicense,
        plantCode,
      });
      onRegistered(result.user, result.company);
      navigate('/workspace');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed. Please verify fields.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RefractiveBackdrop>
      <section
        aria-label="Register bottling plant"
        className="relative z-10 w-full max-w-2xl rounded-panel bg-surface/92 backdrop-blur-2xl border border-on-deep-teal/50 p-8 shadow-2xl space-y-6"
      >
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-5">
          <div className="space-y-1">
            <Link to="/landing" className="inline-flex">
              <AquaPulseLogo size="sm" />
            </Link>
            <h1 className="font-headline text-2xl font-semibold text-deep-teal pt-1">
              Register your bottling plant
            </h1>
            <p className="text-xs text-muted">
              Configure your admin account, GSTIN, and BIS certification in under a minute.
            </p>
          </div>
          <Link
            to="/"
            className="text-xs font-semibold text-deep-teal underline whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            Back to Sign In
          </Link>
        </header>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Operator Admin Account */}
          <div className="rounded-card bg-mist p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-deep-teal text-lg shrink-0" aria-hidden="true">
                admin_panel_settings
              </span>
              <p className="text-sm font-semibold text-deep-teal">
                Plant Admin Account
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-deep-teal mb-1">
                  Admin Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  minLength={1}
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Rajesh Kulkarni"
                  className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-on-surface focus:border-deep-teal focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-deep-teal mb-1">
                  Work Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@company.in"
                  className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-on-surface focus:border-deep-teal focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reg-password" className="block text-xs font-semibold text-deep-teal mb-1">
                  Password (min 8 chars)
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create password"
                    className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 pr-10 text-sm text-on-surface focus:border-deep-teal focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 px-2.5 flex items-center text-deep-teal"
                  >
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="reg-company" className="block text-xs font-semibold text-deep-teal mb-1">
                Company / Bottling Plant Legal Name
              </label>
              <input
                id="reg-company"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-md border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-deep-teal focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-gstin" className="block text-xs font-semibold text-deep-teal mb-1">
                GSTIN (15-Character)
              </label>
              <input
                id="reg-gstin"
                type="text"
                required
                maxLength={15}
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                className="w-full rounded-md border border-border-strong bg-surface px-3.5 py-2.5 font-mono text-sm text-on-surface uppercase focus:border-deep-teal focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-plant-code" className="block text-xs font-semibold text-deep-teal mb-1">
                Plant Identifier Code
              </label>
              <input
                id="reg-plant-code"
                type="text"
                required
                minLength={4}
                maxLength={24}
                value={plantCode}
                onChange={(e) => setPlantCode(e.target.value.toUpperCase())}
                className="w-full rounded-md border border-border-strong bg-surface px-3.5 py-2.5 font-mono text-sm text-on-surface uppercase focus:border-deep-teal focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-city" className="block text-xs font-semibold text-deep-teal mb-1">
                Plant City
              </label>
              <input
                id="reg-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-md border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-deep-teal focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-state" className="block text-xs font-semibold text-deep-teal mb-1">
                State (Place of Supply)
              </label>
              <input
                id="reg-state"
                type="text"
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full rounded-md border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-deep-teal focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-bis" className="block text-xs font-semibold text-deep-teal mb-1">
                BIS License (IS:14543)
              </label>
              <input
                id="reg-bis"
                type="text"
                required
                value={bisLicense}
                onChange={(e) => setBisLicense(e.target.value)}
                className="w-full rounded-md border border-border-strong bg-surface px-3.5 py-2.5 font-mono text-sm text-on-surface focus:border-deep-teal focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-fssai" className="block text-xs font-semibold text-deep-teal mb-1">
                FSSAI Registration No.
              </label>
              <input
                id="reg-fssai"
                type="text"
                required
                value={fssaiLicense}
                onChange={(e) => setFssaiLicense(e.target.value)}
                className="w-full rounded-md border border-border-strong bg-surface px-3.5 py-2.5 font-mono text-sm text-on-surface focus:border-deep-teal focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-card bg-mist p-3.5 text-xs text-deep-teal">
            Company registration provisions your <span className="font-semibold">Plant Admin</span> account. Sub-brand owner accounts are created by a logged-in Plant Admin for sub-brands within your company.
          </div>

          {errorMsg && (
            <div className="rounded-md bg-error/10 border border-error/30 px-4 py-2.5 text-xs text-error" role="alert">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-8 py-3.5 text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Provisioning plant workspace...' : 'Create Plant & Open Workspace'}
          </button>
        </form>
      </section>
    </RefractiveBackdrop>
  );
};
