import type { Key } from "./i18n";

// Only display localized messages. Provider errors can contain personal data.
export function authFailure(error: unknown): Key {
  if (!error || typeof error !== "object") return "authFailed";
  const code = "code" in error ? error.code : undefined;
  const status = "status" in error ? error.status : undefined;
  switch (code) {
    case "email_address_invalid":
      return "authInvalidEmail";
    case "email_address_not_authorized":
      return "authMailRestricted";
    case "over_email_send_rate_limit":
      return "authMailLimit";
    case "weak_password":
      return "authWeak";
    case "email_exists":
    case "user_already_exists":
      return "authTryLogin";
    case "email_not_confirmed":
      return "authConfirm";
    case "invalid_credentials":
      return "authCredentials";
    case "signup_disabled":
    case "email_provider_disabled":
      return "authOffline";
    case "over_request_rate_limit":
      return "authLimit";
    case "request_timeout":
      return "authNetwork";
  }
  if (status === 429) return "authLimit";
  if (status === 0 || error instanceof TypeError) return "authNetwork";
  if (
    "message" in error &&
    typeof error.message === "string" &&
    /error sending (confirmation|recovery) email/i.test(error.message)
  )
    return "authMailFailed";
  return "authFailed";
}
