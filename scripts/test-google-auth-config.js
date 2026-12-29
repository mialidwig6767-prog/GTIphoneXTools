"use strict";
const fs = require("node:fs");
const pkg = require("../package.json");
const source = fs.readFileSync("scripts/google-auth-entry.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const workflow = fs.readFileSync(".github/workflows/build-ipa.yml", "utf8");
const config = fs.readFileSync("scripts/configure-google-ios.js", "utf8");
const accountApi = fs.readFileSync("bot/account-api.js", "utf8");
if (!pkg.dependencies["@capgo/capacitor-social-login"]?.startsWith("^7.")) throw new Error("Google native plugin must match Capacitor 7.");
if (!pkg.devDependencies.esbuild) throw new Error("esbuild is required to bundle the native auth bridge.");
if (!source.includes("SocialLogin.login") || !source.includes("iOSClientId") || !source.includes("iOSServerClientId")) throw new Error("Native Google Sign-In configuration is incomplete.");
if (!html.includes('src="google-auth.js"')) throw new Error("App HTML does not load the native Google auth bridge.");
if (!config.includes("com.googleusercontent.apps.1308266942-otl82gbe4jfoglce472aqobn0492clbt")) throw new Error("Google iOS callback URL scheme is missing.");
if (!config.includes("GIDSignIn.sharedInstance.handle(url)") || !config.includes("ApplicationDelegateProxy.shared.application")) throw new Error("Google iOS URL callback forwarding is missing.");
if (!workflow.includes("npm run build:google-auth") || !workflow.includes("node scripts/configure-google-ios.js")) throw new Error("iOS workflow does not build/configure Google auth.");
if (accountApi.includes("ensureBootstrapAccount(")) throw new Error("Legacy bootstrap passwords must not create accounts.");
if (!accountApi.includes('route === "/api/auth/login"') || !accountApi.includes("Вход по старому логину отключён")) throw new Error("Legacy password login must be disabled.");
if (!accountApi.includes("CREATOR_GOOGLE_EMAIL") || !accountApi.includes("DEVELOPER_GOOGLE_EMAIL")) throw new Error("Privileged Google email allowlists are required.");
if (!accountApi.includes("Удалять аккаунты может только создатель.") || !accountApi.includes('route.startsWith("/api/creator/accounts/")')) throw new Error("Only the creator may delete accounts.");
if (!accountApi.includes("Список аккаунтов доступен только создателю.")) throw new Error("Developer account directory must be private.");
if (!accountApi.includes('payload.auth !== "google"') || !accountApi.includes('auth: "google"')) throw new Error("Legacy sessions must be invalidated; session tokens must prove Google authentication.");
if (accountApi.includes("passwordHash: user.passwordHash") || accountApi.includes("salt: user.salt")) throw new Error("Password hashes must never be exposed in public user data.");
if (html.includes("/api/developer/accounts")) throw new Error("Developer UI must not request the account directory.");
if (html.includes("Удалить аккаунт любого пользователя")) throw new Error("Developer UI must not offer account deletion.");
if (!html.includes("Выбери тип аккаунта после подтверждения Google")) throw new Error("Role selection must happen after Google authentication.");
for (const secretName of ["AUTH_SESSION_SECRET", "CREATOR_REGISTRATION_CODE", "DEVELOPER_REGISTRATION_CODE", "CREATOR_GOOGLE_EMAIL", "DEVELOPER_GOOGLE_EMAIL"]) {
  if (html.includes(secretName)) throw new Error("Server-only auth setting leaked into the app bundle: " + secretName);
}
console.log("Google Sign-In and account security checks passed.");
