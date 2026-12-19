"use client";

/**
 * Sign-in to the CMS with the staff account (the CRM's /v1/auth, CRM_API.md §3): email and password, then a code
 * from the authenticator app or by email.
 * Also covers a forgotten password and the forced change of a new user's one-time password.
 */
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, type InputHTMLAttributes, type ReactNode, useLayoutEffect, useState } from "react";
import { ApiError, setAccessToken } from "@/lib/api/client";
import { clearApiCache } from "@/lib/api/use-api";
import {
  type Challenge,
  MIN_PASSWORD_LENGTH,
  type Tokens,
  changePassword,
  finishPasswordReset,
  sendEmailCode,
  startLogin,
  startPasswordReset,
  verifyAppCode,
  verifyEmailCode,
} from "@/lib/api/auth";
import { useStoredState } from "@/hooks/useRemembered";
import { GlassBackdrop } from "@/components/GlassBackdrop";
import { BrandMark } from "@/components/BrandMark";

type Step =
  | { name: "SIGN_IN" }
  | { name: "CHOOSE"; challenge: Challenge }
  | { name: "CODE"; challenge: Challenge; method: "totp" | "email" }
  | { name: "NEW_PASSWORD" }
  | { name: "FORGOT" }
  | { name: "RESET" };

const TITLES: Record<Step["name"], string> = {
  SIGN_IN: "Login",
  CHOOSE: "Verify it's you",
  CODE: "Verify it's you",
  NEW_PASSWORD: "Set a new password",
  FORGOT: "Reset password",
  RESET: "Reset password",
};

/** Input boxes: a light grey fill and a thin grey edge, so they show on the white cards; white with a black edge while typing (usability review, 18 Dec). */
const INPUT = "h-11 w-full rounded-full border border-neutral-300 bg-neutral-50 px-4 text-sm outline-none transition-all placeholder:text-neutral-400 hover:border-neutral-400 focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10";
const LINK = "press rounded-full px-3 py-1.5 text-xs font-medium text-neutral-500 hover-white hover:text-black";

function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block px-1 text-sm font-semibold text-black">{label}</span>
      <input required className={INPUT} {...props} />
    </label>
  );
}

/** A password box with an eye button to show or hide what was typed. */
function PasswordField({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const [isShown, setIsShown] = useState(false);
  return (
    <label className="block">
      <span className="mb-1.5 block px-1 text-sm font-semibold text-black">{label}</span>
      <span className="relative block">
        <input required className={`${INPUT} pr-12`} {...props} type={isShown ? "text" : "password"} />
        <button type="button" onClick={() => setIsShown((shown) => !shown)} aria-label={isShown ? "Hide password" : "Show password"} className="press absolute inset-y-1 right-1 grid w-9 place-items-center rounded-full text-neutral-500 hover-white hover:text-black">
          {isShown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
    </label>
  );
}

function SubmitButton({ isBusy, children }: { isBusy: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={isBusy} className="press h-11 w-full rounded-full bg-black text-sm font-medium text-white shadow-md hover:bg-neutral-800 disabled:bg-neutral-400">
      {isBusy ? "Please wait…" : children}
    </button>
  );
}

export function LoginScreen() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "SIGN_IN" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  // Next keeps this page alive (hidden) after login, so start over when it's hidden: Log out then opens a fresh
  // "Log in" form instead of the code step, and the password doesn't stay in memory.
  useLayoutEffect(
    () => () => {
      setStep({ name: "SIGN_IN" });
      setPassword("");
      setCode("");
      setNewPassword("");
      setMessage("");
    },
    [],
  );

  const goTo = (next: Step, note = "") => {
    setStep(next);
    setCode("");
    setMessage(note);
  };

  /** Runs one step; a refusal shows the backend's message under the form. */
  const submit = (action: () => Promise<void>) => async (event: FormEvent) => {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Can't reach the server");
    } finally {
      setIsBusy(false);
    }
  };

  const openCrm = () => {
    clearApiCache();
    router.replace("/");
  };

  const signedIn = (tokens: Tokens) => {
    setAccessToken(tokens.access_token, tokens.mfa, tokens.expires_in);
    if (tokens.must_change_password) goTo({ name: "NEW_PASSWORD" });
    else openCrm();
  };

  const askForEmailCode = async (challenge: Challenge) => {
    await sendEmailCode(challenge);
    goTo({ name: "CODE", challenge, method: "email" }, `We sent a code to ${email}`);
  };

  // The person picks how to get the code (team request): nothing is emailed until they choose the email code.
  const handleSignIn = submit(async () => goTo({ name: "CHOOSE", challenge: await startLogin(email.trim(), password) }));

  const handleCode = (challenge: Challenge, method: "totp" | "email") =>
    submit(async () => signedIn(method === "totp" ? await verifyAppCode(challenge, code) : await verifyEmailCode(challenge, code)));

  const handleNewPassword = submit(async () => {
    await changePassword(password, newPassword);
    openCrm();
  });

  const handleForgot = submit(async () => {
    await startPasswordReset(email.trim());
    goTo({ name: "RESET" }, `If ${email} has an account, a code is on its way`);
  });

  const handleReset = submit(async () => {
    await finishPasswordReset(email.trim(), code, newPassword);
    setPassword("");
    setNewPassword("");
    goTo({ name: "SIGN_IN" }, "Password changed. Log in with the new one.");
  });

  const codeField = <Field label="6-digit code" autoFocus value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} inputMode="numeric" autoComplete="one-time-code" minLength={6} maxLength={6} />;
  const newPasswordField = (
    <PasswordField label={`New password (at least ${MIN_PASSWORD_LENGTH} characters)`} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} />
  );

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <GlassBackdrop />
      {/* Wider, with more room inside; the same card for every step: Login, the code, Forgot Password, all one size on a laptop (one minimum height, the content centred) (usability review, 18 Dec). */}
      <div className="animate-enter panel flex w-full max-w-md flex-col justify-center p-8 sm:min-h-[29rem] sm:p-10">
        <BrandMark size={56} className="mx-auto block" />
        {/* Usability review (18 Dec): the title, the field labels and "Forgot Password?" are black and bold. */}
        <h1 className="mt-4 text-center text-3xl font-bold tracking-tight text-black">{TITLES[step.name]}</h1>
        <p className="mt-1 text-center text-xs tracking-widest text-neutral-400 uppercase">Arifa CMS</p>

        {step.name === "SIGN_IN" && (
          <form onSubmit={handleSignIn} className="mt-8 space-y-4">
            <Field label="Email" type="email" autoFocus value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
            <PasswordField label="Password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
            {message && <p className="text-sm font-medium">{message}</p>}
            <SubmitButton isBusy={isBusy}>Login</SubmitButton>
            {/* Black and bold, so it is easy to find (usability review, 18 Dec). */}
            <button type="button" onClick={() => goTo({ name: "FORGOT" })} className={`${LINK} mx-auto block text-sm! font-bold! text-black!`}>
              Forgot Password?
            </button>
          </form>
        )}

        {step.name === "CHOOSE" && (
          <div className="mt-8 space-y-3">
            <p className="text-center text-sm font-semibold text-black">How do you want to get your code?</p>
            {step.challenge.methods.includes("totp") && (
              <button type="button" disabled={isBusy} onClick={() => goTo({ name: "CODE", challenge: step.challenge, method: "totp" })} className="press h-11 w-full rounded-full bg-black text-sm font-medium text-white shadow-md hover:bg-neutral-800 disabled:bg-neutral-400">
                Authenticator app
              </button>
            )}
            {step.challenge.methods.includes("email") && (
              <button type="button" disabled={isBusy} onClick={submit(() => askForEmailCode(step.challenge))} className="press glass h-11 w-full rounded-full text-sm font-medium shadow-sm hover-white disabled:opacity-50">
                {isBusy ? "Sending…" : "Send code to my email"}
              </button>
            )}
            {!step.challenge.methods.includes("totp") && <AuthenticatorHint />}
            {message && <p className="text-sm font-medium">{message}</p>}
            <button type="button" onClick={() => goTo({ name: "SIGN_IN" })} className={`${LINK} mx-auto block text-sm! font-bold! text-black!`}>
              Back
            </button>
          </div>
        )}

        {step.name === "CODE" && (
          <form onSubmit={handleCode(step.challenge, step.method)} className="mt-8 space-y-4">
            <p className="text-center text-sm font-semibold text-black">{step.method === "totp" ? "Enter the code from your authenticator app." : "Enter the code from your email."}</p>
            {codeField}
            {message && <p className="text-sm font-medium">{message}</p>}
            <SubmitButton isBusy={isBusy}>Login</SubmitButton>
            <div className="flex justify-center gap-1">
              {step.method === "email" && (
                <button type="button" disabled={isBusy} onClick={submit(() => askForEmailCode(step.challenge))} className={LINK}>
                  Send again
                </button>
              )}
              {/* Back to the choice, so the person can switch between the app and the email code. */}
              <button type="button" onClick={() => goTo({ name: "CHOOSE", challenge: step.challenge })} className={`${LINK} text-sm! font-bold! text-black!`}>
                Use another way
              </button>
            </div>
          </form>
        )}

        {step.name === "NEW_PASSWORD" && (
          <form onSubmit={handleNewPassword} className="mt-8 space-y-4">
            <p className="text-center text-sm text-neutral-500">Replace your one-time password before you start.</p>
            {newPasswordField}
            {message && <p className="text-sm font-medium">{message}</p>}
            <SubmitButton isBusy={isBusy}>Save and continue</SubmitButton>
          </form>
        )}

        {step.name === "FORGOT" && (
          <form onSubmit={handleForgot} className="mt-8 space-y-4">
            <Field label="Email" type="email" autoFocus value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
            {message && <p className="text-sm font-medium">{message}</p>}
            <SubmitButton isBusy={isBusy}>Send code</SubmitButton>
            <button type="button" onClick={() => goTo({ name: "SIGN_IN" })} className={`${LINK} mx-auto block text-sm! font-bold! text-black!`}>
              Back
            </button>
          </form>
        )}

        {step.name === "RESET" && (
          <form onSubmit={handleReset} className="mt-8 space-y-4">
            {message && <p className="text-center text-sm text-neutral-500">{message}</p>}
            {codeField}
            {newPasswordField}
            <SubmitButton isBusy={isBusy}>Change password</SubmitButton>
            <button type="button" onClick={() => goTo({ name: "SIGN_IN" })} className={`${LINK} mx-auto block text-sm! font-bold! text-black!`}>
              Back
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

/** The authenticator tip, shown until the user closes it once (19 Dec usability walk-through): after that it
 *  stays out of the way at every sign-in. The CRM's Account page holds the setup; the e-mailed code keeps the same rights (#333). */
function AuthenticatorHint() {
  const [seen, setSeen] = useStoredState("cms:authenticator-hint-seen", false);
  if (seen) return null;
  return (
    <p className="text-center text-xs text-neutral-500">
      Tip: you can add an authenticator app in the CRM, under Account.{" "}
      <button type="button" onClick={() => setSeen(true)} className="font-semibold text-black underline">
        Got it
      </button>
    </p>
  );
}
