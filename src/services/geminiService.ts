import { GoogleGenAI, Type } from "@google/genai";
import { AgentConfig, Feature } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function callAgent(config: AgentConfig, input: string): Promise<string> {
  if (!config.enabled) {
    throw new Error(`Agent ${config.name} is disabled.`);
  }

  const response = await ai.models.generateContent({
    model: config.model as any || "gemini-3-flash-preview",
    contents: input,
    config: {
      systemInstruction: config.systemPrompt,
      temperature: config.temperature,
      maxOutputTokens: config.maxTokens,
      topP: config.topP,
    },
  });

  return response.text || "";
}

export async function generateFeatureCard(
  configs: AgentConfig[],
  userInput: string,
  projectId: string
): Promise<Partial<Feature>> {
  const nameAgent = configs.find(c => c.agentType === 'name-agent');
  const descAgent = configs.find(c => c.agentType === 'desc-agent');
  const codingAgent = configs.find(c => c.agentType === 'coding-agent');
  const uiAgent = configs.find(c => c.agentType === 'ui-agent');

  if (!nameAgent || !descAgent || !codingAgent || !uiAgent) {
    throw new Error("Missing required agent configurations.");
  }

  // 1. Feature Card Name Agent
  const titleJson = await callAgent(nameAgent, userInput);
  let title = titleJson;
  try {
    const parsed = JSON.parse(titleJson);
    title = parsed.title || titleJson;
  } catch (e) {
    // Fallback to raw text
  }

  // 2. Feature Description Agent
  const description = await callAgent(descAgent, `User Input: ${userInput}\nTitle: ${title}`);

  // 3. Coding Agent Prompt Agent
  const codingPrompt = await callAgent(codingAgent, `Title: ${title}\nDescription: ${description}`);

  // 4. UI Design Prompt Agent
  const uiPrompt = await callAgent(uiAgent, `Title: ${title}\nDescription: ${description}`);

  return {
    projectId,
    title,
    description,
    codingPrompt,
    uiPrompt,
    status: 'suggested',
  };
}

export async function generateDocumentation(
  configs: AgentConfig[],
  features: Feature[],
  type: 'nocoder' | 'dev'
): Promise<string> {
  const agent = configs.find(c => c.agentType === (type === 'nocoder' ? 'nocoder-docs-agent' : 'dev-docs-agent'));
  if (!agent) throw new Error(`Missing ${type} documentation agent.`);

  const featuresInput = features.map(f => `- ${f.title}: ${f.description}`).join('\n');
  return await callAgent(agent, `Features:\n${featuresInput}`);
}

export async function suggestFeatures(
  configs: AgentConfig[],
  existingFeatures: Feature[]
): Promise<Partial<Feature>[]> {
  const agent = configs.find(c => c.agentType === 'discovery-agent');
  if (!agent) throw new Error("Missing discovery agent.");

  const featuresInput = existingFeatures.map(f => `- ${f.title}: ${f.description}`).join('\n');
  const response = await ai.models.generateContent({
    model: agent.model as any || "gemini-3-flash-preview",
    contents: `Current Features:\n${featuresInput}`,
    config: {
      systemInstruction: agent.systemPrompt,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            codingPrompt: { type: Type.STRING },
            uiPrompt: { type: Type.STRING }
          },
          required: ["title", "description", "codingPrompt", "uiPrompt"]
        }
      }
    }
  });

  try {
    return JSON.parse(response.text || "[]");
  } catch (e) {
    console.error("Failed to parse discovery agent response", e);
    return [];
  }
}
