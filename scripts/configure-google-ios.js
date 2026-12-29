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
console.log("Configured Google Sign-In URL scheme in iOS Info.plist.");
