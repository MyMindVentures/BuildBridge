# Coding Agent Tools Documentation

This screen serves as a **Prompt Library** for the Vibe Coder. It provides reusable, editable templates that can be copied to your clipboard and used with an external AI assistant for advanced code analysis.

## Components

### 1. PromptTemplate
A reusable component for displaying an editable prompt with a copy-to-clipboard action.

**Usage:**
```tsx
import { PromptTemplate } from './components/CodingAgentTools';

<PromptTemplate 
  title="My Tool" 
  description="What this tool does" 
  defaultPrompt="Act as a... [INSERT CODE HERE]" 
  icon={<MyIcon />}
/>
```

**Input Schema:**
- `title`: string - The name of the tool.
- `description`: string - A brief explanation of the tool's purpose.
- `defaultPrompt`: string - The initial text of the prompt, including placeholders.
- `icon`: React.ReactNode - An icon representing the tool.

## Available Prompts

### Code Diff Checker
Designed for line-by-line code comparison. It instructs the AI to identify additions, deletions, and modifications between two versions of code.

### Production Readiness Checker
Designed for deep-dive analysis of code safety and optimization. It instructs the AI to evaluate error handling, performance, security, scalability, and best practices.

## Integration Steps

1. **Navigation**: The screen is integrated into the main `App.tsx` navigation state under the `'tools'` screen key.
2. **Styling**: Uses `shadcn/ui` components and Tailwind CSS for a consistent SaaS aesthetic.
3. **Testing**: Tests are located in `src/tests/CodingAgentTools.test.tsx` and verify rendering, editing, and clipboard functionality.
4. **No Execution**: This screen performs no computations or API calls. It is purely a static copy/paste interface.
