import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CodingAgentTools, { PromptTemplate } from '../components/CodingAgentTools';
import * as geminiService from '../services/geminiService';

// Mock the Gemini service
vi.mock('../services/geminiService', () => ({
  checkProductionReadiness: vi.fn()
}));

describe('CodingAgentTools Screen', () => {
  it('renders correctly with tabs', () => {
    render(<CodingAgentTools />);
    expect(screen.getByText('Coding Agent Tools')).toBeInTheDocument();
    expect(screen.getByText('Diff Checker')).toBeInTheDocument();
    expect(screen.getByText('Readiness Check')).toBeInTheDocument();
  });

  it('switches between tabs', () => {
    render(<CodingAgentTools />);
    const readinessTab = screen.getByText('Readiness Check');
    fireEvent.click(readinessTab);
    expect(screen.getByText('Production Readiness Prompt')).toBeInTheDocument();
  });
});

describe('PromptTemplate Component', () => {
  it('allows editing the prompt content', () => {
    render(
      <PromptTemplate 
        title="Test Prompt" 
        description="Test Desc" 
        defaultPrompt="Initial Prompt" 
        icon={<span>Icon</span>} 
      />
    );
    
    const textarea = screen.getByPlaceholderText('Edit the prompt template...') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Updated Prompt' } });
    expect(textarea.value).toBe('Updated Prompt');
  });

  it('copies content to clipboard', async () => {
    const mockClipboard = {
      writeText: vi.fn().mockResolvedValue(undefined),
    };
    Object.assign(navigator, { clipboard: mockClipboard });

    render(
      <PromptTemplate 
        title="Test Prompt" 
        description="Test Desc" 
        defaultPrompt="Prompt to copy" 
        icon={<span>Icon</span>} 
      />
    );

    const copyButton = screen.getByText('Copy Prompt for Vibe Coder');
    fireEvent.click(copyButton);

    expect(mockClipboard.writeText).toHaveBeenCalledWith('Prompt to copy');
    await waitFor(() => {
      expect(screen.getByText('Copied to Clipboard')).toBeInTheDocument();
    });
  });
});
