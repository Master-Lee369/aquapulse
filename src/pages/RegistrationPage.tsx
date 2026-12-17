import React, { useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import { Link, useNavigate } from 'react-router-dom';
import { AquaPulseLogo } from '../components/AquaPulseLogo';
import { RefractiveBackdrop } from '../components/RefractiveBackdrop';
import { auth, googleProvider } from '../firebase';
import { registerPlantWorkspace } from '../services/aquapulseData';
import type { Company, UserProfile, UserRole } from '../types/aquapulse';
import { GSTIN_REGEX } from '../utils/gst';

interface RegistrationPageProps {
  currentUser: User | null;
  onRegistered: (profile: UserProfile, company: Company) => void;
}

export const RegistrationPage: React.FC<RegistrationPageProps> = ({
  currentUser,
  onRegistered,
}) => {
  const navigate = useNavigate();
  const [companyName, setCompanyName] = useState('Sahyadri Waters Pvt. Ltd.');
  const [gstin, setGstin] = useState('27AABCS1429B1Z5');
  const [city, setCity] = useState('Pune');
  const [stateName, setStateName] = useState('Maharashtra');
  const [bisLicense, setBisLicense] = useState('CM/L-7800145210');
  const [fssaiLicense, setFssaiLicense] = useState('11523036000412');
  const [plantCode, setPlantCode] = useState('SAH-PUNE-01');
  const [role, setRole] = useState<UserRole>('plant_admin');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleConnect = async () => {
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to connect Google account.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentUser) {
      setErrorMsg('Please connect your Google account first to verify plant ownership.');
      return;
    }

    const formattedGstin = gstin.trim().toUpperCase();
    if (!GSTIN_REGEX.test(formattedGstin)) {
      setErrorMsg('Enter a valid 15-character Indian GSTIN (e.g., 27AABCS1429B1Z5).');
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerPlantWorkspace({
        uid: currentUser.uid,
        email: currentUser.email || 'operator@aquapulse.in',
        displayName: currentUser.displayName || 'Plant Operator',
        role,
        companyName,
        gstin: formattedGstin,
        state: stateName,
        city,
        bisLicense,
        fssaiLicense,
        plantCode,
      });
      onRegistered(result.profile, result.company);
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
              Configure your GSTIN, BIS certification, and workspace role in under a minute.
            </p>
          </div>
          <Link
            to="/"
            className="text-xs font-semibold text-deep-teal underline whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            Back to Sign In
          </Link>
        </header>

        {/* Google Auth Step */}
        <div className="rounded-card bg-mist p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-deep-teal text-xl shrink-0" aria-hidden="true">
              {currentUser ? 'verified_user' : 'account_circle'}
            </span>
            <div>
              <p className="text-sm font-semibold text-deep-teal">
                {currentUser ? `Verified: ${currentUser.displayName || currentUser.email}` : 'Step 1: Verify Operator Identity'}
              </p>
              <p className="text-xs text-muted">
                {currentUser
                  ? currentUser.email
                  : 'Connect your Google account so your plant records stay synced securely.'}
              </p>
            </div>
          </div>
          {!currentUser && (
            <button
              type="button"
              onClick={handleGoogleConnect}
              className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
            >
              Connect Google
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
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

          <div>
            <span className="block text-xs font-semibold text-deep-teal mb-2">
              Initial Workspace Role
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRole('plant_admin')}
                className={`text-left rounded-card border p-3.5 transition-colors cursor-pointer ${
                  role === 'plant_admin'
                    ? 'border-deep-teal bg-light-aqua/40'
                    : 'border-border-subtle bg-surface hover:bg-mist/60'
                }`}
              >
                <p className="text-sm font-semibold text-deep-teal">Plant Admin</p>
                <p className="text-xs text-muted mt-0.5">
                  Full control over bottling lines, OEM sub-brands, QC batches, and GST filings.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setRole('sub_brand_owner')}
                className={`text-left rounded-card border p-3.5 transition-colors cursor-pointer ${
                  role === 'sub_brand_owner'
                    ? 'border-deep-teal bg-light-aqua/40'
                    : 'border-border-subtle bg-surface hover:bg-mist/60'
                }`}
              >
                <p className="text-sm font-semibold text-deep-teal">Sub-Brand Owner</p>
                <p className="text-xs text-muted mt-0.5">
                  Focused view for sub-brand quotas, SKU batch tracking, and GST invoices.
                </p>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-md bg-error/10 border border-error/30 px-4 py-2.5 text-xs text-error" role="alert">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !currentUser}
            className="w-full inline-flex items-center justify-center rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-8 py-3.5 text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Provisioning plant workspace...' : 'Create Plant & Open Workspace'}
          </button>
        </form>
      </section>
    </RefractiveBackdrop>
  );
};
