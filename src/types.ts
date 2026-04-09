import { Timestamp } from 'firebase/firestore';

export interface Project {
  id: string;
  name: string;
  tagline: string;
  description: string;
  ownerId: string;
  createdAt: Timestamp;
}

export type FeatureStatus = 'suggested' | 'todo' | 'in-progress' | 'done';

export interface Feature {
  id: string;
  projectId: string;
  title: string;
  description: string;
  codingPrompt: string;
  uiPrompt: string;
  status: FeatureStatus;
  createdAt: Timestamp;
  approvedAt?: Timestamp;
}

export interface AgentConfig {
  id: string;
  projectId: string;
  agentType: string;
  name: string;
  enabled: boolean;
  systemPrompt: string;
  model: string;
  temperature: number;
  maxTokens: number;
  topP: number;
}

export interface Documentation {
  id: string;
  projectId: string;
  type: 'nocoder' | 'dev';
  content: string;
  lastSync: Timestamp;
}

export interface AgentCallStats {
  callsToday: number;
  avgLatency: number;
  cost: number;
}
