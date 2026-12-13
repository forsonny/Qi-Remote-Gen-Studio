import type { AppConfig, BackendSelection } from "../config.js";
import { GeminiWebBackend } from "./geminiWeb.js";
import { ApiImageBackend } from "./api.js";
import { ChatGptClient } from "./chatgptClient.js";
import { BackendUnavailableError, type GenerateImageArgs, type GenerateImageResult, type ImageBackend } from "./types.js";

export interface BackendRegistry {
  "gemini-web": GeminiWebBackend;
  api: ApiImageBackend;
  "chatgpt-web": ChatGptClient;
}

export function createBackends(config: AppConfig): BackendRegistry {
  return {
    "gemini-web": new GeminiWebBackend(config),
    api: new ApiImageBackend(config),
    "chatgpt-web": new ChatGptClient(config),
  };
}

export async function generateWithSelectedBackend(params: {
  backends: BackendRegistry;
  selection: BackendSelection;
  args: GenerateImageArgs;
}): Promise<GenerateImageResult & { fallbackFrom?: string }> {
  if (params.selection !== "auto") {
    return selectedBackend(params.backends, params.selection).generateImage(params.args);
  }

  try {
    return await params.backends.api.generateImage(params.args);
  } catch (error) {
    if (!(error instanceof BackendUnavailableError)) {
      throw error;
    }
    const fallback = await params.backends["chatgpt-web"].generateImage(params.args);
    return {
      ...fallback,
      fallbackFrom: error.backend,
    };
  }
}

export function selectedBackend(backends: BackendRegistry, selection: Exclude<BackendSelection, "auto">): ImageBackend {
  return backends[selection];
}
