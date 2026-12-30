"use strict";
const rolePanel = require("./role-panel");
const applications = require("./applications");
const assert = require("node:assert/strict");
const { SlashCommandBuilder } = require("discord.js");
const commands = [
  new SlashCommandBuilder().setName("menu").setDescription("Open the bot management menu").toJSON(),
  new SlashCommandBuilder().setName("update").setDescription("Build and track the latest app release").addBooleanOption(option => option.setName("force").setDescription("Build even if no app changes were detected").setRequired(false)).toJSON(),
  new SlashCommandBuilder().setName("test-announcement").setDescription("Preview an update announcement").addIntegerOption(option => option.setName("variant").setDescription("Announcement style, from 1 to 6").setMinValue(1).setMaxValue(6).setRequired(true)).toJSON(),
  ...rolePanel.commands,
  ...applications.commands
];
const names = commands.map(command => command.name);
if (new Set(names).size !== names.length) throw new Error("Duplicate command names: " + names.join(", "));
for (const name of names) if (!/^[a-z0-9_-]{1,32}$/.test(name)) throw new Error("Invalid Discord command name: " + name);
const required = ["menu","update","test-announcement","panel","setuppanel","assistant-application","media-application","issue-blacklist","remove-blacklist","set-blacklist-log-channel","configure-blacklist-role"];
for (const name of required) if (!names.includes(name)) throw new Error("Missing required command: " + name);
assert.equal(applications.blacklistAnnouncement("123456789012345","Admin","Причина теста","7 дней"),"**<@123456789012345> был снят с поста Admin и получил(а) чёрный список по причине** ```Причина теста``` **, чёрный список на** ```7 дней```");
console.log("Validated " + names.length + " unique Discord slash commands and exact blacklist message format: " + names.map(name => "/" + name).join(", "));
