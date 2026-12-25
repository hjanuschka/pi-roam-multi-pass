import { multiPassPlugin } from "./plugin.ts";

export const messages = multiPassPlugin.messages({
	en: {
		title: "Multi-Pass",
		subtitle: "Multi-subscription pools, chains, presets & offline OAuth sharing (shared with pi-multi-pass)",
		tabAccounts: "Accounts",
		tabPools: "Pools",
		tabRouting: "Chains & Presets",
		tabShare: "Share / Import",
		refresh: "Refresh",
		save: "Save",
		delete: "Delete",
		exportShare: "Export share string",
		importShare: "Import share string",
		copied: "Copied!",
		empty: "Nothing configured yet.",
	},
});
