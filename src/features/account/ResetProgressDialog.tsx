import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AlertTriangle, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/supabase';

interface ResetProgressDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User | null;
  emailLinkVerified?: boolean;
  onConfirmReset: () => Promise<void>;
}

function generateSafetyCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)] ?? 'A';
  }
  return out;
}

export function ResetProgressDialog({
  open,
  onOpenChange,
  user,
  emailLinkVerified = false,
  onConfirmReset,
}: ResetProgressDialogProps) {
  const userEmail = user?.email ?? '';
  const canUseEmailOtp = Boolean(supabase && userEmail);

  const [mode, setMode] = useState<'email' | 'challenge'>(
    canUseEmailOtp ? 'email' : 'challenge',
  );
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [safetyCode, setSafetyCode] = useState(() => generateSafetyCode());
  const [typedEmail, setTypedEmail] = useState('');
  const [typedCode, setTypedCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(canUseEmailOtp ? 'email' : 'challenge');
      setOtpSent(false);
      setOtpCode('');
      setSafetyCode(generateSafetyCode());
      setTypedEmail('');
      setTypedCode('');
      setError(null);
      setInfo(
        emailLinkVerified
          ? 'Email link verified! Confirm below to permanently reset your progress.'
          : null,
      );
    }
  }, [open, canUseEmailOtp, emailLinkVerified]);

  const handleSendEmailCode = async () => {
    if (!supabase || !userEmail) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: userEmail,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${window.location.origin}/?resetConfirm=1`,
        },
      });
      if (otpErr) throw otpErr;
      setOtpSent(true);
      setInfo(
        `Verification email sent to ${userEmail}. Enter the 6-digit code from your email or click the confirmation link inside it.`,
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to send verification email',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmailAndReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !userEmail) return;
    setBusy(true);
    setError(null);
    try {
      if (!emailLinkVerified) {
        const token = otpCode.trim();
        if (!token) {
          throw new Error('Enter the 6-digit code sent to your email.');
        }
        const { error: verifyErr } = await supabase.auth.verifyOtp({
          email: userEmail,
          token,
          type: 'email',
        });
        if (verifyErr) throw verifyErr;
      }
      await onConfirmReset();
      onOpenChange(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Invalid or expired verification code.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleChallengeReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (userEmail && typedEmail.trim().toLowerCase() !== userEmail.toLowerCase()) {
      setError('Entered email does not match your signed-in account.');
      return;
    }
    if (typedCode.trim().toUpperCase() !== safetyCode) {
      setError('Confirmation code does not match.');
      return;
    }
    setBusy(true);
    try {
      await onConfirmReset();
      onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reset progress');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-rose-500">
            <AlertTriangle className="h-5 w-5" />
            <DialogTitle>Reset All Progress</DialogTitle>
          </div>
          <DialogDescription>
            This permanently deletes all problem attempts, spaced repetition schedules,
            streaks, and XP. Your account and preferences remain intact.
          </DialogDescription>
        </DialogHeader>

        {emailLinkVerified ? (
          <form onSubmit={handleVerifyEmailAndReset} className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-500">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Email verified for {userEmail}. Ready to reset.</span>
            </div>
            {error && <p className="text-xs text-rose-500">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                {busy ? 'Resetting...' : 'Permanently Reset Progress'}
              </Button>
            </div>
          </form>
        ) : mode === 'email' && canUseEmailOtp ? (
          <form onSubmit={handleVerifyEmailAndReset} className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p>
                We will send a verification code/link to{' '}
                <strong className="text-foreground">{userEmail}</strong> to confirm this
                reset.
              </p>
            </div>

            {!otpSent ? (
              <Button
                type="button"
                onClick={() => void handleSendEmailCode()}
                disabled={busy}
                className="w-full"
              >
                <Mail className="h-4 w-4" />
                {busy ? 'Sending email...' : 'Send Verification Code to Email'}
              </Button>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    6-Digit Verification Code
                  </label>
                  <Input
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    inputMode="numeric"
                    className="font-mono tracking-widest"
                  />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => void handleSendEmailCode()}
                    className="text-primary hover:underline"
                    disabled={busy}
                  >
                    Resend email
                  </button>
                  <Button type="submit" variant="destructive" disabled={busy}>
                    {busy ? 'Verifying...' : 'Verify & Reset'}
                  </Button>
                </div>
              </div>
            )}

            {info && <p className="text-xs text-emerald-500">{info}</p>}
            {error && <p className="text-xs text-rose-500">{error}</p>}

            <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('challenge');
                  setError(null);
                }}
                className="text-muted-foreground hover:text-foreground hover:underline"
              >
                Didn&apos;t get the email? Use safety code challenge
              </button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleChallengeReset} className="space-y-4">
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-amber-500">
                <KeyRound className="h-3.5 w-3.5" />
                Safety Confirmation Challenge
              </p>
              <p className="mt-1 text-muted-foreground">
                Type{' '}
                {userEmail ? 'your account email and ' : ''}
                the confirmation code{' '}
                <span className="rounded bg-background px-1.5 py-0.5 font-mono font-bold text-foreground">
                  {safetyCode}
                </span>{' '}
                below to proceed.
              </p>
            </div>

            {userEmail && (
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Account Email ({userEmail})
                </label>
                <Input
                  type="email"
                  value={typedEmail}
                  onChange={(e) => setTypedEmail(e.target.value)}
                  placeholder={userEmail}
                  required
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Confirmation Code
              </label>
              <Input
                value={typedCode}
                onChange={(e) => setTypedCode(e.target.value)}
                placeholder={safetyCode}
                className="font-mono uppercase tracking-widest"
                required
              />
            </div>

            {error && <p className="text-xs text-rose-500">{error}</p>}

            <div className="flex items-center justify-between pt-1">
              {canUseEmailOtp ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('email');
                    setError(null);
                  }}
                  className="text-xs text-primary hover:underline"
                >
                  Use email verification instead
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" disabled={busy}>
                  {busy ? 'Resetting...' : 'Reset Progress'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
