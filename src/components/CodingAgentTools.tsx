import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Code2, 
  ClipboardCopy, 
  ClipboardCheck,
  FileCode, 
  ShieldAlert,
  Info,
  Edit3
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

// --- Prompt Template Component ---

interface PromptTemplateProps {
  title: string;
  description: string;
  defaultPrompt: string;
  icon: React.ReactNode;
}

export const PromptTemplate: React.FC<PromptTemplateProps> = ({ 
  title, 
  description, 
  defaultPrompt,
  icon
}) => {
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  return (
    <Card className="border-border/50 shadow-sm overflow-hidden flex flex-col h-full">
      <CardHeader className="bg-muted/30 pb-4">
        <div className="flex items-center gap-3 mb-1">
          <div className="p-2 rounded-lg bg-primary/10 text-primary">
            {icon}
          </div>
          <CardTitle className="text-xl">{title}</CardTitle>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 p-6 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
              <Edit3 size={12} />
              Prompt Content
            </label>
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">
              <Info size={10} />
              Placeholders: [INSERT CODE HERE]
            </div>
          </div>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full h-80 p-4 font-mono text-sm bg-muted/30 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all resize-none leading-relaxed"
            placeholder="Edit the prompt template..."
          />
        </div>
      </CardContent>
      <div className="p-6 pt-0 mt-auto">
        <Button 
          onClick={handleCopy} 
          className={cn(
            "w-full rounded-xl py-6 text-base font-semibold shadow-lg transition-all duration-300",
            copied ? "bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20" : "shadow-primary/20"
          )}
        >
          {copied ? (
            <>
              <ClipboardCheck className="mr-2 h-5 w-5" />
              Copied to Clipboard
            </>
          ) : (
            <>
              <ClipboardCopy className="mr-2 h-5 w-5" />
              Copy Prompt for Vibe Coder
            </>
          )}
        </Button>
      </div>
    </Card>
  );
};

// --- Main Screen Component ---

const DIFF_PROMPT = `Act as a senior software engineer. I need you to perform a line-by-line code comparison between two versions of a file.

ORIGINAL CODE:
[INSERT ORIGINAL CODE HERE]

MODIFIED CODE:
[INSERT MODIFIED CODE HERE]

Please identify all additions, deletions, and modifications. Provide a structured summary of the changes and explain the impact of these modifications on the overall system architecture and performance.`;

const READINESS_PROMPT = `Act as a senior production and security engineer. Analyze the following code for production readiness.

SOURCE CODE:
[INSERT SOURCE CODE HERE]

Please evaluate the code against the following criteria:
1. Error Handling: Are all edge cases handled? Is there proper logging?
2. Performance: Are there any obvious bottlenecks or inefficient algorithms?
3. Security: Are there any vulnerabilities (XSS, Injection, etc.)?
4. Scalability: Will this code handle increased load?
5. Best Practices: Does it follow industry standards for the specific language/framework?

Provide a risk score from 0-100 and a list of prioritized recommendations for improvement.`;

export default function CodingAgentTools() {
  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0 }}
      className="p-6 md:p-10 max-w-7xl mx-auto w-full"
    >
      <div className="mb-10">
        <h2 className="text-3xl font-bold tracking-tight mb-1">Coding Agent Tools</h2>
        <p className="text-muted-foreground">Reusable prompt templates for the Vibe Coder. Copy and paste these to perform advanced analysis.</p>
      </div>

      <Tabs defaultValue="diff" className="space-y-8">
        <TabsList className="grid w-full max-w-md grid-cols-2 rounded-xl p-1 bg-muted">
          <TabsTrigger value="diff" className="rounded-lg py-2 flex items-center gap-2">
            <FileCode size={16} />
            Diff Checker
          </TabsTrigger>
          <TabsTrigger value="readiness" className="rounded-lg py-2 flex items-center gap-2">
            <ShieldAlert size={16} />
            Readiness Check
          </TabsTrigger>
        </TabsList>

        <TabsContent value="diff" className="mt-0 focus-visible:outline-none">
          <PromptTemplate 
            title="Code Diff Checker Prompt"
            description="A comprehensive prompt for comparing two versions of code and analyzing the impact of changes."
            defaultPrompt={DIFF_PROMPT}
            icon={<FileCode size={20} />}
          />
        </TabsContent>

        <TabsContent value="readiness" className="mt-0 focus-visible:outline-none">
          <PromptTemplate 
            title="Production Readiness Prompt"
            description="A deep-dive analysis prompt to verify if code is safe and optimized for production deployment."
            defaultPrompt={READINESS_PROMPT}
            icon={<ShieldAlert size={20} />}
          />
        </TabsContent>
      </Tabs>
      
      <div className="mt-12 p-6 rounded-2xl bg-primary/5 border border-primary/10">
        <div className="flex items-start gap-4">
          <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0">
            <Code2 size={24} />
          </div>
          <div>
            <h3 className="text-lg font-semibold mb-2">How to use these tools</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              These tools are designed to work with the <strong>Vibe Coder</strong>. 
              Simply edit the templates if needed, click the copy button, and paste the prompt into your AI assistant. 
              Make sure to replace the <code className="bg-primary/10 px-1 rounded text-primary font-mono">[INSERT CODE HERE]</code> placeholders with your actual source code.
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
