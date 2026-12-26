import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Moon,
  Sun,
  LoaderCircle,
} from "lucide-react";
import { LanguageDropdown } from "./Dropdown";
import { translate, type Key } from "./i18n";
import type { Language } from "./catalog";
import {
  emailEnabled,
  minimumPasswordLength,
  googleEnabled,
  authenticate,
  type AuthRequest,
} from "./auth";
import { authFailure } from "./authFailure";
import "./login.css";
import { InlineLoader } from "./Loading";

type Mode = "login" | "register" | "reset";
type Props = {
  lang: Language;
  dark: boolean;
  onLanguage: (lang: Language) => void;
  onTheme: () => void;
  enter: () => void;
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" stroke="none" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.29-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9z"
      />
      <path
        fill="#EA4335"
        d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36z"
      />
    </svg>
  );
}
export function Login({ lang, dark, onLanguage, onTheme, enter }: Props) {
  const t = translate(lang);
  const [google, setGoogle] = useState<"checking" | "ready" | "off" | "error">(
    "checking",
  );
  const [check, setCheck] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    let live = true;
    googleEnabled(controller.signal)
      .then((enabled) => {
        if (live) setGoogle(enabled ? "ready" : "off");
      })
      .catch(() => {
        if (live) setGoogle("error");
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      live = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [check]);
  const [mode, setMode] = useState<Mode>("login");
  const [show, setShow] = useState(false);
  const [pending, setPending] = useState<AuthRequest["action"]>();
  const [message, setMessage] = useState<Key>();
  const [diagnostic, setDiagnostic] = useState("");
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const reset = mode === "reset";
  const register = mode === "register";
  const title = t(
    !emailEnabled && google !== "ready"
      ? "authWelcome"
      : reset
        ? "authReset"
        : register
          ? "authSignup"
          : "authTitle",
  );
  useEffect(() => {
    document.title = title + " · AvtoLearn";
    return () => {
      document.title = "AvtoLearn";
    };
  }, [title]);
  useEffect(() => {
    const root = document.documentElement;
    let timer: number | undefined;
    function hideThumb() {
      root.dataset.loginScroll = "idle";
    }
    function onScroll() {
      if (root.dataset.loginScroll !== "active") root.dataset.loginScroll = "active";
      window.clearTimeout(timer);
      timer = window.setTimeout(hideThumb, 700);
    }
    hideThumb();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
      delete root.dataset.loginScroll;
    };
  }, []);
  function switchTo(next: Mode) {
    setShow(false);
    setMode(next);
    setMessage(undefined);
    heading.current?.focus();
  }
  async function send(request: AuthRequest) {
    if (pending) return;
    setPending(request.action);
    setDiagnostic("");
    setMessage(undefined);
    try {
      const result = await authenticate(request);
      if (result === "authenticated") enter();
      if (result === "checkEmail") {
        if (password.current) password.current.value = "";
        setShow(false);
        setMessage("authSent");
      }
      if (result === "unavailable") setMessage("authOffline");
    } catch (error) {
      setMessage(authFailure(error));
      if (
        import.meta.env.DEV &&
        error &&
        typeof error === "object" &&
        "code" in error &&
        typeof error.code === "string" &&
        /^[a-z_]{3,60}$/.test(error.code)
      ) {
        setDiagnostic(error.code);
      }
    } finally {
      setPending(undefined);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    setDiagnostic("");
    const field = email.current!;
    if (!field.validity.valid || !field.value.trim()) {
      setMessage("authInvalidEmail");
      field.focus();
      return;
    }
    const address = field.value.trim();
    if (mode === "reset") return void send({ action: "reset", email: address });
    const secret = password.current!;
    if (!secret.value) {
      setMessage("authRequired");
      secret.focus();
      return;
    }
    if (register && secret.value.length < minimumPasswordLength) {
      setMessage("authShort");
      secret.focus();
      return;
    }
    void send({ action: mode, email: address, password: secret.value, lang });
  }
  const invalidEmail = message === "authInvalidEmail";
  const invalidPassword =
    message === "authRequired" ||
    message === "authShort" ||
    message === "authWeak";
  return (
    <main className="loginPage">
      <div className="loginStory">
        <div className="brand">
          <span />
          AvtoLearn
        </div>
        <div className="loginPitch">
          <h2>{t("authHeadline")}</h2>
          <p>{t("authIntro")}</p>
        </div>
      </div>
      <div className="loginTools">
        <LanguageDropdown lang={lang} onChange={onLanguage} />
        <button type="button" aria-label={t("theme")} onClick={onTheme}>
          {dark ? <Sun /> : <Moon />}
        </button>
      </div>
      <div className="loginBody">
        <section
          className="loginForm"
          data-email={emailEnabled}
          aria-labelledby="loginTitle"
        >
          <h1 ref={heading} tabIndex={-1} id="loginTitle">
            {title}
          </h1>
          {!emailEnabled && google === "ready" && (
            <p className="loginBenefit">{t("authBenefit")}</p>
          )}
          {reset ? (
            <p>{t("authResetHelp")}</p>
          ) : google === "ready" ? (
            <>
              <button
                className="loginGoogle"
                disabled={!!pending}
                onClick={() => send({ action: "google" })}
              >
                {pending === "google" ? <LoaderCircle /> : <GoogleMark />}
                {t("authGoogle")}
              </button>
              {emailEnabled && <div className="loginOr">{t("authOr")}</div>}
            </>
          ) : (
            <div className="loginAvailability" role="status">
              {google === "checking" ? <InlineLoader t={t} /> : t("googleOff")}
              {google === "error" && (
                <button
                  className="text"
                  onClick={() => {
                    setGoogle("checking");
                    setCheck((v) => v + 1);
                  }}
                >
                  {t("retry")}
                </button>
              )}
            </div>
          )}
          {!emailEnabled && message && (
            <div id="loginMessage" role="alert" data-error="true">
              {t(message)}
            </div>
          )}
          {emailEnabled && (
            <>
              <form
                onSubmit={submit}
                noValidate
                aria-busy={!!pending}
                onInput={() => setMessage(undefined)}
              >
                <label htmlFor="auth-email">{t("authEmail")}</label>
                <div className="loginField">
                  <Mail />
                  <input
                    ref={email}
                    type="email"
                    id="auth-email"
                    required
                    autoComplete="email"
                    placeholder="name@example.com"
                    aria-invalid={invalidEmail}
                    aria-describedby={invalidEmail ? "loginMessage" : undefined}
                  />
                </div>
                {!reset && (
                  <>
                    <div className="loginLabel">
                      <label htmlFor="auth-secret">{t("authPassword")}</label>
                      {register && <small id="passwordHint">{t("authShort")}</small>}
                      {!register && (
                        <button
                          type="button"
                          disabled={!!pending}
                          onClick={() => switchTo("reset")}
                        >
                          {t("authForgot")}
                        </button>
                      )}
                    </div>
                    <div className="loginField">
                      <LockKeyhole />
                      <input
                        key={mode}
                        ref={password}
                        required
                        type={show ? "text" : "password"}
                        id="auth-secret"
                        minLength={register ? minimumPasswordLength : undefined}
                        autoComplete={
                          register ? "new-password" : "current-password"
                        }
                        aria-invalid={invalidPassword}
                        aria-describedby={
                          invalidPassword ? "loginMessage" : register ? "passwordHint" : undefined
                        }
                      />
                      <button
                        type="button"
                        aria-label={t(show ? "authHide" : "authShow")}
                        onClick={() => setShow(!show)}
                      >
                        {show ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </>
                )}
                {message && (
                  <div
                    role="status"
                    id="loginMessage"
                    data-error={message !== "authSent"}
                  >
                    {t(message)}
                    {diagnostic && <div>{diagnostic}</div>}
                  </div>
                )}
                <button className="primary" type="submit" disabled={!!pending}>
                  {t(reset ? "authSend" : register ? "authSignup" : "signIn")}
                  {pending === mode ? <LoaderCircle /> : <ArrowRight />}
                </button>
              </form>
              <div className="loginSwitch">
                {!reset && t(register ? "authExisting" : "authNew")}{" "}
                <button
                  disabled={!!pending}
                  onClick={() =>
                    switchTo(mode === "login" ? "register" : "login")
                  }
                >
                  {t(reset ? "authBack" : register ? "signIn" : "authSignup")}
                </button>
              </div>
            </>
          )}
          <div className="loginGuest">
            <button
              className={
                !emailEnabled && google !== "ready" ? "primary" : undefined
              }
              disabled={!!pending}
              onClick={enter}
            >
              {t("authGuest")}
              <ArrowRight />
            </button>
            <small>{t("authLocal")}</small>
          </div>
        </section>
      </div>
    </main>
  );
}
