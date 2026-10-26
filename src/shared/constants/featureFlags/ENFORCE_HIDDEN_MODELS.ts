import type { FeatureFlagDefinition } from "../featureFlagTypes";

export default {
  key: "ENFORCE_HIDDEN_MODELS",
  label: "Enforce Hidden Models",
  description:
    "Remove models hidden under Any Provider > Models from integration model discovery (GET /api/providers/[id]/models) even when the provider is not listed under Blocked Providers. Off by default: without it, discovery drops a hidden model only when the caller sends ?excludeHidden=true or the provider is blocked. Turn it on to make hiding a model-level policy for every caller.",
  descriptionI18nKey: "featureFlagEnforceHiddenModelsDescription",
  category: "policies",
  defaultValue: "false",
  type: "boolean",
  requiresRestart: false,
  warningLevel: "caution",
} satisfies FeatureFlagDefinition;
