"use strict";
const fs = require("node:fs");
const path = require("node:path");
const plistPath = path.join(process.cwd(), "ios", "App", "App", "Info.plist");
const reversedClientId = "com.googleusercontent.apps.1308266942-otl82gbe4jfoglce472aqobn0492clbt";
if (!fs.existsSync(plistPath)) throw new Error("Generated iOS Info.plist was not found.");
let plist = fs.readFileSync(plistPath, "utf8");
const escapeXml = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
if (!plist.includes(reversedClientId)) {
  const urlType = `\n\t\t<dict>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>${escapeXml(reversedClientId)}</string>\n\t\t\t</array>\n\t\t</dict>\n`;
  const keyIndex = plist.indexOf("<key>CFBundleURLTypes</key>");
  if (keyIndex >= 0) {
    const arrayEnd = plist.indexOf("</array>", keyIndex);
    if (arrayEnd < 0) throw new Error("Malformed CFBundleURLTypes array in Info.plist.");
    plist = plist.slice(0, arrayEnd) + urlType + plist.slice(arrayEnd);
  } else {
    const dictEnd = plist.lastIndexOf("</dict>");
    if (dictEnd < 0) throw new Error("Malformed Info.plist: closing dict not found.");
    const block = `\n\t<key>CFBundleURLTypes</key>\n\t<array>${urlType}\t</array>\n`;
    plist = plist.slice(0, dictEnd) + block + plist.slice(dictEnd);
  }
  fs.writeFileSync(plistPath, plist);
}
if (!plist.includes(reversedClientId)) throw new Error("Google iOS URL scheme was not installed.");
const appDelegatePath = path.join(process.cwd(), "ios", "App", "App", "AppDelegate.swift");
if (!fs.existsSync(appDelegatePath)) throw new Error("Generated iOS AppDelegate.swift was not found.");
let appDelegate = fs.readFileSync(appDelegatePath, "utf8");
if (!appDelegate.includes("import GoogleSignIn")) {
  if (appDelegate.includes("import Capacitor")) appDelegate = appDelegate.replace("import Capacitor", "import Capacitor\nimport GoogleSignIn");
  else appDelegate = "import GoogleSignIn\n" + appDelegate;
}
const openUrlFunction = /func application\\(_ app: UIApplication, open url: URL, options: \\[UIApplication\\.OpenURLOptionsKey: Any\\] = \\[[^\\]]*\\]\\) -> Bool \\{[\\s\\S]*?\\n\\s*\\}/;
const openUrlReplacement = `func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
    if GIDSignIn.sharedInstance.handle(url) {
      return true
    }
    return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
  }`;
if (openUrlFunction.test(appDelegate)) {
  appDelegate = appDelegate.replace(openUrlFunction, openUrlReplacement);
} else {
  const classEnd = appDelegate.lastIndexOf("}");
  if (classEnd < 0) throw new Error("Could not locate AppDelegate class end.");
  appDelegate = appDelegate.slice(0, classEnd) + "\n  " + openUrlReplacement.replace(/\\n/g, "\\n  ") + "\n" + appDelegate.slice(classEnd);
}
fs.writeFileSync(appDelegatePath, appDelegate);
if (!appDelegate.includes("GIDSignIn.sharedInstance.handle(url)") ||
    !appDelegate.includes("ApplicationDelegateProxy.shared.application(app, open: url, options: options)")) {
  throw new Error("Google Sign-In URL callback forwarding was not configured.");
}
console.log("Configured Google Sign-In URL scheme in iOS Info.plist.");
